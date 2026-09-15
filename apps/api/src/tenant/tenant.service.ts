import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../notifications/email.service';
import type {
  TenantContext,
  TenantDetailDto,
  TenantListItem,
  TenantRole,
  TenantStatus,
} from '../common/contract.types';
import {
  CreatePlatformAdminDto,
  CreateTenantDto,
  UpdateTenantDto,
} from './dto';
import { getBlueprint } from '../theme/blueprints.data';
import { BillingService } from '../billing/billing.service';
import { EntitlementService } from '../billing/entitlement.service';

@Injectable()
export class TenantService {
  private readonly logger = new Logger(TenantService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly billing: BillingService,
    private readonly entitlements: EntitlementService,
  ) {}

  // ---------- 平台层 ----------
  async createTenant(
    dto: CreateTenantDto,
    resellerId: string | null = null,
  ): Promise<TenantListItem> {
    const exists = await this.prisma.tenant.findUnique({
      where: { slug: dto.slug },
      select: { id: true },
    });
    if (exists) throw new ConflictException('slug 已被占用');

    let siteCreated = false;
    const tenant = await this.prisma.$transaction(async (tx) => {
      // owner 用户:已存在则复用,否则新建
      let user = await tx.user.findUnique({ where: { email: dto.ownerEmail } });
      const firstAccount = !user;
      if (!user) {
        user = await tx.user.create({
          data: {
            email: dto.ownerEmail,
            password: bcrypt.hashSync(dto.ownerPassword, 10),
          },
        });
      }
      const t = await tx.tenant.create({
        data: {
          slug: dto.slug,
          name: dto.name,
          resellerId,
          plan: dto.plan ?? 'free',
          status: 'TRIAL',
          // 联系资料:传了才写,否则保持 null
          ...(dto.contactName !== undefined && { contactName: dto.contactName }),
          ...(dto.contactPhone !== undefined && {
            contactPhone: dto.contactPhone,
          }),
          ...(dto.contactEmail !== undefined && {
            contactEmail: dto.contactEmail,
          }),
          memberships: { create: { userId: user.id, role: 'OWNER' } },
          subscription: { create: this.billing.initialSubscription(dto.plan) },
        },
      });

      // 人工开通的新账号获得一次体验预算；复用账号开第二个站不重复赠送。
      const configuredTrial = Number(process.env.TRIAL_AI_CREDITS ?? 1000);
      const trialCredits = firstAccount && Number.isSafeInteger(configuredTrial) && configuredTrial >= 0
        ? Math.min(configuredTrial, 100000) : 0;
      if (trialCredits > 0) {
        await tx.tenant.update({ where: { id: t.id }, data: { aiCredits: { increment: trialCredits } } });
        await tx.aiCreditTxn.create({ data: { tenantId: t.id, delta: trialCredits, reason: 'grant', ref: `trial:${user.id}` } });
      }

      // 默认建站:挂 b2b-classic + 写显式 modules/导航,保证新租户开通即有可跑站点,
      // 且模块门控写到租户级(不走 fail-open)。后续 Owner 可在后台用行业模板向导改选/套页面。
      const bp = getBlueprint('b2b-classic');
      const tpl = bp
        ? await tx.template.findUnique({ where: { key: bp.key }, select: { id: true } })
        : null;
      if (bp && tpl) {
        await tx.site.create({
          data: {
            tenantId: t.id,
            name: dto.name,
            templateId: tpl.id,
            defaultLocale: 'en',
            headerNav: bp.header as object,
            footerNav: bp.footer as object,
            modules: bp.modules as object,
          },
        });
        siteCreated = true;
      } else {
        this.logger.warn(
          `createTenant: 未找到 b2b-classic 模板,跳过默认建站(${t.slug})`,
        );
      }
      return t;
    });

    return {
      id: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      status: tenant.status as TenantStatus,
      plan: tenant.plan,
      createdAt: tenant.createdAt.toISOString(),
      memberCount: 1,
      siteCount: siteCreated ? 1 : 0,
      reseller: resellerId
        ? await this.resellerSummary(resellerId)
        : undefined,
    };
  }

