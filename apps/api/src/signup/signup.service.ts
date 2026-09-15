import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../notifications/email.service';
import { TenantService } from '../tenant/tenant.service';
import type {
  SignupApplicationDto,
  SignupApplicationReceipt,
  SignupApplicationStatus,
} from '../common/contract.types';
import type {
  ActivateSignupApplicationDto,
  CreateSignupApplicationDto,
  UpdateSignupApplicationDto,
} from './dto';

// Prisma SignupApplication 行 + join 出的 tenant / reseller。ip 故意不在此列(绝不进 DTO)。
interface SignupRow {
  id: string;
  companyName: string;
  industry: string;
  businessDesc: string | null;
  contactName: string;
  email: string;
  phone: string | null;
  wechat: string | null;
  planIntent: string | null;
  status: SignupApplicationStatus;
  note: string | null;
  tenantId: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  tenant?: { slug: string } | null;
  reseller?: { id: string; slug: string; name: string } | null;
}

const ROW_INCLUDE = {
  tenant: { select: { slug: true } },
  reseller: { select: { id: true, slug: true, name: true } },
} as const;

@Injectable()
export class SignupService {
  private readonly logger = new Logger(SignupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly tenants: TenantService,
  ) {}

  // ---------- 公开:匿名提交 ----------
  // 响应一律「已收到 + 申请号」:蜜罐命中给假号、同邮箱重复给同号,不泄露邮箱是否申请过。
  async submit(
    dto: CreateSignupApplicationDto,
    ip: string | undefined,
  ): Promise<SignupApplicationReceipt> {
    if (dto.website && dto.website.trim() !== '') {
      this.logger.warn(`signup honeypot hit ip=${ip ?? '-'} email=${dto.email}`);
      return { id: fakeCuid(), status: 'RECEIVED' };
    }

    const email = dto.email.trim().toLowerCase();
    const pending = await this.prisma.signupApplication.findFirst({
      where: { email, status: 'PENDING' },
      select: { id: true },
      orderBy: { createdAt: 'desc' },
    });
    if (pending) return { id: pending.id, status: 'RECEIVED' };

    let resellerId: string | null = null;
    if (dto.ref) {
      const reseller = await this.prisma.reseller.findUnique({
        where: { slug: dto.ref },
        select: { id: true, status: true },
      });
      if (reseller && reseller.status === 'ACTIVE') resellerId = reseller.id;
    }

    const row = await this.prisma.signupApplication.create({
      data: {
        companyName: dto.companyName.trim(),
        industry: dto.industry.trim(),
        businessDesc: dto.businessDesc?.trim() || null,
        contactName: dto.contactName.trim(),
        email,
        phone: dto.phone?.trim() || null,
        wechat: dto.wechat?.trim() || null,
        planIntent: dto.planIntent ?? null,
        resellerId,
        ip: ip ?? null,
      },
      select: { id: true, companyName: true, contactName: true, industry: true },
    });

    await this.notify(row, email);
    return { id: row.id, status: 'RECEIVED' };
  }

