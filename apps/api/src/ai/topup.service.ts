import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';
import { AppConfigService } from './app-config.service';
import { TIER_BY_FEATURE } from './feature-tier';
import {
  CREDIT_PACKAGES,
  FEATURE_LABEL,
  MULTIPLIER_BY_TIER,
  resolveCreditsPerImage,
  TYPICAL_TOKENS,
} from './pricing';
import type { AiFeature } from './types';
import type {
  AiFeatureRate,
  AiPricingDto,
  TopupRequestDto,
  TopupStatus,
} from './types';
import type { CreateTopupRequestDto, ReviewTopupDto } from './dto';

// 全部 8 个功能(费率透明遍历用)。
const ALL_FEATURES: AiFeature[] = [
  'content',
  'seo',
  'topic',
  'product_opt',
  'translate',
  'site_gen',
  'image',
  'chat',
  'agent',
];

// Prisma CreditTopupRequest 行(含 join 出的 tenant)。
interface TopupRow {
  id: string;
  tenantId: string;
  amount: number;
  packageId: string | null;
  note: string | null;
  status: TopupStatus;
  createdAt: Date;
  reviewedAt: Date | null;
  tenant?: { slug: string; name: string } | null;
}

@Injectable()
export class TopupService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appConfig: AppConfigService,
  ) {}

  // ============================================================
  // 1) 费率透明 GET /admin/ai/pricing(EDITOR+)
  // ============================================================
  async pricing(ctx: TenantContext): Promise<AiPricingDto> {
    const creditsPer1kTokens = await this.appConfig.resolveCreditsPer1k();
    const creditsPerImage = resolveCreditsPerImage();

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: { aiCredits: true },
    });

    const features: AiFeatureRate[] = ALL_FEATURES.map((feature) => {
      const tier = TIER_BY_FEATURE[feature];
      const multiplier = MULTIPLIER_BY_TIER[tier] ?? 1;
      if (feature === 'image') {
        return {
          feature,
          label: FEATURE_LABEL[feature],
          tier,
          multiplier,
          mode: 'image',
          estCreditsPerCall: creditsPerImage,
        };
      }
      const typical = TYPICAL_TOKENS[feature];
      const estCreditsPerCall = Math.max(
        0,
        Math.ceil((typical / 1000) * creditsPer1kTokens * multiplier),
      );
      return {
        feature,
        label: FEATURE_LABEL[feature],
        tier,
        multiplier,
        mode: 'token',
        estCreditsPerCall,
      };
    });

    return {
      creditsPer1kTokens,
      creditsPerImage,
      balance: tenant?.aiCredits ?? 0,
      features,
      packages: CREDIT_PACKAGES.map((p) => ({ ...p })),
    };
  }

  // ============================================================
  // 2) 充值申请闭环
  // ============================================================

  // 租户提交申请(ADMIN+):建 PENDING,createdBy=ctx.userId。
  async createTopup(
    ctx: TenantContext,
    dto: CreateTopupRequestDto,
  ): Promise<TopupRequestDto> {
    const row = await this.prisma.creditTopupRequest.create({
      data: {
        tenantId: ctx.tenantId,
        amount: dto.amount,
        packageId: dto.packageId ?? null,
        note: dto.note ?? null,
        status: 'PENDING',
        createdBy: ctx.userId,
      },
    });
    return this.toDto(row);
  }

  // 租户查本租户申请历史(ADMIN+),createdAt desc。
  async listTenantTopups(ctx: TenantContext): Promise<TopupRequestDto[]> {
    const rows = await this.prisma.creditTopupRequest.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => this.toDto(r));
  }

  // 平台查全部申请(可选 status 过滤),带出 tenantSlug/tenantName。
  async listPlatformTopups(status?: TopupStatus): Promise<TopupRequestDto[]> {
    const rows = await this.prisma.creditTopupRequest.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      include: { tenant: { select: { slug: true, name: true } } },
    });
    return rows.map((r) => this.toDto(r));
  }

  // 平台审批:仅 PENDING 可审批(否则 409);approve → 事务内发放额度 + 流水。
  async reviewTopup(
    id: string,
    reviewerId: string,
    dto: ReviewTopupDto,
  ): Promise<TopupRequestDto> {
    const existing = await this.prisma.creditTopupRequest.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('充值申请不存在');
    if (existing.status !== 'PENDING') {
      throw new ConflictException('该申请已处理,不能重复审批');
    }

    const now = new Date();

    if (!dto.approve) {
      // 拒绝:与 approve 对称,用条件 updateMany 原子抢占 PENDING→REJECTED,消除 approve/reject
      // 并发竞态 —— 否则无条件 update 可能覆盖已被并发 approve 提交的 APPROVED 状态,造成
      // 「额度已发放 + 流水已记,但状态显示 REJECTED」→ 平台误判未发放而重复发放(账本损坏)。
      const updated = await this.prisma.$transaction(async (tx) => {
        const claim = await tx.creditTopupRequest.updateMany({
          where: { id, status: 'PENDING' },
          data: { status: 'REJECTED', reviewedBy: reviewerId, reviewedAt: now },
        });
        if (claim.count !== 1) {
          throw new ConflictException('该申请已处理,不能重复审批');
        }
        return tx.creditTopupRequest.findUniqueOrThrow({
          where: { id },
          include: { tenant: { select: { slug: true, name: true } } },
        });
      });
      return this.toDto(updated);
    }

    // 批准:实际发放额 = dto.amount ?? 申请额(校验为正整数)。
    const actual = dto.amount ?? existing.amount;
    if (!Number.isInteger(actual) || actual <= 0) {
      throw new BadRequestException('发放额必须为正整数');
    }

    // 事务:用条件 updateMany 原子抢占 PENDING→APPROVED(防并发双批 / 双击重复发放),
    // 仅 count===1(本事务抢到)才发放额度 + 写流水。READ COMMITTED 下并发的另一方
    // 会阻塞至本事务提交后重判 WHERE status='PENDING' 落空(count=0)→ 抛 409 回滚,不重复发放。
    const updated = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.creditTopupRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'APPROVED',
          reviewedBy: reviewerId,
          reviewedAt: now,
        },
      });
      if (claim.count !== 1) {
        throw new ConflictException('该申请已处理,不能重复审批');
      }

      await tx.tenant.update({
        where: { id: existing.tenantId },
        data: { aiCredits: { increment: actual } },
      });
      await tx.aiCreditTxn.create({
        data: {
          tenantId: existing.tenantId,
          delta: actual,
          reason: 'topup',
          ref: existing.id,
        },
      });
      return tx.creditTopupRequest.findUniqueOrThrow({
        where: { id },
        include: { tenant: { select: { slug: true, name: true } } },
      });
    });

    return this.toDto(updated);
  }

  private toDto(row: TopupRow): TopupRequestDto {
    return {
      id: row.id,
      tenantId: row.tenantId,
      tenantSlug: row.tenant?.slug,
      tenantName: row.tenant?.name,
      amount: row.amount,
      packageId: row.packageId ?? undefined,
      note: row.note ?? undefined,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : undefined,
    };
  }
}
