import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../notifications/email.service';
import { GscService } from './gsc.service';
import { ContentPlanService } from './content-plan.service';
import { FactSheetService } from './fact-sheet.service';
import type { TenantContext } from '../common/contract.types';
import type {
  AutopilotStatusDto,
  AutopilotStepDto,
  UpdateAutopilotDto,
} from './growth.types';

// 自动托管:把四期功能串成"不用管,它自己会跑"。
//
// 这不是"把各处默认值改成 true" —— 那样不对:
// 接搜索数据要先有生效域名和已发布页面,自动写文章要先有搜索数据和足够的站内事实。
// 前置没满足时"开着"没有任何意义,反而会在后台显示一堆开着却不工作的开关。
//
// 真正要做的是**按条件自动往下推一步**,并且每推一步都用人话告诉老板。
// 因为目标客户是"建了站不会运营"的外贸老板:让他自己去四个设置页挨个打开,
// 等于这四期白做 —— 这是整个改版能不能成立的关键一环。
//
// 推进逻辑写成幂等的 reconcile:重复跑不会重复做,也不会重复发邮件。
// 触发点有两个:每天一次的定时任务,以及"刚发生了可能改变前置条件的事"(如人工批准了一篇)。

@Injectable()
export class AutopilotService {
  private readonly logger = new Logger(AutopilotService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly gsc: GscService,
    private readonly content: ContentPlanService,
    private readonly facts: FactSheetService,
  ) {}

  // ======================================================================
  // 状态
  // ======================================================================

  async status(ctx: TenantContext): Promise<AutopilotStatusDto> {
    const row = await this.prisma.growthAutopilot.findUnique({
      where: { tenantId: ctx.tenantId },
    });
    // 没配过 = 默认开(与 GrowthMonitor 同口径):不会运营的老板不会主动去开。
    const enabled = row?.enabled ?? true;
    const steps = await this.buildSteps(ctx.tenantId, row);

    return {
      enabled,
      lastCheckedAt: row?.lastCheckedAt?.toISOString(),
      steps,
      summary: this.summarize(enabled, steps),
    };
  }

  private summarize(enabled: boolean, steps: AutopilotStepDto[]): string {
    if (!enabled) return '自动托管已关闭，所有事情都要你自己来。';
    const done = steps.filter((s) => s.state === 'DONE').length;
    const waiting = steps.find((s) => s.state === 'WAITING');
    if (waiting) {
      // 在等什么要说清楚 —— 否则老板只会看到一个不动的进度条。
      return `已经替你做了 ${done} 件事。${waiting.detail}`;
    }
    return `已经替你做了 ${done} 件事，正常运转中。`;
  }

  private async buildSteps(tenantId: string, row: any): Promise<AutopilotStepDto[]> {
    const [conn, cfg, aeo] = await Promise.all([
      this.prisma.gscConnection.findUnique({
        where: { tenantId },
        select: { status: true },
      }),
      this.prisma.contentAutomation.findUnique({ where: { tenantId } }),
      this.prisma.aeoConfig.findUnique({ where: { tenantId } }),
    ]);

    const steps: AutopilotStepDto[] = [];

    // 1) 搜索数据
    if (conn?.status === 'ACTIVE') {
      steps.push({
        key: 'SEARCH_DATA',
        title: '接上了 Google 搜索数据',
        state: 'DONE',
        detail: '现在能看到客户都搜什么词找到你。',
        doneAt: row?.gscConnectedAt?.toISOString(),
      });
    } else if (conn?.status === 'VERIFYING' || conn?.status === 'PENDING') {
      steps.push({
        key: 'SEARCH_DATA',
        title: '正在接 Google 搜索数据',
        state: 'WAITING',
        detail: '正在等 Google 来抓取你的网站，通常几分钟，慢的话要几小时。',
      });
    } else {
      const reason = await this.gscBlockedReason(tenantId);
      steps.push({
        key: 'SEARCH_DATA',
        title: '接上 Google 搜索数据',
        state: 'WAITING',
        detail: reason ?? '条件已满足，很快会自动接上。',
      });
    }

    // 2) 自动写文章
    if (cfg?.enabled) {
      steps.push({
        key: 'WRITING',
        title: '开始自动写文章',
        state: 'DONE',
        detail:
          cfg.mode === 'UNATTENDED'
            ? '核验通过的文章会自动发布，不用你点。'
            : '写好后会等你过目再发。',
        doneAt: row?.contentEnabledAt?.toISOString(),
      });
    } else {
      steps.push({
        key: 'WRITING',
        title: '开始自动写文章',
        state: 'WAITING',
        detail: await this.contentBlockedReason(tenantId, conn?.status),
      });
    }

    // 3) 转无人值守
    if (cfg?.mode === 'UNATTENDED') {
      steps.push({
        key: 'UNATTENDED',
        title: '转为自动发布',
        state: 'DONE',
        detail: '你批过一篇之后，后面查得到出处的文章就自动发了。',
        doneAt: row?.unattendedAt?.toISOString(),
      });
    } else {
      steps.push({
        key: 'UNATTENDED',
        title: '转为自动发布',
        state: 'WAITING',
        detail: cfg?.enabled
          ? '你批准一篇之后，我们就自动接手，以后不用再点。'
          : '等开始写文章之后再说。',
      });
    }

    // 4) AI 收录 —— 要花钱,由客户自己决定,不替他开。
    steps.push({
      key: 'AI_VISIBILITY',
      title: '看看 AI 里搜不搜得到你',
      state: aeo?.enabled ? 'DONE' : 'MANUAL',
      detail: aeo?.enabled
        ? '每周会去问各个 AI 助手，看它们会不会推荐你。'
        : '要去问 Perplexity、ChatGPT 这些 AI 助手，每次都会产生费用，所以由你自己决定开不开。',
      doneAt: undefined,
      actionHref: aeo?.enabled ? undefined : '/admin/aeo',
      actionLabel: aeo?.enabled ? undefined : '去看看',
    });

    return steps;
  }

