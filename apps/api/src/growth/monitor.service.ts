import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EmailService } from '../notifications/email.service';
import { detectAlerts, type DetectedAlert } from './alert-rules';
import { SYNC_LAG_DAYS } from './gsc.service';
import type { TenantContext } from '../common/contract.types';
import type {
  GrowthAlertDto,
  GrowthAlertListQuery,
  GrowthAlertListDto,
  GrowthMonitorDto,
  UpdateGrowthMonitorDto,
  GoalProgressDto,
} from './growth.types';

// 监测与提醒(增长第三期)。
//
// 卖点是"流量掉了、关键词掉了,自动提醒" —— 老板不会自己去看数据,
// 所以必须由系统主动开口。但主动开口的产品有个致命失败模式:**说太多话**。
// 一旦开始误报,老板两周内就会把邮件设成已读不看,那时候真出问题也没人管,
// 比不做还糟。判定阈值都在 alert-rules.ts 里,每一个都在挡一类具体假警报。
//
// 这里负责的是另外三件同样关乎"别烦人"的事:
//   1. **去重**:同一个问题只留一条并累加次数,不每天新建;
//   2. **冷却**:同一条告警在冷却期内不重复发邮件;
//   3. **自动收敛**:指标回升后自动标记已解决,不留一屏历史噪音让老板手动清。

// 对比窗口:7 天。用周对比而不是日对比,是为了消掉星期效应 ——
// 搜索流量的周内波动是结构性的,拿周一比周日必然误报。
const WINDOW_DAYS = 7;

// 同一条告警的邮件冷却期。问题没解决时每天发一封,等于逼老板把邮件设成免打扰。
const NOTIFY_COOLDOWN_DAYS = 7;

function startOfUtcDay(d: Date): Date {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}

function daysBefore(base: Date, n: number): Date {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() - n);
  return d;
}

function toDto(row: any): GrowthAlertDto {
  return {
    id: row.id,
    kind: row.kind,
    severity: row.severity,
    status: row.status,
    title: row.title,
    body: row.body,
    metrics: (row.metrics as any) ?? undefined,
    occurrences: row.occurrences,
    firstSeenAt: row.firstSeenAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    resolvedAt: row.resolvedAt?.toISOString(),
  };
}

@Injectable()
export class MonitorService {
  private readonly logger = new Logger(MonitorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
  ) {}

  // ======================================================================
  // 配置与目标
  // ======================================================================

  async getMonitor(ctx: TenantContext): Promise<GrowthMonitorDto> {
    const row = await this.prisma.growthMonitor.findUnique({
      where: { tenantId: ctx.tenantId },
    });
    const blockedReason = await this.blockedReason(ctx.tenantId);
    const target = row?.monthlyClickTarget ?? null;
    const progress = target ? await this.goalProgress(ctx.tenantId, target) : undefined;

    return {
      // 没配过时也报"已启用":监测是默认开的,前端不必区分"没配过"和"配了但开着"。
      enabled: row?.enabled ?? true,
      notifyEmail: row?.notifyEmail ?? undefined,
      monthlyClickTarget: target ?? undefined,
      lastCheckedAt: row?.lastCheckedAt?.toISOString(),
      blockedReason,
      progress,
    };
  }

  private async blockedReason(tenantId: string): Promise<string | undefined> {
    const conn = await this.prisma.gscConnection.findUnique({
      where: { tenantId },
      select: { status: true },
    });
    if (conn?.status !== 'ACTIVE') {
      return '需要先接入搜索数据，否则没有可监测的指标。';
    }
    return undefined;
  }

  async updateMonitor(
    ctx: TenantContext,
    dto: UpdateGrowthMonitorDto,
  ): Promise<GrowthMonitorDto> {
    const data: Prisma.GrowthMonitorUncheckedCreateInput = { tenantId: ctx.tenantId };
    if (dto.enabled !== undefined) data.enabled = dto.enabled;
    if (dto.notifyEmail !== undefined) {
      const v = dto.notifyEmail?.trim() || null;
      // 只做基本形状校验:填错了邮件会静默发不出去,而老板永远不会发现自己没收到提醒。
      if (v && !/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(v)) {
        throw new BadRequestException('邮箱格式不对');
      }
      data.notifyEmail = v;
    }
    if (dto.monthlyClickTarget !== undefined) {
      const v = dto.monthlyClickTarget;
      if (v !== null && (!Number.isInteger(v) || v < 1)) {
        throw new BadRequestException('月度目标要是正整数');
      }
      data.monthlyClickTarget = v;
    }

    const { tenantId: _omit, ...update } = data;
    await this.prisma.growthMonitor.upsert({
      where: { tenantId: ctx.tenantId },
      create: data,
      update,
    });
    return this.getMonitor(ctx);
  }