  async listTenants(resellerId?: string): Promise<TenantListItem[]> {
    const tenants = await this.prisma.tenant.findMany({
      where: resellerId ? { resellerId } : undefined,
      orderBy: { createdAt: 'desc' },
      include: {
        reseller: { select: { id: true, slug: true, name: true } },
        _count: { select: { memberships: true, sites: true } },
      },
    });
    return tenants.map((t) => ({
      id: t.id,
      slug: t.slug,
      name: t.name,
      status: t.status as TenantStatus,
      plan: t.plan,
      createdAt: t.createdAt.toISOString(),
      memberCount: t._count.memberships,
      siteCount: t._count.sites,
      reseller: t.reseller ?? undefined,
    }));
  }

  async updateStatus(id: string, status: TenantStatus): Promise<TenantListItem> {
    const exists = await this.prisma.tenant.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('租户不存在');
    const t = await this.prisma.tenant.update({
      where: { id },
      data: { status },
      include: { _count: { select: { memberships: true, sites: true } } },
    });
    return {
      id: t.id,
      slug: t.slug,
      name: t.name,
      status: t.status as TenantStatus,
      plan: t.plan,
      createdAt: t.createdAt.toISOString(),
      memberCount: t._count.memberships,
      siteCount: t._count.sites,
    };
  }

  // 租户详情:基本资料 + 联系方式 + aiCredits + 成员/站点计数 + OWNER/ADMIN 账号。
  async getTenantDetail(
    id: string,
    resellerId?: string,
  ): Promise<TenantDetailDto> {
    const t = await this.prisma.tenant.findFirst({
      where: { id, ...(resellerId ? { resellerId } : {}) },
      include: {
        reseller: { select: { id: true, slug: true, name: true } },
        _count: { select: { memberships: true, sites: true } },
        memberships: {
          where: { role: { in: ['OWNER', 'ADMIN'] } },
          include: { user: { select: { email: true, name: true } } },
          orderBy: { role: 'asc' },
        },
      },
    });
    if (!t) throw new NotFoundException('租户不存在');
    return this.toDetailDto(t);
  }