  private async gscBlockedReason(tenantId: string): Promise<string | undefined> {
    const domain = await this.prisma.domain.findFirst({
      where: { tenantId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!domain) return '还在等你的域名生效，域名一好我们就自动去接。';
    const page = await this.prisma.page.findFirst({
      where: { tenantId, status: 'PUBLISHED' },
      select: { id: true },
    });
    if (!page) return '网站还没有发布任何页面，先发一个页面出去。';
    return undefined;
  }

  private async contentBlockedReason(
    tenantId: string,
    connStatus?: string,
  ): Promise<string> {
    if (connStatus !== 'ACTIVE') return '等接上搜索数据之后，才知道该写什么。';
    const sheet = await this.facts.build(tenantId);
    if (!sheet.sufficient) {
      // 这条最要紧:老板得知道"补产品资料"是他唯一要做的事。
      return '站内可引用的资料还太少。把产品的规格、起订量、交期补全，我们就能开始写——不然只能靠编。';
    }
    return '条件已满足，很快会自动开始。';
  }

  async update(ctx: TenantContext, dto: UpdateAutopilotDto): Promise<AutopilotStatusDto> {
    if (dto.enabled !== undefined) {
      await this.prisma.growthAutopilot.upsert({
        where: { tenantId: ctx.tenantId },
        create: { tenantId: ctx.tenantId, enabled: dto.enabled },
        update: { enabled: dto.enabled },
      });
    }
    return this.status(ctx);
  }

  // ======================================================================
  // 推进
  // ======================================================================

  // 给所有可能推得动的租户入队。只看有 ACTIVE 域名的 —— 没域名什么也做不了。
  async enqueueDailyReconcile(jobs: {
    enqueue: (i: any) => Promise<unknown>;
  }): Promise<number> {
    const domains = await this.prisma.domain.findMany({
      where: { status: 'ACTIVE' },
      select: { tenantId: true },
      distinct: ['tenantId'],
    });
    const day = new Date().toISOString().slice(0, 10);
    let n = 0;
    for (const d of domains) {
      const row = await this.prisma.growthAutopilot.findUnique({
        where: { tenantId: d.tenantId },
        select: { enabled: true },
      });
      // 没配过 = 默认开。
      if (row && !row.enabled) continue;
      await jobs.enqueue({
        type: 'growth.autopilot',
        payload: { tenantId: d.tenantId, day },
        idempotencyKey: `growth.autopilot:${d.tenantId}:${day}`,
        tenantId: d.tenantId,
        maxAttempts: 3,
      });
      n += 1;
    }
    return n;
  }

  // 幂等:重复跑不会重复做,也不会重复发邮件(每步只在**第一次**满足条件时执行)。
  // 返回本次实际推进的步骤数,供日志与测试断言。
  async reconcile(tenantId: string): Promise<number> {
    const row = await this.prisma.growthAutopilot.findUnique({ where: { tenantId } });
    if (row && !row.enabled) return 0;

    let advanced = 0;
    const notes: string[] = [];

    // ---- 步骤 1:自动接搜索数据 ----
    const conn = await this.prisma.gscConnection.findUnique({
      where: { tenantId },
      select: { status: true },
    });
    if (!conn) {
      const blocked = await this.gscBlockedReason(tenantId);
      if (blocked) {
        notes.push(blocked);
      } else {
        try {
          const ctx = await this.content.contextFor(tenantId);
          await this.gsc.connect(ctx);
          await this.mark(tenantId, { gscConnectedAt: new Date() });
          advanced += 1;
          await this.notify(
            tenantId,
            '我们已经替你接上了 Google 搜索数据',
            '接下来你能在后台看到客户都搜哪些词找到你的网站。数据通常延迟 2–3 天，' +
              '第一批数据到位后我们会开始按这些词给你写文章。你不需要做任何事。',
          );
        } catch (e) {
          // 账号池满这类问题要留痕,但不能让整个推进挂掉。
          const msg = (e as Error)?.message ?? String(e);
          this.logger.warn(`自动接入搜索数据失败(${tenantId}): ${msg}`);
          notes.push('接搜索数据时遇到问题，我们会自动重试。');
        }
      }
    }

    // ---- 步骤 2:自动开启写文章(审批档) ----
    const connNow = await this.prisma.gscConnection.findUnique({
      where: { tenantId },
      select: { status: true },
    });
    const cfg = await this.prisma.contentAutomation.findUnique({ where: { tenantId } });
    if (connNow?.status === 'ACTIVE' && !cfg?.enabled && !row?.contentEnabledAt) {
      const sheet = await this.facts.build(tenantId);
      if (!sheet.sufficient) {
        notes.push(
          '站内可引用的资料还太少，先把产品的规格、起订量、交期补全，我们就能开始写。',
        );
      } else {
        try {
          const ctx = await this.content.contextFor(tenantId);
          // 默认审批档:新客户的第一批文章要他点一下,先建立信任 ——
          // 一上来就往人家站上发东西,是拿客户的信誉冒险。
          await this.content.updateAutomation(ctx, { enabled: true, mode: 'APPROVAL' });
          await this.content.planTopics(ctx);
          await this.mark(tenantId, { contentEnabledAt: new Date() });
          advanced += 1;
          await this.notify(
            tenantId,
            '我们开始替你写文章了',
            '已经按客户实际在搜的词挑好了选题，正在写。写好之后会在后台等你过目——' +
              '你点一下觉得没问题，以后我们就自动发，不用你再管。' +
              '所有内容只会用你后台里已有的产品资料，不会替你编。',
          );
        } catch (e) {
          const msg = (e as Error)?.message ?? String(e);
          this.logger.warn(`自动开启写文章失败(${tenantId}): ${msg}`);
          notes.push('开始写文章时遇到问题，我们会自动重试。');
        }
      }
    }

    // ---- 步骤 3:批过一篇后转无人值守 ----
    const cfgNow = await this.prisma.contentAutomation.findUnique({ where: { tenantId } });
    if (cfgNow?.enabled && cfgNow.mode === 'APPROVAL' && !row?.unattendedAt) {
      // "他批过一篇"的判据:有 PUBLISHED 的选题。
      // 审批档下发布只可能来自人工批准,所以这就是"他认可了质量"的信号。
      const approved = await this.prisma.topicCandidate.findFirst({
        where: { tenantId, status: 'PUBLISHED' },
        select: { id: true },
      });
      if (approved) {
        const ctx = await this.content.contextFor(tenantId);
        await this.content.updateAutomation(ctx, { mode: 'UNATTENDED' });
        await this.mark(tenantId, { unattendedAt: new Date() });
        advanced += 1;
        await this.notify(
          tenantId,
          '以后写好的文章我们直接发，不用你再点',
          '你已经批准过一篇，说明质量没问题。从现在起，凡是每一句都能在你后台资料里' +
            '查到出处的文章，我们会直接发布；只要有一处查不到，还是会停下来等你过目。' +
            '随时可以在后台改回「每篇都要我点」。',
        );
      }
    }

    await this.mark(tenantId, {
      lastCheckedAt: new Date(),
      lastNote: notes[0] ?? null,
    });
    return advanced;
  }

  private async mark(tenantId: string, data: Record<string, unknown>): Promise<void> {
    await this.prisma.growthAutopilot.upsert({
      where: { tenantId },
      create: { tenantId, ...(data as any) },
      update: data as any,
    });
  }

  // 自动托管替客户做了事,必须告诉他 —— 否则"网站上多了篇文章"会变成惊吓而不是惊喜。
  private async notify(tenantId: string, subject: string, body: string): Promise<void> {
    const owner = await this.prisma.membership.findFirst({
      where: { tenantId, role: 'OWNER' },
      select: { user: { select: { email: true } } },
      orderBy: { id: 'asc' },
    });
    const to = owner?.user?.email;
    if (!to) {
      this.logger.warn(`租户 ${tenantId} 没有 OWNER 邮箱,跳过托管通知`);
      return;
    }
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true },
    });
    await this.email.send({
      to,
      subject: `【${tenant?.name ?? '你的网站'}】${subject}`,
      html:
        `<div><h2>${escapeHtml(subject)}</h2>` +
        `<p style="line-height:1.7">${escapeHtml(body)}</p>` +
        `<p style="color:#777;font-size:13px">这是网站自动运营功能发出的通知。` +
        `如果你希望所有事情都自己来，可以在后台关掉自动托管。</p></div>`,
    });
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