  // ---------- 平台 ----------
  async list(status?: SignupApplicationStatus): Promise<SignupApplicationDto[]> {
    const rows = await this.prisma.signupApplication.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: ROW_INCLUDE,
    });
    return rows.map((r) => this.toDto(r));
  }

  async get(id: string): Promise<SignupApplicationDto> {
    return this.toDto(await this.requireRow(id));
  }

  // 流转:只允许 CONTACTED / REJECTED(DTO 已限定);ACTIVATED 只能走 activate。
  // 已 ACTIVATED 的申请不能再改状态(备注可改)。
  async update(
    id: string,
    reviewerId: string,
    dto: UpdateSignupApplicationDto,
  ): Promise<SignupApplicationDto> {
    const existing = await this.requireRow(id);
    if (dto.status !== undefined && existing.status === 'ACTIVATED') {
      throw new ConflictException('申请已开通,不能再改状态');
    }
    const row = await this.prisma.signupApplication.update({
      where: { id },
      data: {
        ...(dto.note !== undefined && { note: dto.note }),
        ...(dto.status !== undefined && {
          status: dto.status,
          reviewedBy: reviewerId,
          reviewedAt: new Date(),
        }),
      },
      include: ROW_INCLUDE,
    });
    return this.toDto(row);
  }

  // 开通:建租户(OWNER 邮箱固定为申请邮箱)并回写 ACTIVATED + tenantId。
  // 恢复路径:上次 createTenant 成功但回写失败 → slug 冲突且该租户 OWNER 就是申请邮箱,
  // 视为已建成,只回写不重建;其它 slug 冲突原样 409。
  async activate(
    id: string,
    reviewerId: string,
    dto: ActivateSignupApplicationDto,
  ): Promise<SignupApplicationDto> {
    const app = await this.requireRow(id);
    if (app.status === 'ACTIVATED') throw new ConflictException('申请已开通');
    if (app.status === 'REJECTED') throw new ConflictException('申请已拒绝,不能开通');

    let tenantId: string;
    try {
      const created = await this.tenants.createTenant(
        {
          slug: dto.slug,
          name: dto.name,
          ownerEmail: app.email,
          ownerPassword: dto.ownerPassword,
          plan: dto.plan,
          contactName: dto.contactName ?? app.contactName,
          contactPhone: dto.contactPhone ?? app.phone ?? undefined,
          contactEmail: app.email,
        },
        app.resellerId,
      );
      tenantId = created.id;
    } catch (err) {
      if (!(err instanceof ConflictException)) throw err;
      // 只把"这份申请提交之后才建成"的同邮箱租户当作上次开通的残留;
      // 早于申请就存在的租户(客户本来就有站)不算,否则这份申请会被挂到别人的既有租户上
      // 显示"已开通",诱导人工去重置那个租户的 OWNER 口令。
      const recovered = await this.findOwnedTenantBySlug(dto.slug, app.email, app.createdAt);
      if (!recovered) throw err;
      this.logger.warn(
        `signup activate recovery: slug=${dto.slug} 已由申请邮箱持有,只回写 ACTIVATED(application=${id})`,
      );
      tenantId = recovered;
    }

    const row = await this.prisma.signupApplication.update({
      where: { id },
      data: {
        status: 'ACTIVATED',
        tenantId,
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
        ...(dto.note !== undefined && { note: dto.note }),
      },
      include: ROW_INCLUDE,
    });
    return this.toDto(row);
  }

  // ---------- 内部 ----------
  private async requireRow(id: string) {
    const row = await this.prisma.signupApplication.findUnique({
      where: { id },
      include: ROW_INCLUDE,
    });
    if (!row) throw new NotFoundException('开通申请不存在');
    return row;
  }

  private async findOwnedTenantBySlug(
    slug: string,
    email: string,
    notBefore: Date,
  ): Promise<string | null> {
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug },
      select: {
        id: true,
        createdAt: true,
        memberships: {
          where: { role: 'OWNER' },
          select: { user: { select: { email: true } } },
        },
      },
    });
    if (!tenant) return null;
    if (tenant.createdAt < notBefore) return null;
    const owned = tenant.memberships.some(
      (m) => m.user.email.toLowerCase() === email.toLowerCase(),
    );
    return owned ? tenant.id : null;
  }

  // 两封通知都不阻塞主流程:失败只记日志。正文绝不出现价格数字。
  private async notify(
    row: { id: string; companyName: string; contactName: string; industry: string },
    applicantEmail: string,
  ) {
    try {
      await this.email.send({
        to: applicantEmail,
        subject: '已收到你的开通申请',
        html: `
          <div>
            <p>${escapeHtml(row.contactName)},你好:</p>
            <p>我们已收到「${escapeHtml(row.companyName)}」的开通申请,申请号:<b>${escapeHtml(row.id)}</b>。</p>
            <p>我们会在 1 个工作日内通过你留下的联系方式与你确认需求。</p>
            <p>开通采用人工确认,不会自动扣款;在与你确认之前不会产生任何费用。</p>
          </div>`,
        text: [
          `${row.contactName},你好:`,
          `我们已收到「${row.companyName}」的开通申请,申请号:${row.id}。`,
          '我们会在 1 个工作日内通过你留下的联系方式与你确认需求。',
          '开通采用人工确认,不会自动扣款;在与你确认之前不会产生任何费用。',
        ].join('\n'),
      });
    } catch (err) {
      this.logger.warn(`signup applicant email failed id=${row.id}: ${String(err)}`);
    }

    const notifyTo =
      process.env.SIGNUP_NOTIFY_EMAIL?.trim() ||
      process.env.PLATFORM_ADMIN_EMAIL?.trim();
    if (!notifyTo) {
      this.logger.log(
        `signup notify skipped(未配置 SIGNUP_NOTIFY_EMAIL / PLATFORM_ADMIN_EMAIL) id=${row.id}`,
      );
      return;
    }
    try {
      await this.email.send({
        to: notifyTo,
        subject: `新开通申请:${row.companyName}`,
        html: `
          <div>
            <h2>收到新的开通申请</h2>
            <p>申请号:${escapeHtml(row.id)}</p>
            <p>公司:${escapeHtml(row.companyName)}</p>
            <p>行业:${escapeHtml(row.industry)}</p>
            <p>联系人:${escapeHtml(row.contactName)}(${escapeHtml(applicantEmail)})</p>
            <p>请登录平台后台「开通申请」处理。</p>
          </div>`,
      });
    } catch (err) {
      this.logger.warn(`signup platform notify failed id=${row.id}: ${String(err)}`);
    }
  }

  private toDto(row: SignupRow): SignupApplicationDto {
    return {
      id: row.id,
      companyName: row.companyName,
      industry: row.industry,
      businessDesc: row.businessDesc,
      contactName: row.contactName,
      email: row.email,
      phone: row.phone,
      wechat: row.wechat,
      planIntent: row.planIntent,
      status: row.status,
      note: row.note,
      tenantId: row.tenantId,
      tenantSlug: row.tenant?.slug ?? null,
      reseller: row.reseller
        ? { id: row.reseller.id, slug: row.reseller.slug, name: row.reseller.name }
        : null,
      reviewedBy: row.reviewedBy,
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }
}

// 蜜罐命中时返回的假申请号:cuid 样式('c' + 24 位小写字母数字),与真实 id 不可区分。
function fakeCuid(): string {
  return 'c' + randomBytes(18).toString('base64url').replace(/[^a-z0-9]/g, '').padEnd(24, '0').slice(0, 24);
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
