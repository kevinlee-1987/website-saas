import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { TenantContext } from '../common/contract.types';
import { sealSecret } from '../common/secret-box';
import { JobQueueService } from '../jobs/job-queue.service';
import { GscClient } from './gsc.client';
import type {
  GscAccountDto,
  GscConnectionDto,
  GscOpportunityRow,
  GscOverviewDto,
  GscPageRow,
  GscQueryRow,
  GscRowList,
} from './growth.types';

// 机会词口径:排名在 8–20 之间(已相关、差临门一脚),且展示量达到下限。
const OPPORTUNITY_MIN_POSITION = 8;
const OPPORTUNITY_MAX_POSITION = 20;

// 明细保留期。GSC 自己只留 16 个月,我们留 13 个月:够做同比,又不让表无限涨。
const RETENTION_MONTHS = 13;

// GSC 数据有 2–3 天回填延迟,拉太新的日期会拿到不完整数据。
export const SYNC_LAG_DAYS = 3;

// 首次接入后回补的天数。拆成一天一个任务交给队列排队,不要一次性同步拉。
const BACKFILL_DAYS = 90;

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

// 数据量太少时,报表页应显示"正在积累"而不是一张空表 —— 否则老板第一次点进来
// 就以为产品坏了。新站接入后通常要 3–7 天才有数据。
const WARMUP_ROW_THRESHOLD = 20;

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - n);
  return d;
}

@Injectable()
export class GscService {
  private readonly logger = new Logger(GscService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly client: GscClient,
    private readonly jobs: JobQueueService,
  ) {}

  // ---------- 连接生命周期 ----------

  async getConnection(ctx: TenantContext): Promise<GscConnectionDto> {
    const conn = await this.prisma.gscConnection.findUnique({
      where: { tenantId: ctx.tenantId },
    });
    if (!conn) {
      return { status: 'NOT_CONNECTED', blockedReason: await this.blockedReason(ctx.tenantId) };
    }
    return {
      status: conn.status,
      siteUrl: conn.siteUrl,
      lastSyncedAt: conn.lastSyncedAt?.toISOString(),
      lastSyncDate: conn.lastSyncDate ? ymd(conn.lastSyncDate) : undefined,
      lastError: conn.lastError ?? undefined,
    };
  }

  // 接入前置条件。UI 应据此禁用按钮并说明原因 —— 在 PENDING 域名上发起接入必然失败,
  // 让用户点了再报错是最差的体验。
  private async blockedReason(tenantId: string): Promise<string | undefined> {
    const domain = await this.prisma.domain.findFirst({
      where: { tenantId, status: 'ACTIVE' },
      select: { hostname: true },
    });
    if (!domain) {
      return '需要先绑定并激活自定义域名(Google 要能抓到你的站点才能验证所有权)';
    }
    const published = await this.prisma.page.count({
      where: { tenantId, status: 'PUBLISHED' },
    });
    if (published === 0) {
      return '站点还没有已发布的页面,Google 抓不到内容';
    }
    return undefined;
  }

  // 发起接入:选账号分片 → 取验证令牌 → 落库 → 入队验证任务。
  async connect(ctx: TenantContext): Promise<GscConnectionDto> {
    const existing = await this.prisma.gscConnection.findUnique({
      where: { tenantId: ctx.tenantId },
    });
    if (existing && existing.status === 'ACTIVE') {
      throw new ConflictException('该站点已接入 Search Console');
    }

    const blocked = await this.blockedReason(ctx.tenantId);
    if (blocked) throw new BadRequestException(blocked);

    const domain = await this.prisma.domain.findFirst({
      where: { tenantId: ctx.tenantId, status: 'ACTIVE' },
      select: { hostname: true },
    });
    const siteUrl = `https://${domain!.hostname}/`;

    const account = await this.pickAccount();
    const verificationToken = await this.client.getVerificationToken(
      account.refreshToken,
      siteUrl,
    );

    const conn = await this.prisma.$transaction(async (tx) => {
      const row = await tx.gscConnection.upsert({
        where: { tenantId: ctx.tenantId },
        create: {
          tenantId: ctx.tenantId,
          accountId: account.id,
          siteUrl,
          status: 'VERIFYING',
          verificationToken,
        },
        update: {
          accountId: account.id,
          siteUrl,
          status: 'VERIFYING',
          verificationToken,
          lastError: null,
        },
      });
      // 只有新建才占用配额;重连不重复计数。
      if (!existing) {
        await tx.gscAccount.update({
          where: { id: account.id },
          data: { propertyCount: { increment: 1 } },
        });
      }
      return row;
    });

    // 验证令牌要先出现在站点 <head> 里,Google 才抓得到 —— 站点渲染读的是
    // GscConnection.verificationToken,而公开读有缓存,这里主动失效一次。
    await this.jobs.enqueue({
      type: 'growth.gsc-verify',
      payload: { tenantId: ctx.tenantId },
      idempotencyKey: `growth.gsc-verify:${ctx.tenantId}`,
      tenantId: ctx.tenantId,
      maxAttempts: 5,
    });

    return {
      status: conn.status,
      siteUrl: conn.siteUrl,
    };
  }