  // 本月至今的进度与外推。
  private async goalProgress(tenantId: string, target: number): Promise<GoalProgressDto> {
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const daysInMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0),
    ).getUTCDate();

    // 数据只到 SYNC_LAG_DAYS 天前,所以"已过去的天数"要按有数据的那天算,
    // 否则分母偏大、外推值被系统性低估,会凭空多出一堆"目标要落空"。
    const settledEnd = startOfUtcDay(daysBefore(now, SYNC_LAG_DAYS - 1));
    const daysElapsed = Math.max(
      1,
      Math.round((settledEnd.getTime() - monthStart.getTime()) / 86_400_000),
    );

    const agg = await this.prisma.gscKeywordDaily.aggregate({
      where: { tenantId, date: { gte: monthStart, lt: settledEnd } },
      _sum: { clicks: true },
    });
    const current = agg._sum.clicks ?? 0;
    const projected = Math.round((current / daysElapsed) * daysInMonth);

    return {
      target,
      current,
      projected,
      daysElapsed,
      daysInMonth,
      onTrack: projected >= target,
    };
  }

  // ======================================================================
  // 告警读取
  // ======================================================================

  async listAlerts(
    ctx: TenantContext,
    query: GrowthAlertListQuery,
  ): Promise<GrowthAlertListDto> {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(Math.max(1, query.pageSize ?? 20), 100);
    const where: Prisma.GrowthAlertWhereInput = { tenantId: ctx.tenantId };
    if (query.status) where.status = query.status;

    const [items, total, openCount] = await this.prisma.$transaction([
      this.prisma.growthAlert.findMany({
        where,
        // 严重的排前面,同级按最近一次出现排 —— 老板从上往下看就是按轻重缓急。
        orderBy: [{ severity: 'desc' }, { lastSeenAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.growthAlert.count({ where }),
      this.prisma.growthAlert.count({
        where: { tenantId: ctx.tenantId, status: 'OPEN' },
      }),
    ]);
    return { items: items.map(toDto), total, page, pageSize, openCount };
  }

  async acknowledge(ctx: TenantContext, id: string): Promise<GrowthAlertDto> {
    const row = await this.prisma.growthAlert.findFirst({
      where: { id, tenantId: ctx.tenantId },
    });
    if (!row) throw new NotFoundException('提醒不存在');
    const updated = await this.prisma.growthAlert.update({
      where: { id },
      data: { status: 'ACKNOWLEDGED', acknowledgedAt: new Date() },
    });
    return toDto(updated);
  }

  // ======================================================================
  // 检测(后台任务调用)
  // ======================================================================

  // 给所有启用监测且已接入搜索数据的租户入队检测任务。
  // 只入队不检测:几百个租户串行跑会把单次 tick 拖死,且失败无法单独重试。
  async enqueueDailyCheck(jobs: {
    enqueue: (i: any) => Promise<unknown>;
  }): Promise<number> {
    const rows = await this.prisma.gscConnection.findMany({
      where: { status: 'ACTIVE' },
      select: { tenantId: true },
    });
    const day = new Date().toISOString().slice(0, 10);
    let n = 0;
    for (const r of rows) {
      const monitor = await this.prisma.growthMonitor.findUnique({
        where: { tenantId: r.tenantId },
        select: { enabled: true },
      });
      // 没配过 = 默认开启(与 getMonitor 同口径)。
      if (monitor && !monitor.enabled) continue;
      await jobs.enqueue({
        type: 'growth.monitor-check',
        payload: { tenantId: r.tenantId, day },
        // 一天一次就够:同一天重复入队直接被幂等键挡掉。
        idempotencyKey: `growth.monitor-check:${r.tenantId}:${day}`,
        tenantId: r.tenantId,
        maxAttempts: 3,
      });
      n += 1;
    }
    return n;
  }

  // 单个租户的检测。返回本次**新出现**的告警条数(供日志/测试断言)。
  async runCheck(tenantId: string): Promise<number> {
    const monitor = await this.prisma.growthMonitor.findUnique({ where: { tenantId } });
    if (monitor && !monitor.enabled) return 0;

    // 窗口:跳过最近 SYNC_LAG_DAYS 天。GSC 数据有延迟且会回填,
    // 拿还在变动的数据判定,等于自己制造波动。
    const settledEnd = startOfUtcDay(daysBefore(new Date(), SYNC_LAG_DAYS - 1));
    const curStart = daysBefore(settledEnd, WINDOW_DAYS);
    const prevStart = daysBefore(curStart, WINDOW_DAYS);

    const [site, queries, pages] = await Promise.all([
      this.siteWindows(tenantId, prevStart, curStart, settledEnd),
      this.queryWindows(tenantId, prevStart, curStart, settledEnd),
      this.pageWindows(tenantId, prevStart, curStart, settledEnd),
    ]);

    const target = monitor?.monthlyClickTarget ?? null;
    const goal = target ? await this.goalProgress(tenantId, target) : undefined;

    const detected = detectAlerts({
      site,
      queries,
      pages,
      goal: goal
        ? {
            target: goal.target,
            monthClicks: goal.current,
            daysElapsed: goal.daysElapsed,
            daysInMonth: goal.daysInMonth,
          }
        : undefined,
    });

    const fresh = await this.persist(tenantId, detected);
    await this.autoResolve(tenantId, detected);

    await this.prisma.growthMonitor.upsert({
      where: { tenantId },
      create: { tenantId, lastCheckedAt: new Date() },
      update: { lastCheckedAt: new Date() },
    });

    if (fresh.length > 0) await this.notify(tenantId, fresh);
    return fresh.length;
  }

  // ---------- 落库 ----------

  // 返回**需要通知**的告警:新出现的,或过了冷却期又还没解决的。
  private async persist(tenantId: string, detected: DetectedAlert[]): Promise<any[]> {
    const notifiable: any[] = [];
    const now = new Date();
    const cooldownBefore = daysBefore(now, NOTIFY_COOLDOWN_DAYS);

    for (const a of detected) {
      const existing = await this.prisma.growthAlert.findUnique({
        where: { tenantId_dedupeKey: { tenantId, dedupeKey: a.dedupeKey } },
      });

      if (!existing) {
        const row = await this.prisma.growthAlert.create({
          data: {
            tenantId,
            kind: a.kind,
            severity: a.severity,
            dedupeKey: a.dedupeKey,
            title: a.title,
            body: a.body,
            metrics: a.metrics as unknown as Prisma.InputJsonValue,
          },
        });
        notifiable.push(row);
        continue;
      }

      // 已存在:更新内容与次数,不新建 ——
      // 否则一周后列表里全是同一件事的 7 条重复,老板直接不看了。
      const reopened = existing.status === 'RESOLVED';
      const row = await this.prisma.growthAlert.update({
        where: { id: existing.id },
        data: {
          severity: a.severity,
          title: a.title,
          body: a.body,
          metrics: a.metrics as unknown as Prisma.InputJsonValue,
          occurrences: { increment: 1 },
          lastSeenAt: now,
          // 复发要回到未处理:问题又出现了,之前那次"已解决"不作数。
          ...(reopened ? { status: 'OPEN' as const, resolvedAt: null } : {}),
        },
      });

      // 复发、或者持续未解决且过了冷却期,才再发一次。
      // 老板已经点过"知道了"的,就别再发了 —— 他是有意选择先不处理。
      const staleEnough = !existing.notifiedAt || existing.notifiedAt < cooldownBefore;
      if (reopened || (row.status === 'OPEN' && staleEnough)) {
        notifiable.push(row);
      }
    }
    return notifiable;
  }

  // 指标回升后自动收敛,不留一屏历史噪音让老板手动清。
  private async autoResolve(tenantId: string, detected: DetectedAlert[]): Promise<void> {
    const stillFiring = new Set(detected.map((d) => d.dedupeKey));
    await this.prisma.growthAlert.updateMany({
      where: {
        tenantId,
        status: { in: ['OPEN', 'ACKNOWLEDGED'] },
        dedupeKey: { notIn: [...stillFiring] },
      },
      data: { status: 'RESOLVED', resolvedAt: new Date() },
    });
  }

  // ---------- 通知 ----------

  // 一次检测只发**一封**汇总邮件,而不是每条告警一封。
  // 站点被降权时可能同时触发十几条,分开发就是一场轰炸。
  private async notify(tenantId: string, alerts: any[]): Promise<void> {
    const to = await this.recipient(tenantId);
    if (!to) {
      this.logger.warn(`租户 ${tenantId} 没有可用收件邮箱,跳过提醒`);
      return;
    }
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true },
    });
    const critical = alerts.filter((a) => a.severity === 'CRITICAL');
    const subject =
      critical.length > 0
        ? `【${tenant?.name ?? '你的网站'}】网站流量出现异常，建议尽快查看`
        : `【${tenant?.name ?? '你的网站'}】搜索表现有几处变化`;

    const items = alerts
      .map(
        (a) =>
          `<li style="margin-bottom:12px">` +
          `<strong>${escapeHtml(a.title)}</strong>` +
          (a.severity === 'CRITICAL' ? '<span style="color:#dc2626"> · 需尽快处理</span>' : '') +
          `<div style="color:#555;margin-top:4px">${escapeHtml(a.body)}</div>` +
          `</li>`,
      )
      .join('');

    await this.email.send({
      to,
      subject,
      html:
        `<div>` +
        `<h2>${escapeHtml(subject)}</h2>` +
        `<ul style="padding-left:18px">${items}</ul>` +
        `<p style="color:#777;font-size:13px">` +
        `数据来自 Google 搜索，通常延迟 2–3 天。登录后台可以看到完整的搜索表现。` +
        `</p></div>`,
    });

    await this.prisma.growthAlert.updateMany({
      where: { id: { in: alerts.map((a) => a.id) } },
      data: { notifiedAt: new Date() },
    });
  }

  private async recipient(tenantId: string): Promise<string | null> {
    const monitor = await this.prisma.growthMonitor.findUnique({
      where: { tenantId },
      select: { notifyEmail: true },
    });
    if (monitor?.notifyEmail) return monitor.notifyEmail;
    // 没单独设就发给 OWNER —— 自动化是他开的,异常也该他知道。
    const owner = await this.prisma.membership.findFirst({
      where: { tenantId, role: 'OWNER' },
      select: { user: { select: { email: true } } },
      orderBy: { id: 'asc' },
    });
    return owner?.user?.email ?? null;
  }

  // 供周报复用:同一份"本周 vs 上周"的按词对比,不再写第三份同样的 SQL。
  // 沿用监测那套噪声门槛(展示量不足的词不参与) —— 一个一周只被看到 5 次的词
  // "进步了 10 名"毫无意义,放进周报只会让老板高兴错。
  async weeklyMovers(
    tenantId: string,
    limit = 3,
  ): Promise<{
    gainers: { query: string; from: number; to: number }[];
    losers: { query: string; from: number; to: number }[];
  }> {
    const settledEnd = startOfUtcDay(daysBefore(new Date(), SYNC_LAG_DAYS - 1));
    const curStart = daysBefore(settledEnd, WINDOW_DAYS);
    const prevStart = daysBefore(curStart, WINDOW_DAYS);
    const rows = await this.queryWindows(tenantId, prevStart, curStart, settledEnd);

    // 只看两个窗口都有量的词:一边为 0 时"排名变化"不是变化,是出现或消失。
    const comparable = rows.filter((r) => r.impressions > 0 && r.prevImpressions > 0);
    const byDelta = [...comparable].sort(
      (a, b) => a.position - a.prevPosition - (b.position - b.prevPosition),
    );
    const shape = (r: (typeof rows)[number]) => ({
      query: r.query,
      from: Number(r.prevPosition.toFixed(1)),
      to: Number(r.position.toFixed(1)),
    });
    return {
      // position 越小越好:排在最前的是进步最多的。
      gainers: byDelta.filter((r) => r.position < r.prevPosition - 1).slice(0, limit).map(shape),
      losers: byDelta
        .filter((r) => r.position > r.prevPosition + 1)
        .slice(-limit)
        .reverse()
        .map(shape),
    };
  }

  // ---------- 窗口聚合 ----------

  private async siteWindows(tenantId: string, prevStart: Date, curStart: Date, end: Date) {
    const [cur, prev] = await Promise.all([
      this.prisma.gscKeywordDaily.aggregate({
        where: { tenantId, date: { gte: curStart, lt: end } },
        _sum: { clicks: true, impressions: true },
      }),
      this.prisma.gscKeywordDaily.aggregate({
        where: { tenantId, date: { gte: prevStart, lt: curStart } },
        _sum: { clicks: true, impressions: true },
      }),
    ]);
    return {
      current: {
        clicks: cur._sum.clicks ?? 0,
        impressions: cur._sum.impressions ?? 0,
      },
      previous: {
        clicks: prev._sum.clicks ?? 0,
        impressions: prev._sum.impressions ?? 0,
      },
    };
  }

  // 两个窗口按词做全外连接。排名一律用展示量加权 ——
  // 算术平均会让一个只有 1 次展示的长尾日和一个几百次展示的日子等权,
  // 得出的"排名变化"纯属噪声,正是误报的温床。
  private async queryWindows(tenantId: string, prevStart: Date, curStart: Date, end: Date) {
    return this.prisma.$queryRaw<
      {
        query: string;
        clicks: bigint;
        impressions: bigint;
        position: number;
        prevClicks: bigint;
        prevImpressions: bigint;
        prevPosition: number;
      }[]
    >`
      WITH cur AS (
        SELECT "query",
               SUM("clicks")::bigint AS clicks,
               SUM("impressions")::bigint AS impressions,
               COALESCE(SUM("position" * "impressions") / NULLIF(SUM("impressions"), 0), 0) AS position
        FROM "GscKeywordDaily"
        WHERE "tenantId" = ${tenantId} AND "date" >= ${curStart} AND "date" < ${end}
        GROUP BY "query"
      ), prev AS (
        SELECT "query",
               SUM("clicks")::bigint AS clicks,
               SUM("impressions")::bigint AS impressions,
               COALESCE(SUM("position" * "impressions") / NULLIF(SUM("impressions"), 0), 0) AS position
        FROM "GscKeywordDaily"
        WHERE "tenantId" = ${tenantId} AND "date" >= ${prevStart} AND "date" < ${curStart}
        GROUP BY "query"
      )
      SELECT COALESCE(cur."query", prev."query") AS query,
             COALESCE(cur.clicks, 0) AS "clicks",
             COALESCE(cur.impressions, 0) AS "impressions",
             COALESCE(cur.position, 0) AS "position",
             COALESCE(prev.clicks, 0) AS "prevClicks",
             COALESCE(prev.impressions, 0) AS "prevImpressions",
             COALESCE(prev.position, 0) AS "prevPosition"
      FROM cur FULL OUTER JOIN prev ON cur."query" = prev."query"
      -- 只有上一窗口有一定量的词才值得比:新词没有可比基准,长尾词比了也是噪声。
      WHERE COALESCE(prev.impressions, 0) >= 30
      ORDER BY prev.impressions DESC
      LIMIT 200
    `.then((rows) =>
      rows.map((r) => ({
        query: r.query,
        clicks: Number(r.clicks),
        impressions: Number(r.impressions),
        position: Number(r.position),
        prevClicks: Number(r.prevClicks),
        prevImpressions: Number(r.prevImpressions),
        prevPosition: Number(r.prevPosition),
      })),
    );
  }

  private async pageWindows(tenantId: string, prevStart: Date, curStart: Date, end: Date) {
    return this.prisma.$queryRaw<
      {
        page: string;
        clicks: bigint;
        impressions: bigint;
        prevClicks: bigint;
        prevImpressions: bigint;
      }[]
    >`
      WITH cur AS (
        SELECT "page", SUM("clicks")::bigint AS clicks, SUM("impressions")::bigint AS impressions
        FROM "GscKeywordDaily"
        WHERE "tenantId" = ${tenantId} AND "date" >= ${curStart} AND "date" < ${end}
        GROUP BY "page"
      ), prev AS (
        SELECT "page", SUM("clicks")::bigint AS clicks, SUM("impressions")::bigint AS impressions
        FROM "GscKeywordDaily"
        WHERE "tenantId" = ${tenantId} AND "date" >= ${prevStart} AND "date" < ${curStart}
        GROUP BY "page"
      )
      SELECT COALESCE(cur."page", prev."page") AS page,
             COALESCE(cur.clicks, 0) AS "clicks",
             COALESCE(cur.impressions, 0) AS "impressions",
             COALESCE(prev.clicks, 0) AS "prevClicks",
             COALESCE(prev.impressions, 0) AS "prevImpressions"
      FROM cur FULL OUTER JOIN prev ON cur."page" = prev."page"
      WHERE COALESCE(prev.clicks, 0) >= 10
      ORDER BY prev.clicks DESC
      LIMIT 100
    `.then((rows) =>
      rows.map((r) => ({
        page: r.page,
        clicks: Number(r.clicks),
        impressions: Number(r.impressions),
        prevClicks: Number(r.prevClicks),
        prevImpressions: Number(r.prevImpressions),
      })),
    );
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
