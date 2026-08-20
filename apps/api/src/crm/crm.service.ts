import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';
import { AddLeadNoteDto, CreateLeadDto, UpdateLeadDto } from './dto';
import {
  LEAD_STAGES,
  type LeadActivityDto,
  type LeadDetailDto,
  type LeadDto,
  type LeadFunnelBreakdownItem,
  type LeadFunnelReport,
  type LeadFunnelStage,
  type LeadListResult,
  type LeadOwnerRef,
  type LeadSource,
  type LeadStage,
} from './crm.types';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

// 漏斗「阶梯」:LOST 不在阶梯上(丢单不代表推进),单独统计。
const LADDER: LeadStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'QUOTED', 'WON'];
const ladderIndex = (s: LeadStage): number => LADDER.indexOf(s);

// 漏斗统计的窗口内线索硬上限(防单次分析拉爆内存;超限前端应收窄时间窗)。
const MAX_FUNNEL_LEADS = 50_000;

// 表单字段 key → 线索字段的启发式映射(表单字段由租户自定义,只能猜)。
const NAME_KEYS = ['name', 'fullname', 'full_name', 'contact', 'contactname', 'buyername', '姓名', '联系人'];
const EMAIL_KEYS = ['email', 'mail', 'e_mail', 'buyeremail', '邮箱'];
const COMPANY_KEYS = ['company', 'companyname', 'org', 'organization', '公司', '企业'];
const PHONE_KEYS = ['phone', 'tel', 'mobile', 'telephone', 'whatsapp', '电话', '手机'];

type LeadWithRelations = Prisma.LeadGetPayload<{
  include: { owner: { select: { id: true; email: true; name: true } } };
}>;

// 询价单状态 → 线索阶段。PENDING 不映射(保持线索当前阶段,允许人工先推进)。
const QUOTE_STATUS_STAGE: Record<string, LeadStage | undefined> = {
  QUOTED: 'QUOTED',
  ACCEPTED: 'WON',
  REJECTED: 'LOST',
};