  // 编辑租户:条件更新 name/plan/contact(未传不动);slug 不可改。返回最新详情。
  async updateTenant(
    id: string,
    dto: UpdateTenantDto,
  ): Promise<TenantDetailDto> {
    const exists = await this.prisma.tenant.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('租户不存在');

    await this.prisma.tenant.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.contactName !== undefined && { contactName: dto.contactName }),
        ...(dto.contactPhone !== undefined && {
          contactPhone: dto.contactPhone,
        }),
        ...(dto.contactEmail !== undefined && {
          contactEmail: dto.contactEmail,
        }),
      },
    });
    if (dto.plan !== undefined) {
      await this.billing.syncLegacyPlan(id, dto.plan);
    }
    return this.getTenantDetail(id);
  }

  // 装配 TenantDetailDto(查询已 include _count 与 OWNER/ADMIN memberships+user)
  private toDetailDto(t: {
    id: string;
    slug: string;
    name: string;
    status: string;
    plan: string;
    createdAt: Date;
    contactName: string | null;
    contactPhone: string | null;
    contactEmail: string | null;
    aiCredits: number;
    _count: { memberships: number; sites: number };
    memberships: {
      role: string;
      user: { email: string; name: string | null };
    }[];
    reseller: { id: string; slug: string; name: string } | null;
  }): TenantDetailDto {
    return {
      id: t.id,
      slug: t.slug,
      name: t.name,
      status: t.status as TenantStatus,
      plan: t.plan,
      createdAt: t.createdAt.toISOString(),
      contactName: t.contactName ?? undefined,
      contactPhone: t.contactPhone ?? undefined,
      contactEmail: t.contactEmail ?? undefined,
      aiCredits: t.aiCredits,
      memberCount: t._count.memberships,
      siteCount: t._count.sites,
      owners: t.memberships.map((m) => ({
        email: m.user.email,
        name: m.user.name ?? undefined,
        role: m.role,
      })),
      reseller: t.reseller ?? undefined,
    };
  }

  private async resellerSummary(resellerId: string) {
    return (
      (await this.prisma.reseller.findUnique({
        where: { id: resellerId },
        select: { id: true, slug: true, name: true },
      })) ?? undefined
    );
  }

  // ---------- 平台层:员工账号管理 (SUPER_ADMIN) ----------
  // 新增平台员工(销售/客服/计费/超管)。密码 bcrypt 哈希,绝不回传。
  async createPlatformAdmin(dto: CreatePlatformAdminDto) {
    const exists = await this.prisma.platformAdmin.findUnique({
      where: { email: dto.email },
      select: { id: true },
    });
    if (exists) throw new ConflictException('该邮箱已是平台员工');
    const admin = await this.prisma.platformAdmin.create({
      data: {
        email: dto.email,
        password: bcrypt.hashSync(dto.password, 10),
        name: dto.name ?? null,
        role: dto.role,
      },
    });
    return {
      id: admin.id,
      email: admin.email,
      name: admin.name ?? undefined,
      role: admin.role,
      createdAt: admin.createdAt.toISOString(),
    };
  }

  async listPlatformAdmins() {
    const admins = await this.prisma.platformAdmin.findMany({
      orderBy: { createdAt: 'desc' },
      select: { id: true, email: true, name: true, role: true, createdAt: true },
    });
    return admins.map((a) => ({
      id: a.id,
      email: a.email,
      name: a.name ?? undefined,
      role: a.role,
      createdAt: a.createdAt.toISOString(),
    }));
  }

  // ---------- 租户层:成员管理 (OWNER) ----------
  async listMembers(ctx: TenantContext) {
    const ms = await this.prisma.membership.findMany({
      where: { tenantId: ctx.tenantId },
      include: { user: { select: { email: true, name: true } } },
      orderBy: { role: 'asc' },
    });
    return ms.map((m) => ({
      membershipId: m.id,
      userId: m.userId,
      email: m.user.email,
      name: m.user.name ?? undefined,
      role: m.role,
    }));
  }

  async inviteMember(
    ctx: TenantContext,
    email: string,
    role: TenantRole,
    initialPassword?: string,
  ) {
    // The entitlement check and membership insert share a SERIALIZABLE
    // transaction. Concurrent invitations cannot both observe the same final
    // seat and oversubscribe it; a serialization retry re-checks live usage.
    let result:
      | { membershipId: string; userId: string; email: string; role: TenantRole }
      | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        result = await this.prisma.$transaction(async (tx) => {
          await this.entitlements.assertCanAdd(ctx.tenantId, 'members', tx);

          let user = await tx.user.findUnique({ where: { email } });
          if (!user) {
            if (!initialPassword) {
              throw new BadRequestException('邀请新成员需设初始密码(>=10)');
            }
            user = await tx.user.create({
              data: {
                email,
                password: bcrypt.hashSync(initialPassword, 10),
              },
            });
          }

          const existing = await tx.membership.findUnique({
            where: { tenantId_userId: { tenantId: ctx.tenantId, userId: user.id } },
          });
          if (existing) throw new ConflictException('该用户已是成员');

          const membership = await tx.membership.create({
            data: { tenantId: ctx.tenantId, userId: user.id, role },
          });
          return {
            membershipId: membership.id,
            userId: user.id,
            email,
            role: membership.role as TenantRole,
          };
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        break;
      } catch (error) {
        if (
          attempt === 0 &&
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034'
        ) {
          continue;
        }
        throw error;
      }
    }
    if (!result) throw new ConflictException('成员席位发生并发冲突，请重试');

    // 副作用:给被邀邮箱发邀请(fire-and-forget,失败不影响业务返回)。
    this.notifyInvite(ctx, email).catch((e) =>
      this.logger.warn(`邀请通知失败 (email=${email}): ${String(e)}`),
    );

    return result;
  }

  // 查租户名与邀请人邮箱并发邀请。独立方法,异常自吞,不影响 inviteMember。
  private async notifyInvite(ctx: TenantContext, invitedEmail: string) {
    const [tenant, inviter] = await Promise.all([
      this.prisma.tenant.findUnique({
        where: { id: ctx.tenantId },
        select: { name: true },
      }),
      this.prisma.user.findUnique({
        where: { id: ctx.userId },
        select: { email: true },
      }),
    ]);
    await this.email.sendInvite(invitedEmail, {
      tenantName: tenant?.name ?? ctx.slug,
      inviterEmail: inviter?.email ?? 'unknown',
    });
  }

  // OWNER 代成员重置密码。membership 必须属于本租户。
  async resetMemberPassword(
    ctx: TenantContext,
    membershipId: string,
    newPassword: string,
  ) {
    const m = await this.prisma.membership.findUnique({
      where: { id: membershipId },
    });
    if (!m || m.tenantId !== ctx.tenantId) {
      throw new NotFoundException('成员不存在');
    }
    await this.prisma.user.update({
      where: { id: m.userId },
      data: {
        password: bcrypt.hashSync(newPassword, 10),
        authVersion: { increment: 1 },
      },
    });
    return { membershipId: m.id, ok: true as const };
  }

  // OWNER 移除成员:删 Membership 行(不删 User)。不可移除最后一个 OWNER。
  async removeMember(ctx: TenantContext, membershipId: string) {
    const m = await this.prisma.membership.findUnique({
      where: { id: membershipId },
    });
    if (!m || m.tenantId !== ctx.tenantId) {
      throw new NotFoundException('成员不存在');
    }
    if (m.role === 'OWNER') {
      const ownerCount = await this.prisma.membership.count({
        where: { tenantId: ctx.tenantId, role: 'OWNER' },
      });
      if (ownerCount <= 1) {
        throw new BadRequestException('不能移除唯一的 OWNER');
      }
    }
    // 移除 membership 后,如果这个 User 在任何租户/渠道都没有归属了,就把 User 行本身删掉。
    // 否则邮箱与口令哈希会永远留在库里:该用户已经无法登录任何工作区,却仍是一条可识别到
    // 自然人的记录 —— 属于「超出目的必要的留存」。
    //
    // 安全性:User 的外键要么级联(Membership / ResellerMembership),要么置空
    // (Lead.ownerUserId / LeadActivity.actorUserId),删除不会破坏业务数据的完整性,
    // 只是历史归属显示为空。MfaRecoveryCode 没有外键(subjectType+subjectId),
    // 必须显式清理,否则留下永远对不上人的孤儿哈希。
    const orphanUserRemoved = await this.prisma.$transaction(async (tx) => {
      await tx.membership.delete({ where: { id: membershipId } });

      const [tenantMemberships, resellerMemberships] = await Promise.all([
        tx.membership.count({ where: { userId: m.userId } }),
        tx.resellerMembership.count({ where: { userId: m.userId } }),
      ]);
      if (tenantMemberships > 0 || resellerMemberships > 0) return false;

      // subjectType 存的是 JWT 的 type(见 mfa.service:`subjectType: payload.type`),
      // 租户侧用户即 'tenant' —— 不是 'user'。写错这里不会报错,只会静静留下孤儿哈希。
      await tx.mfaRecoveryCode.deleteMany({
        where: { subjectType: 'tenant', subjectId: m.userId },
      });
      await tx.user.delete({ where: { id: m.userId } });
      return true;
    });

    // orphanUserRemoved 回传给调用方,便于后台提示「该成员已无其他工作区,账号已一并删除」。
    return { membershipId, ok: true as const, orphanUserRemoved };
  }

  // ---------- 平台层:账号生命周期 (SUPER_ADMIN) ----------
  // 重置某租户 OWNER 密码。ownerEmail 必须是该租户 :id 的 OWNER。
  async resetTenantOwnerPassword(
    tenantId: string,
    ownerEmail: string,
    newPassword: string,
  ) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (!tenant) throw new NotFoundException('租户不存在');

    const user = await this.prisma.user.findUnique({
      where: { email: ownerEmail },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('该用户不是此租户的 OWNER');

    const membership = await this.prisma.membership.findUnique({
      where: { tenantId_userId: { tenantId, userId: user.id } },
      select: { role: true },
    });
    if (!membership || membership.role !== 'OWNER') {
      throw new NotFoundException('该用户不是此租户的 OWNER');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password: bcrypt.hashSync(newPassword, 10),
        authVersion: { increment: 1 },
      },
    });
    return { tenantId, ownerEmail, ok: true as const };
  }

  // 硬删租户。不存在 → NotFound。
  //
  // **不能只靠 schema 级联**:有两条必填外键刻意没设 Cascade ——
  //   QuoteItem.product → Product、Order.quote → Quote。
  // 那是有意的:删掉一个产品不该悄悄改写历史询价单,删掉询价单不该带走已开的订单,
  // 这两条商业记录要留痕。但代价是级联删租户时它们会挡住整个删除:
  // Product/Quote 被级联删,而引用它们的行还在 → 外键违约 → 整个删除回滚。
  //
  // 症状很隐蔽:**只有产生过询价的租户删不掉**,空租户一删就成功。
  // 所以平台后台「删除用户」按钮对新客户永远好用、对有业务的老客户永远报错 ——
  // 这是清理 e2e 遗留数据时才撞上的(776 个里有 50 个删不掉)。
  //
  // 解法是按依赖顺序先清这两类,而不是把外键改成 Cascade(那会改掉上面的商业语义)。
  async deleteTenant(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (!tenant) throw new NotFoundException('租户不存在');

    await this.prisma.$transaction(async (tx) => {
      // 顺序:订单 → 询价明细 → 询价。反过来会撞上同样的外键。
      await tx.order.deleteMany({ where: { tenantId } });
      await tx.quoteItem.deleteMany({ where: { quote: { tenantId } } });
      await tx.quote.deleteMany({ where: { tenantId } });
      await tx.tenant.delete({ where: { id: tenantId } });
    });
    return { tenantId, ok: true as const };
  }

  // ---------- 平台层:员工账号生命周期 (SUPER_ADMIN) ----------
  async resetPlatformAdminPassword(id: string, newPassword: string) {
    const admin = await this.prisma.platformAdmin.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!admin) throw new NotFoundException('员工不存在');
    await this.prisma.platformAdmin.update({
      where: { id },
      data: {
        password: bcrypt.hashSync(newPassword, 10),
        authVersion: { increment: 1 },
      },
    });
    return { id, ok: true as const };
  }

  // 删员工。不可删自己;不可删最后一个 SUPER_ADMIN。
  async deletePlatformAdmin(id: string, currentAdminId: string) {
    if (id === currentAdminId) {
      throw new BadRequestException('不能删除自己');
    }
    const admin = await this.prisma.platformAdmin.findUnique({
      where: { id },
      select: { id: true, role: true },
    });
    if (!admin) throw new NotFoundException('员工不存在');
    if (admin.role === 'SUPER_ADMIN') {
      const superCount = await this.prisma.platformAdmin.count({
        where: { role: 'SUPER_ADMIN' },
      });
      if (superCount <= 1) {
        throw new BadRequestException('不能删除最后一个超级管理员');
      }
    }
    await this.prisma.platformAdmin.delete({ where: { id } });
    return { id, ok: true as const };
  }

  async updateMemberRole(
    ctx: TenantContext,
    membershipId: string,
    role: TenantRole,
  ) {
    const m = await this.prisma.membership.findUnique({
      where: { id: membershipId },
    });
    // 越权防护:目标 membership 必须属于当前租户
    if (!m || m.tenantId !== ctx.tenantId) {
      throw new NotFoundException('成员不存在');
    }

    // 不允许把唯一 OWNER 降级,避免租户失去管理员
    if (m.role === 'OWNER' && role !== 'OWNER') {
      const ownerCount = await this.prisma.membership.count({
        where: { tenantId: ctx.tenantId, role: 'OWNER' },
      });
      if (ownerCount <= 1) {
        throw new BadRequestException('不能降级唯一的 OWNER');
      }
    }

    const updated = await this.prisma.membership.update({
      where: { id: membershipId },
      data: { role },
    });
    return { membershipId: updated.id, role: updated.role };
  }
}