  // 选一个还有余量的账号。没有可用账号时给出明确错误,而不是静默失败 ——
  // 这是平台侧需要立刻处理的运营事件(加账号)。
  private async pickAccount() {
    const account = await this.prisma.gscAccount.findFirst({
      where: { status: 'ACTIVE' },
      orderBy: { propertyCount: 'asc' },
    });
    if (!account) {
      throw new ConflictException(
        '平台暂无可用的 Search Console 账号配额,请联系平台管理员',
      );
    }
    if (account.propertyCount >= account.maxProperties) {
      // 顺手标记已满,下次不再选中它。
      await this.prisma.gscAccount.update({
        where: { id: account.id },
        data: { status: 'EXHAUSTED' },
      });
      throw new ConflictException(
        '平台 Search Console 账号配额已用尽,请联系平台管理员新增账号',
      );
    }
    return account;
  }

  // 供站点渲染层读取:要注入 <head> 的验证 meta 内容。未接入返回 null。
  async verificationTokenFor(tenantId: string): Promise<string | null> {
    const conn = await this.prisma.gscConnection.findUnique({
      where: { tenantId },
      select: { verificationToken: true },
    });
    return conn?.verificationToken ?? null;
  }

  // ---------- 任务执行体 ----------

  // 验证 + 加入 property。失败抛出,交由队列退避重试(新站要等 Google 抓取,前几次失败正常)。
  async runVerify(tenantId: string): Promise<void> {
    const conn = await this.prisma.gscConnection.findUnique({
      where: { tenantId },
      include: { account: true },
    });
    if (!conn) return;

    try {
      await this.client.verifySite(conn.account.refreshToken, conn.siteUrl);
      await this.client.addSite(conn.account.refreshToken, conn.siteUrl);
      await this.prisma.gscConnection.update({
        where: { id: conn.id },
        data: { status: 'ACTIVE', lastError: null },
      });
      // 验证成功即回补历史,让老板立刻有东西可看,而不是等明天。
      await this.enqueueBackfill(tenantId, conn.id);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await this.prisma.gscConnection.update({
        where: { id: conn.id },
        data: { lastError: message.slice(0, 500) },
      });
      throw e;
    }
  }

  // 重试耗尽时由 worker 调用:落 FAILED,让后台看得见而不是永远停在 VERIFYING。
  async markVerifyFailed(tenantId: string): Promise<void> {
    await this.prisma.gscConnection
      .update({ where: { tenantId }, data: { status: 'FAILED' } })
      .catch(() => undefined);
  }

  private async enqueueBackfill(tenantId: string, connectionId: string): Promise<void> {
    for (let i = 0; i < BACKFILL_DAYS; i++) {
      const date = ymd(daysAgo(SYNC_LAG_DAYS + i));
      await this.jobs.enqueue({
        type: 'growth.gsc-sync',
        payload: { connectionId, date },
        idempotencyKey: `growth.gsc-sync:${connectionId}:${date}`,
        tenantId,
        maxAttempts: 3,
      });
    }
  }

  // 拉某个连接某一天的数据。按 @@unique 做 upsert,重跑同一天不产生重复行。
  async runSync(connectionId: string, date: string): Promise<number> {
    const conn = await this.prisma.gscConnection.findUnique({
      where: { id: connectionId },
      include: { account: true },
    });
    if (!conn || conn.status !== 'ACTIVE') return 0;

    const rows = await this.client.fetchDay(conn.account.refreshToken, conn.siteUrl, date);
    const day = new Date(`${date}T00:00:00.000Z`);

    for (const row of rows) {
      await this.prisma.gscKeywordDaily.upsert({
        where: {
          connectionId_date_query_page: {
            connectionId,
            date: day,
            query: row.query,
            page: row.page,
          },
        },
        create: {
          tenantId: conn.tenantId,
          connectionId,
          date: day,
          query: row.query,
          page: row.page,
          clicks: row.clicks,
          impressions: row.impressions,
          position: row.position,
        },
        update: {
          clicks: row.clicks,
          impressions: row.impressions,
          position: row.position,
        },
      });
    }

    // lastSyncDate 只前进不后退:回补历史时不应把"已同步到哪天"改小。
    await this.prisma.gscConnection.update({
      where: { id: connectionId },
      data: {
        lastSyncedAt: new Date(),
        lastError: null,
        ...(!conn.lastSyncDate || conn.lastSyncDate < day ? { lastSyncDate: day } : {}),
      },
    });
    return rows.length;
  }