// CRM:线索跟进 + 转化漏斗(节点 7.2)。
//
// 设计要点:
// - 线索与来源单据 1:1(quoteId / formSubmissionId 唯一),捕获天然幂等,重复调用不会重复建。
// - 捕获由业务侧(询价/表单提交)调用,失败只告警不阻断公开提交 —— 线索是二级派生数据。
// - 所有读写一律带 tenantId 过滤;负责人必须是本租户成员,防跨租户 userId 注入。
// - 阶段/负责人变更强制写 LeadActivity(只追加),漏斗的 reached 口径依赖这条流水。
@Injectable()
export class CrmService {
  private readonly logger = new Logger(CrmService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ---------- 捕获(业务侧调用) ----------

  // 询价单 → 线索。已存在(同 quoteId)则原样返回,不覆盖人工已改的字段。
  async captureFromQuote(
    tenantId: string,
    quote: { id: string; buyerName: string; buyerEmail: string },
  ): Promise<void> {
    try {
      const existing = await this.prisma.lead.findUnique({
        where: { quoteId: quote.id },
        select: { id: true },
      });
      if (existing) return;

      await this.prisma.lead.create({
        data: {
          tenantId,
          source: 'QUOTE',
          quoteId: quote.id,
          buyerName: quote.buyerName,
          buyerEmail: quote.buyerEmail,
          activities: {
            create: {
              tenantId,
              type: 'CREATED',
              toStage: 'NEW',
              body: '来自询价单',
            },
          },
        },
      });
    } catch (e) {
      // 线索是派生数据,失败不能影响询价本身。
      this.logger.warn(`询价线索捕获失败 (quote=${quote.id}): ${String(e)}`);
    }
  }

  // 表单提交 → 线索。买家信息按字段 key 启发式提取;无邮箱也建(留姓名/电话即可跟进)。
  async captureFromFormSubmission(
    tenantId: string,
    submission: { id: string; data: unknown },
    formName: string,
  ): Promise<void> {
    try {
      const existing = await this.prisma.lead.findUnique({
        where: { formSubmissionId: submission.id },
        select: { id: true },
      });
      if (existing) return;

      const picked = this.pickBuyerFields(submission.data);
      await this.prisma.lead.create({
        data: {
          tenantId,
          source: 'FORM',
          formSubmissionId: submission.id,
          buyerName: picked.name ?? picked.email ?? '(未填写)',
          buyerEmail: picked.email ?? '',
          buyerCompany: picked.company,
          buyerPhone: picked.phone,
          activities: {
            create: {
              tenantId,
              type: 'CREATED',
              toStage: 'NEW',
              body: `来自表单「${formName}」`,
            },
          },
        },
      });
    } catch (e) {
      this.logger.warn(`表单线索捕获失败 (submission=${submission.id}): ${String(e)}`);
    }
  }

  // 询价单状态推进 → 线索阶段同步(QUOTED/ACCEPTED/REJECTED)。
  // 只在阶段确实变化时写流水;actor 为操作后台的用户。
  async syncStageFromQuote(
    tenantId: string,
    quoteId: string,
    quoteStatus: string,
    actorUserId?: string,
  ): Promise<void> {
    const target = QUOTE_STATUS_STAGE[quoteStatus];
    if (!target) return;
    try {
      const lead = await this.prisma.lead.findUnique({
        where: { quoteId },
        select: { id: true, tenantId: true, stage: true },
      });
      if (!lead || lead.tenantId !== tenantId || lead.stage === target) return;

      await this.prisma.$transaction([
        this.prisma.lead.update({
          where: { id: lead.id },
          data: {
            stage: target,
            stageChangedAt: new Date(),
            lastActivityAt: new Date(),
            closedAt: this.isTerminal(target) ? new Date() : null,
          },
        }),
        this.prisma.leadActivity.create({
          data: {
            tenantId,
            leadId: lead.id,
            actorUserId,
            type: 'STAGE_CHANGE',
            fromStage: lead.stage,
            toStage: target,
            body: `询价单状态变为 ${quoteStatus}`,
          },
        }),
      ]);
    } catch (e) {
      this.logger.warn(`询价线索阶段同步失败 (quote=${quoteId}): ${String(e)}`);
    }
  }

  // ---------- 后台:列表 / 详情 ----------

  async listLeads(
    ctx: TenantContext,
    query: {
      stage?: string;
      source?: string;
      ownerUserId?: string;
      q?: string;
      limit?: number;
      offset?: number;
    },
  ): Promise<LeadListResult> {
    const where: Prisma.LeadWhereInput = { tenantId: ctx.tenantId };

    if (query.stage) {
      if (!LEAD_STAGES.includes(query.stage as LeadStage)) {
        throw new BadRequestException('stage 取值非法');
      }
      where.stage = query.stage as LeadStage;
    }
    if (query.source) {
      if (!['FORM', 'QUOTE', 'MANUAL'].includes(query.source)) {
        throw new BadRequestException('source 取值非法');
      }
      where.source = query.source as LeadSource;
    }
    if (query.ownerUserId) {
      where.ownerUserId =
        query.ownerUserId === 'unassigned' ? null : query.ownerUserId;
    }
    if (query.q) {
      const q = query.q.trim().slice(0, 100);
      if (q) {
        where.OR = [
          { buyerName: { contains: q, mode: 'insensitive' } },
          { buyerEmail: { contains: q, mode: 'insensitive' } },
          { buyerCompany: { contains: q, mode: 'insensitive' } },
        ];
      }
    }

    const take = Math.min(Math.max(query.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    const skip = Math.max(query.offset ?? 0, 0);

    const [items, total] = await this.prisma.$transaction([
      this.prisma.lead.findMany({
        where,
        include: { owner: { select: { id: true, email: true, name: true } } },
        orderBy: { lastActivityAt: 'desc' },
        take,
        skip,
      }),
      this.prisma.lead.count({ where }),
    ]);

    return { items: items.map((l) => this.toLeadDto(l)), total };
  }

  async getLead(ctx: TenantContext, id: string): Promise<LeadDetailDto> {
    const lead = await this.prisma.lead.findFirst({
      where: { id, tenantId: ctx.tenantId },
      include: { owner: { select: { id: true, email: true, name: true } } },
    });
    if (!lead) throw new NotFoundException('线索不存在');

    const activities = await this.prisma.leadActivity.findMany({
      where: { tenantId: ctx.tenantId, leadId: id },
      include: { actor: { select: { id: true, email: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return {
      ...this.toLeadDto(lead),
      activities: activities.map((a) => this.toActivityDto(a)),
    };
  }

  // ---------- 后台:写 ----------

  async createLead(ctx: TenantContext, dto: CreateLeadDto): Promise<LeadDto> {
    if (dto.ownerUserId) await this.assertMember(ctx.tenantId, dto.ownerUserId);

    const lead = await this.prisma.lead.create({
      data: {
        tenantId: ctx.tenantId,
        source: 'MANUAL',
        buyerName: dto.buyerName,
        buyerEmail: dto.buyerEmail,
        buyerCompany: dto.buyerCompany,
        buyerPhone: dto.buyerPhone,
        ownerUserId: dto.ownerUserId,
        value: dto.value !== undefined ? new Prisma.Decimal(dto.value) : null,
        currency: dto.currency ?? 'USD',
        activities: {
          create: {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            type: 'CREATED',
            toStage: 'NEW',
            body: dto.note ?? '手工建单',
          },
        },
      },
      include: { owner: { select: { id: true, email: true, name: true } } },
    });
    return this.toLeadDto(lead);
  }

  // 局部更新。stage / ownerUserId 的变化各写一条流水;note 另写一条 NOTE。
  async updateLead(
    ctx: TenantContext,
    id: string,
    dto: UpdateLeadDto,
  ): Promise<LeadDetailDto> {
    const lead = await this.prisma.lead.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true, stage: true, ownerUserId: true },
    });
    if (!lead) throw new NotFoundException('线索不存在');

    if (dto.ownerUserId) await this.assertMember(ctx.tenantId, dto.ownerUserId);

    const now = new Date();
    const data: Prisma.LeadUpdateInput = { lastActivityAt: now };
    const activities: Prisma.LeadActivityCreateManyInput[] = [];

    if (dto.stage && dto.stage !== lead.stage) {
      data.stage = dto.stage;
      data.stageChangedAt = now;
      data.closedAt = this.isTerminal(dto.stage) ? now : null;
      activities.push({
        tenantId: ctx.tenantId,
        leadId: id,
        actorUserId: ctx.userId,
        type: 'STAGE_CHANGE',
        fromStage: lead.stage,
        toStage: dto.stage,
      });
    }

    if (dto.ownerUserId !== undefined) {
      const next = dto.ownerUserId === null ? null : dto.ownerUserId;
      if (next !== lead.ownerUserId) {
        data.owner = next ? { connect: { id: next } } : { disconnect: true };
        activities.push({
          tenantId: ctx.tenantId,
          leadId: id,
          actorUserId: ctx.userId,
          type: 'OWNER_CHANGE',
          body: next ? `负责人变更为 ${next}` : '取消负责人分配',
        });
      }
    }

    if (dto.value !== undefined) {
      data.value = dto.value === null ? null : new Prisma.Decimal(dto.value);
    }
    if (dto.currency !== undefined) data.currency = dto.currency;
    if (dto.buyerCompany !== undefined) data.buyerCompany = dto.buyerCompany;
    if (dto.buyerPhone !== undefined) data.buyerPhone = dto.buyerPhone;
    if (dto.lostReason !== undefined) data.lostReason = dto.lostReason;

    if (dto.note) {
      activities.push({
        tenantId: ctx.tenantId,
        leadId: id,
        actorUserId: ctx.userId,
        type: 'NOTE',
        body: dto.note,
      });
    }

    await this.prisma.$transaction([
      this.prisma.lead.update({ where: { id }, data }),
      ...(activities.length
        ? [this.prisma.leadActivity.createMany({ data: activities })]
        : []),
    ]);

    return this.getLead(ctx, id);
  }

  async addNote(
    ctx: TenantContext,
    id: string,
    dto: AddLeadNoteDto,
  ): Promise<LeadDetailDto> {
    const lead = await this.prisma.lead.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!lead) throw new NotFoundException('线索不存在');

    await this.prisma.$transaction([
      this.prisma.leadActivity.create({
        data: {
          tenantId: ctx.tenantId,
          leadId: id,
          actorUserId: ctx.userId,
          type: 'NOTE',
          body: dto.body,
        },
      }),
      this.prisma.lead.update({
        where: { id },
        data: { lastActivityAt: new Date() },
      }),
    ]);

    return this.getLead(ctx, id);
  }

  // ---------- 转化漏斗 ----------
  //
  // 口径:统计 createdAt ∈ [from, to) 的线索。
  // current = 当前停留在该阶段;reached = 曾到达该阶段(含当前阶段更靠后、或流水里到达过)。
  // 用 reached 算转化率,避免「已推进到后面的线索」被误算成该阶段流失。
  async funnel(
    ctx: TenantContext,
    fromRaw?: string,
    toRaw?: string,
  ): Promise<LeadFunnelReport> {
    const to = this.parseDate(toRaw) ?? new Date();
    const from =
      this.parseDate(fromRaw) ??
      new Date(to.getTime() - 90 * 24 * 60 * 60 * 1000);
    if (from.getTime() >= to.getTime()) {
      throw new BadRequestException('from 必须早于 to');
    }

    const window = { gte: from, lt: to };
    const leads = await this.prisma.lead.findMany({
      where: { tenantId: ctx.tenantId, createdAt: window },
      select: {
        id: true,
        stage: true,
        source: true,
        ownerUserId: true,
        value: true,
        createdAt: true,
        closedAt: true,
      },
      take: MAX_FUNNEL_LEADS,
    });

    // 曾到达过的阶段(来自只追加的流水)。
    const reachedFromLog = await this.prisma.leadActivity.findMany({
      where: {
        tenantId: ctx.tenantId,
        toStage: { not: null },
        lead: { createdAt: window },
      },
      select: { leadId: true, toStage: true },
    });
    const everReached = new Map<string, Set<LeadStage>>();
    for (const a of reachedFromLog) {
      if (!a.toStage) continue;
      const set = everReached.get(a.leadId) ?? new Set<LeadStage>();
      set.add(a.toStage as LeadStage);
      everReached.set(a.leadId, set);
    }

    const total = leads.length;
    const won = leads.filter((l) => l.stage === 'WON').length;
    const lost = leads.filter((l) => l.stage === 'LOST').length;

    const stages: LeadFunnelStage[] = LEAD_STAGES.map((stage) => {
      const current = leads.filter((l) => l.stage === stage).length;
      const reached = leads.filter((l) =>
        this.hasReached(l.stage as LeadStage, everReached.get(l.id), stage),
      ).length;
      return {
        stage,
        current,
        reached,
        reachedRate: total ? this.round4(reached / total) : 0,
      };
    });

    // 成交金额与平均关闭时长。
    let wonValue = 0;
    for (const l of leads) {
      if (l.stage === 'WON' && l.value) wonValue += Number(l.value);
    }
    const closed = leads.filter((l) => l.closedAt);
    const avgHoursToClose = closed.length
      ? this.round4(
          closed.reduce(
            (acc, l) =>
              acc + (l.closedAt!.getTime() - l.createdAt.getTime()) / 3_600_000,
            0,
          ) / closed.length,
        )
      : undefined;

    // 分组:来源 / 负责人。
    const bySource = this.breakdown(
      leads,
      (l) => l.source,
      (key) => key,
    );
    const ownerIds = [
      ...new Set(leads.map((l) => l.ownerUserId).filter((v): v is string => !!v)),
    ];
    const owners = ownerIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: ownerIds } },
          select: { id: true, email: true, name: true },
        })
      : [];
    const ownerLabel = new Map(owners.map((u) => [u.id, u.name ?? u.email]));
    const byOwner = this.breakdown(
      leads,
      (l) => l.ownerUserId ?? 'unassigned',
      (key) => (key === 'unassigned' ? '未分配' : ownerLabel.get(key) ?? key),
    );

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      total,
      won,
      lost,
      open: total - won - lost,
      winRate: total ? this.round4(won / total) : 0,
      wonValue: Math.round(wonValue * 100) / 100,
      avgHoursToClose,
      stages,
      bySource,
      byOwner,
    };
  }

  // ---------- 内部 ----------

  // 某线索是否「曾到达」目标阶段:流水里到达过,或当前阶段在阶梯上不早于目标。
  private hasReached(
    current: LeadStage,
    log: Set<LeadStage> | undefined,
    target: LeadStage,
  ): boolean {
    if (current === target) return true;
    if (log?.has(target)) return true;
    // LOST 不在阶梯上:不能由「当前更靠后」推出到达过 LOST,也不能由 LOST 推出到达过别的阶段。
    const ci = ladderIndex(current);
    const ti = ladderIndex(target);
    if (ci < 0 || ti < 0) return false;
    return ci >= ti;
  }

  private breakdown<T extends { stage: string }>(
    leads: T[],
    keyOf: (l: T) => string,
    labelOf: (key: string) => string,
  ): LeadFunnelBreakdownItem[] {
    const acc = new Map<string, { total: number; won: number }>();
    for (const l of leads) {
      const key = keyOf(l);
      const cur = acc.get(key) ?? { total: 0, won: 0 };
      cur.total += 1;
      if (l.stage === 'WON') cur.won += 1;
      acc.set(key, cur);
    }
    return [...acc.entries()]
      .map(([key, v]) => ({
        key,
        label: labelOf(key),
        total: v.total,
        won: v.won,
        winRate: v.total ? this.round4(v.won / v.total) : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }

  // 负责人必须是本租户成员 —— 挡住跨租户 userId 注入。
  private async assertMember(tenantId: string, userId: string): Promise<void> {
    const member = await this.prisma.membership.findFirst({
      where: { tenantId, userId },
      select: { id: true },
    });
    if (!member) throw new BadRequestException('负责人不是本站点成员');
  }

  private isTerminal(stage: LeadStage): boolean {
    return stage === 'WON' || stage === 'LOST';
  }

  private parseDate(raw?: string): Date | undefined {
    if (!raw) return undefined;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) {
      throw new BadRequestException('时间参数格式非法(需 ISO 日期)');
    }
    return d;
  }

  private round4(n: number): number {
    return Math.round(n * 10_000) / 10_000;
  }

  // 表单自定义字段 → 买家信息(按 key 小写去分隔符后匹配别名表)。
  private pickBuyerFields(data: unknown): {
    name?: string;
    email?: string;
    company?: string;
    phone?: string;
  } {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    const entries = Object.entries(data as Record<string, unknown>).filter(
      (e): e is [string, string] => typeof e[1] === 'string' && e[1] !== '',
    );
    const find = (aliases: string[]): string | undefined => {
      for (const [k, v] of entries) {
        const norm = k.toLowerCase().replace(/[\s_-]/g, '');
        if (aliases.some((a) => norm === a.replace(/[\s_-]/g, ''))) return v;
      }
      // 宽松兜底:包含关系(如 contact_email)
      for (const [k, v] of entries) {
        const norm = k.toLowerCase().replace(/[\s_-]/g, '');
        if (aliases.some((a) => norm.includes(a.replace(/[\s_-]/g, '')))) return v;
      }
      return undefined;
    };
    return {
      name: find(NAME_KEYS)?.slice(0, 200),
      email: find(EMAIL_KEYS)?.slice(0, 200),
      company: find(COMPANY_KEYS)?.slice(0, 200),
      phone: find(PHONE_KEYS)?.slice(0, 200),
    };
  }

  private toLeadDto(lead: LeadWithRelations): LeadDto {
    return {
      id: lead.id,
      source: lead.source as LeadSource,
      quoteId: lead.quoteId ?? undefined,
      formSubmissionId: lead.formSubmissionId ?? undefined,
      buyerName: lead.buyerName,
      buyerEmail: lead.buyerEmail,
      buyerCompany: lead.buyerCompany ?? undefined,
      buyerPhone: lead.buyerPhone ?? undefined,
      stage: lead.stage as LeadStage,
      owner: lead.owner ? this.toOwnerRef(lead.owner) : undefined,
      value: lead.value !== null ? Number(lead.value) : undefined,
      currency: lead.currency,
      lostReason: lead.lostReason ?? undefined,
      createdAt: lead.createdAt.toISOString(),
      stageChangedAt: lead.stageChangedAt.toISOString(),
      lastActivityAt: lead.lastActivityAt.toISOString(),
      closedAt: lead.closedAt?.toISOString(),
    };
  }

  private toOwnerRef(u: {
    id: string;
    email: string;
    name: string | null;
  }): LeadOwnerRef {
    return { userId: u.id, email: u.email, name: u.name ?? undefined };
  }

  private toActivityDto(a: {
    id: string;
    type: string;
    fromStage: string | null;
    toStage: string | null;
    body: string | null;
    createdAt: Date;
    actor: { id: string; email: string; name: string | null } | null;
  }): LeadActivityDto {
    return {
      id: a.id,
      type: a.type as LeadActivityDto['type'],
      fromStage: (a.fromStage as LeadStage | null) ?? undefined,
      toStage: (a.toStage as LeadStage | null) ?? undefined,
      body: a.body ?? undefined,
      actor: a.actor ? this.toOwnerRef(a.actor) : undefined,
      createdAt: a.createdAt.toISOString(),
    };
  }
}
