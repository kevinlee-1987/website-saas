import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';
import type {
  AiUsageDto,
  AiUsageSummaryDto,
  FeatureUsageStat,
  PlatformAiReportDto,
  PlatformTenantUsage,
  ProviderUsageStat,
} from './types';

// 低额度告警阈值:env AI_LOW_CREDITS_THRESHOLD,默认 100。
export function lowCreditsThreshold(): number {
  const n = Number(process.env.AI_LOW_CREDITS_THRESHOLD);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 100;
}

// 赢利运营:用量/收入报表聚合(只读;聚合已有 AiUsage / AiCreditTxn / Tenant)。
// 全部用 Prisma groupBy/aggregate,避免 N+1。
@Injectable()
export class AiReportService {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- 1) 租户自助用量看板(本租户)----------
  async usageSummary(ctx: TenantContext): Promise<AiUsageSummaryDto> {
    const tenantId = ctx.tenantId;

    const [tenant, totalAgg, byFeatureRows, recentRows] = await Promise.all([
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { aiCredits: true },
      }),
      this.prisma.aiUsage.aggregate({
        where: { tenantId },
        _sum: { creditsConsumed: true },
      }),
      this.prisma.aiUsage.groupBy({
        by: ['feature'],
        where: { tenantId },
        _sum: { creditsConsumed: true },
        _count: { _all: true },
      }),
      this.prisma.aiUsage.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
    ]);

    const balance = tenant?.aiCredits ?? 0;
    const totalConsumed = totalAgg._sum.creditsConsumed ?? 0;

    const byFeature: FeatureUsageStat[] = byFeatureRows
      .map((r) => ({
        feature: r.feature,
        credits: r._sum.creditsConsumed ?? 0,
        calls: r._count._all,
      }))
      .sort((a, b) => b.credits - a.credits);

    const recent: AiUsageDto[] = recentRows.map((r) => ({
      id: r.id,
      feature: r.feature,
      model: r.model,
      tokensIn: r.tokensIn,
      tokensOut: r.tokensOut,
      creditsConsumed: r.creditsConsumed,
      createdAt: r.createdAt.toISOString(),
    }));

    return {
      balance,
      totalConsumed,
      byFeature,
      recent,
      lowCredits: balance < lowCreditsThreshold(),
    };
  }

  // ---------- 2) 平台用量/收入报表(跨租户)----------
  async platformReport(): Promise<PlatformAiReportDto> {
    const [usageAgg, grantAgg, byFeatureRows, byModelRows, topRows] =
      await Promise.all([
        // 总消耗 + 总估算成本
        this.prisma.aiUsage.aggregate({
          _sum: { creditsConsumed: true, costMicroUsd: true },
        }),
        // 总发放(充值)= 收入代理:平台直充(grant)+ 自助充值审批(topup)的 delta 之和
        this.prisma.aiCreditTxn.aggregate({
          where: { reason: { in: ['grant', 'topup'] } },
          _sum: { delta: true },
        }),
        // 按功能
        this.prisma.aiUsage.groupBy({
          by: ['feature'],
          _sum: { creditsConsumed: true },
          _count: { _all: true },
        }),
        // 按 model(后续在内存按 `provider:model` 前缀再聚合为供应商)
        this.prisma.aiUsage.groupBy({
          by: ['model'],
          _sum: { creditsConsumed: true },
          _count: { _all: true },
        }),
        // 按租户消耗 Top 20
        this.prisma.aiUsage.groupBy({
          by: ['tenantId'],
          _sum: { creditsConsumed: true },
          orderBy: { _sum: { creditsConsumed: 'desc' } },
          take: 20,
        }),
      ]);

    const byFeature: FeatureUsageStat[] = byFeatureRows
      .map((r) => ({
        feature: r.feature,
        credits: r._sum.creditsConsumed ?? 0,
        calls: r._count._all,
      }))
      .sort((a, b) => b.credits - a.credits);

    // model 记成 `${provider}:${model}`,取冒号前 provider 在内存再聚合。
    const providerMap = new Map<string, { credits: number; calls: number }>();
    for (const r of byModelRows) {
      const idx = r.model.indexOf(':');
      const provider = idx > 0 ? r.model.slice(0, idx) : r.model;
      const acc = providerMap.get(provider) ?? { credits: 0, calls: 0 };
      acc.credits += r._sum.creditsConsumed ?? 0;
      acc.calls += r._count._all;
      providerMap.set(provider, acc);
    }
    const byProvider: ProviderUsageStat[] = [...providerMap.entries()]
      .map(([provider, v]) => ({ provider, credits: v.credits, calls: v.calls }))
      .sort((a, b) => b.credits - a.credits);

    // join Tenant 拿 slug/name/balance:一次 findMany(in),避免 N+1。
    const tenantIds = topRows.map((r) => r.tenantId);
    const tenants = tenantIds.length
      ? await this.prisma.tenant.findMany({
          where: { id: { in: tenantIds } },
          select: { id: true, slug: true, name: true, aiCredits: true },
        })
      : [];
    const tenantById = new Map(tenants.map((t) => [t.id, t]));

    const topTenants: PlatformTenantUsage[] = topRows.map((r) => {
      const t = tenantById.get(r.tenantId);
      return {
        tenantId: r.tenantId,
        slug: t?.slug ?? '',
        name: t?.name ?? '',
        consumed: r._sum.creditsConsumed ?? 0,
        balance: t?.aiCredits ?? 0,
      };
    });

    return {
      totalCreditsConsumed: usageAgg._sum.creditsConsumed ?? 0,
      totalCreditsGranted: grantAgg._sum.delta ?? 0,
      totalCostMicroUsd: usageAgg._sum.costMicroUsd ?? 0,
      byFeature,
      byProvider,
      topTenants,
    };
  }
}