  // 每日调度:给所有 ACTIVE 连接入队一个同步任务。
  // Cron 只负责入队,不在 tick 里直接拉数据 —— 几百个站串行拉会把 tick 拖死,
  // 且失败无法单独重试。
  async enqueueDailySync(): Promise<number> {
    const conns = await this.prisma.gscConnection.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true, tenantId: true },
    });
    const date = ymd(daysAgo(SYNC_LAG_DAYS));
    for (const conn of conns) {
      await this.jobs.enqueue({
        type: 'growth.gsc-sync',
        payload: { connectionId: conn.id, date },
        idempotencyKey: `growth.gsc-sync:${conn.id}:${date}`,
        tenantId: conn.tenantId,
        maxAttempts: 3,
      });
    }
    return conns.length;
  }

  // 保留期清理。第一期就要做:等表涨到几千万行再补,清理本身会变成事故。
  async runRetention(): Promise<number> {
    const cutoff = new Date();
    cutoff.setUTCMonth(cutoff.getUTCMonth() - RETENTION_MONTHS);
    const res = await this.prisma.gscKeywordDaily.deleteMany({
      where: { date: { lt: cutoff } },
    });
    if (res.count > 0) {
      this.logger.log(`GSC 明细清理:删除 ${res.count} 行(${RETENTION_MONTHS} 个月前)`);
    }
    return res.count;
  }

  // ---------- 报表 ----------

  async overview(ctx: TenantContext, from?: string, to?: string): Promise<GscOverviewDto> {
    const range = this.resolveRange(from, to);
    const spanDays = Math.max(
      1,
      Math.round((range.to.getTime() - range.from.getTime()) / 86_400_000),
    );
    const prevFrom = new Date(range.from.getTime() - spanDays * 86_400_000);

    const [current, previous, totalRows] = await Promise.all([
      this.aggregate(ctx.tenantId, range.from, range.to),
      this.aggregate(ctx.tenantId, prevFrom, range.from),
      this.prisma.gscKeywordDaily.count({ where: { tenantId: ctx.tenantId } }),
    ]);

    return {
      from: ymd(range.from),
      to: ymd(range.to),
      ...current,
      previous: previous.impressions > 0 ? previous : undefined,
      warmingUp: totalRows < WARMUP_ROW_THRESHOLD,
    };
  }

  private async aggregate(tenantId: string, from: Date, to: Date) {
    const agg = await this.prisma.gscKeywordDaily.aggregate({
      where: { tenantId, date: { gte: from, lt: to } },
      _sum: { clicks: true, impressions: true },
    });
    const clicks = agg._sum.clicks ?? 0;
    const impressions = agg._sum.impressions ?? 0;

    // 平均排名要按展示量加权 —— 简单取算术平均会让一个只有 1 次展示的长尾词
    // 和一个几千次展示的主词等权,得出的数字毫无意义。
    const weighted = await this.prisma.$queryRaw<{ pos: number | null }[]>`
      SELECT SUM("position" * "impressions") / NULLIF(SUM("impressions"), 0) AS pos
      FROM "GscKeywordDaily"
      WHERE "tenantId" = ${tenantId} AND "date" >= ${from} AND "date" < ${to}
    `;

    return {
      clicks,
      impressions,
      ctr: impressions > 0 ? clicks / impressions : 0,
      position: Number(weighted[0]?.pos ?? 0),
    };
  }

  async queries(
    ctx: TenantContext,
    params: { from?: string; to?: string; q?: string; page?: number; pageSize?: number; sort?: string },
  ): Promise<GscRowList<GscQueryRow>> {
    const range = this.resolveRange(params.from, params.to);
    const pageNum = Math.max(1, params.page ?? 1);
    const size = Math.min(MAX_PAGE_SIZE, Math.max(1, params.pageSize ?? DEFAULT_PAGE_SIZE));
    const sort = this.resolveSort(params.sort);
    const kw = params.q?.trim().slice(0, 100);

    const rows = await this.prisma.$queryRaw<
      { query: string; clicks: bigint; impressions: bigint; pos: number }[]
    >`
      SELECT "query",
             SUM("clicks")::bigint AS clicks,
             SUM("impressions")::bigint AS impressions,
             SUM("position" * "impressions") / NULLIF(SUM("impressions"), 0) AS pos
      FROM "GscKeywordDaily"
      WHERE "tenantId" = ${ctx.tenantId}
        AND "date" >= ${range.from} AND "date" < ${range.to}
        ${kw ? Prisma.sql`AND "query" ILIKE ${'%' + kw + '%'}` : Prisma.empty}
      GROUP BY "query"
      ORDER BY ${Prisma.raw(sort.column)} ${Prisma.raw(sort.direction)}
      LIMIT ${size} OFFSET ${(pageNum - 1) * size}
    `;

    const totalRes = await this.prisma.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(DISTINCT "query")::bigint AS n
      FROM "GscKeywordDaily"
      WHERE "tenantId" = ${ctx.tenantId}
        AND "date" >= ${range.from} AND "date" < ${range.to}
        ${kw ? Prisma.sql`AND "query" ILIKE ${'%' + kw + '%'}` : Prisma.empty}
    `;

    return {
      items: rows.map((r) => this.toRow(r.query, r)),
      total: Number(totalRes[0]?.n ?? 0),
      page: pageNum,
      pageSize: size,
    };
  }

  async pages(
    ctx: TenantContext,
    params: { from?: string; to?: string; page?: number; pageSize?: number },
  ): Promise<GscRowList<GscPageRow>> {
    const range = this.resolveRange(params.from, params.to);
    const pageNum = Math.max(1, params.page ?? 1);
    const size = Math.min(MAX_PAGE_SIZE, Math.max(1, params.pageSize ?? DEFAULT_PAGE_SIZE));

    const rows = await this.prisma.$queryRaw<
      { page: string; clicks: bigint; impressions: bigint; pos: number }[]
    >`
      SELECT "page",
             SUM("clicks")::bigint AS clicks,
             SUM("impressions")::bigint AS impressions,
             SUM("position" * "impressions") / NULLIF(SUM("impressions"), 0) AS pos
      FROM "GscKeywordDaily"
      WHERE "tenantId" = ${ctx.tenantId}
        AND "date" >= ${range.from} AND "date" < ${range.to}
      GROUP BY "page"
      ORDER BY clicks DESC
      LIMIT ${size} OFFSET ${(pageNum - 1) * size}
    `;
    const totalRes = await this.prisma.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(DISTINCT "page")::bigint AS n
      FROM "GscKeywordDaily"
      WHERE "tenantId" = ${ctx.tenantId}
        AND "date" >= ${range.from} AND "date" < ${range.to}
    `;

    return {
      items: rows.map((r) => ({
        page: r.page,
        clicks: Number(r.clicks),
        impressions: Number(r.impressions),
        ctr: Number(r.impressions) > 0 ? Number(r.clicks) / Number(r.impressions) : 0,
        position: Number(r.pos ?? 0),
      })),
      total: Number(totalRes[0]?.n ?? 0),
      page: pageNum,
      pageSize: size,
    };
  }

  // 机会词:报表页最有说服力的部分,也是第二期自动选题的输入。
  async opportunities(
    ctx: TenantContext,
    params: { from?: string; to?: string; minImpressions?: number; limit?: number },
  ): Promise<GscOpportunityRow[]> {
    const range = this.resolveRange(params.from, params.to);
    const minImpressions = Math.max(1, params.minImpressions ?? 10);
    const limit = Math.min(100, Math.max(1, params.limit ?? 20));

    const rows = await this.prisma.$queryRaw<
      {
        query: string;
        clicks: bigint;
        impressions: bigint;
        pos: number;
        top_page: string;
        page_count: bigint;
      }[]
    >`
      WITH agg AS (
        SELECT "query",
               SUM("clicks")::bigint AS clicks,
               SUM("impressions")::bigint AS impressions,
               SUM("position" * "impressions") / NULLIF(SUM("impressions"), 0) AS pos,
               COUNT(DISTINCT "page")::bigint AS page_count
        FROM "GscKeywordDaily"
        WHERE "tenantId" = ${ctx.tenantId}
          AND "date" >= ${range.from} AND "date" < ${range.to}
        GROUP BY "query"
      ),
      per_page AS (
        SELECT "query", "page", SUM("impressions")::bigint AS imp
        FROM "GscKeywordDaily"
        WHERE "tenantId" = ${ctx.tenantId}
          AND "date" >= ${range.from} AND "date" < ${range.to}
        GROUP BY "query", "page"
      ),
      -- 该词展示量最高的那个页面 = 它当前主要的落点。
      -- 第二期据此判断「优化已有页」还是「写新页」。
      top_pages AS (
        SELECT DISTINCT ON ("query") "query", "page"
        FROM per_page
        ORDER BY "query", imp DESC
      )
      SELECT agg."query", agg.clicks, agg.impressions, agg.pos, agg.page_count,
             tp."page" AS top_page
      FROM agg
      JOIN top_pages tp ON tp."query" = agg."query"
      WHERE agg.pos >= ${OPPORTUNITY_MIN_POSITION}
        AND agg.pos <= ${OPPORTUNITY_MAX_POSITION}
        AND agg.impressions >= ${minImpressions}
      ORDER BY agg.impressions DESC
      LIMIT ${limit}
    `;

    return rows.map((r) => ({
      ...this.toRow(r.query, r),
      topPage: r.top_page,
      pageCount: Number(r.page_count),
    }));
  }

  private toRow(
    query: string,
    r: { clicks: bigint; impressions: bigint; pos: number },
  ): GscQueryRow {
    const clicks = Number(r.clicks);
    const impressions = Number(r.impressions);
    return {
      query,
      clicks,
      impressions,
      ctr: impressions > 0 ? clicks / impressions : 0,
      position: Number(r.pos ?? 0),
    };
  }

  // 排序字段白名单 —— 直接拼进 SQL,绝不能接受任意输入。
  private resolveSort(sort?: string): { column: string; direction: string } {
    switch (sort) {
      case 'impressions':
        return { column: 'impressions', direction: 'DESC' };
      case 'position':
        return { column: 'pos', direction: 'ASC' };
      case 'ctr':
        return { column: 'clicks', direction: 'DESC' };
      default:
        return { column: 'clicks', direction: 'DESC' };
    }
  }

  private resolveRange(from?: string, to?: string): { from: Date; to: Date } {
    const parse = (v?: string): Date | undefined => {
      if (!v) return undefined;
      const d = new Date(`${v}T00:00:00.000Z`);
      if (Number.isNaN(d.getTime())) throw new BadRequestException('日期格式非法(需 YYYY-MM-DD)');
      return d;
    };
    const toDate = parse(to) ?? daysAgo(SYNC_LAG_DAYS - 1);
    const fromDate = parse(from) ?? new Date(toDate.getTime() - 28 * 86_400_000);
    if (fromDate >= toDate) throw new BadRequestException('from 必须早于 to');
    return { from: fromDate, to: toDate };
  }

  // ---------- 平台侧账号池 ----------

  async listAccounts(): Promise<GscAccountDto[]> {
    const rows = await this.prisma.gscAccount.findMany({
      orderBy: { createdAt: 'asc' },
    });
    // 绝不回传 refreshToken,哪怕是超管。
    return rows.map((a) => ({
      id: a.id,
      email: a.email,
      status: a.status,
      propertyCount: a.propertyCount,
      maxProperties: a.maxProperties,
      lastErrorAt: a.lastErrorAt?.toISOString(),
      lastError: a.lastError ?? undefined,
      createdAt: a.createdAt.toISOString(),
    }));
  }

  async upsertAccount(dto: {
    email: string;
    refreshToken: string;
    maxProperties?: number;
  }): Promise<GscAccountDto> {
    const sealed = sealSecret(dto.refreshToken);
    const row = await this.prisma.gscAccount.upsert({
      where: { email: dto.email },
      create: {
        email: dto.email,
        refreshToken: sealed,
        maxProperties: dto.maxProperties ?? 950,
      },
      // 重新授权:同时把状态复位,否则之前被停用的账号加不回来。
      update: {
        refreshToken: sealed,
        status: 'ACTIVE',
        lastError: null,
        lastErrorAt: null,
        ...(dto.maxProperties ? { maxProperties: dto.maxProperties } : {}),
      },
    });
    return {
      id: row.id,
      email: row.email,
      status: row.status,
      propertyCount: row.propertyCount,
      maxProperties: row.maxProperties,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async disableAccount(id: string): Promise<{ ok: true }> {
    const found = await this.prisma.gscAccount.findUnique({ where: { id } });
    if (!found) throw new NotFoundException('账号不存在');
    await this.prisma.gscAccount.update({
      where: { id },
      data: { status: 'DISABLED' },
    });
    return { ok: true };
  }
}
