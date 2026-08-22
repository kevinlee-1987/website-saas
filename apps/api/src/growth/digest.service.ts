import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { GscService, SYNC_LAG_DAYS } from './gsc.service';
import { MonitorService } from './monitor.service';
import { AeoService } from './aeo.service';
import type { TenantContext } from '../common/contract.types';
import type { GrowthDigestDto, DigestMoverDto } from './growth.types';

// 增长周报:老板登录后台第一屏看到的「这周它替你做了什么」。
//
// 四期功能各有各的页面,但老板不会挨个点进去看 —— 他要的是一句话:
// "这周有没有事,有的话是什么事"。所以这里做两件事:
//
//   1. **把散在四处的数据聚成一次请求**。仪表盘不该为了一屏内容发五个请求;
//   2. **先给结论再给数字**。headline 由后端拼好,前端直接显示 ——
//      让前端去拼这句话,等于把"怎么解读数据"这件事交给了展示层,
//      同一份数据在邮件里和页面上就会说出两种话。
//
// 数据一律复用既有服务(gsc.overview 自带上期对比、monitor.weeklyMovers 复用监测那份
// 窗口 SQL),不在这里重写第三份聚合 —— 口径不一致比少一个功能更糟。

const WINDOW_DAYS = 7;

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function settledEnd(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  // 与前面几期一致:跳过还在回填的那几天。
  d.setUTCDate(d.getUTCDate() - (SYNC_LAG_DAYS - 1));
  return d;
}

@Injectable()
export class DigestService {
  private readonly logger = new Logger(DigestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gsc: GscService,
    private readonly monitor: MonitorService,
    private readonly aeo: AeoService,
  ) {}

  async weekly(ctx: TenantContext): Promise<GrowthDigestDto> {
    const end = settledEnd();
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - WINDOW_DAYS);

    const [content, search, alerts, goal, aeo] = await Promise.all([
      this.contentBlock(ctx.tenantId, start),
      this.searchBlock(ctx, start, end),
      this.alertBlock(ctx.tenantId),
      this.goalBlock(ctx),
      this.aeoBlock(ctx),
    ]);

    return {
      from: ymd(start),
      to: ymd(end),
      headline: this.headline({ content, search, alerts }),
      content,
      search,
      alerts,
      goal,
      aeo,
    };
  }

  // 一句话总结。顺序即优先级:先说要处理的事,再说产出,最后才是"一切正常"。
  // 老板只会读这一句,所以最要紧的必须排在最前面。
  private headline(d: {
    content: GrowthDigestDto['content'];
    search?: GrowthDigestDto['search'];
    alerts: GrowthDigestDto['alerts'];
  }): string {
    const bits: string[] = [];

    if (d.alerts.critical > 0) {
      return `有 ${d.alerts.critical} 件事建议你尽快看一下${
        d.content.published > 0 ? `；这周还替你发了 ${d.content.published} 篇文章` : ''
      }。`;
    }

    if (d.content.published > 0) bits.push(`替你发了 ${d.content.published} 篇文章`);
    if (d.content.pendingReview > 0) bits.push(`有 ${d.content.pendingReview} 篇写好了等你过目`);

    // 涨跌只在数据够用时才说 —— 刚接入没几天就报"下降了"是吓唬人。
    if (d.search && !d.search.warmingUp && d.search.previousClicks > 0) {
      const delta = d.search.clicks - d.search.previousClicks;
      const pct = Math.round((Math.abs(delta) / d.search.previousClicks) * 100);
      if (pct >= 10) {
        bits.push(delta > 0 ? `进站访问涨了 ${pct}%` : `进站访问跌了 ${pct}%`);
      }
    }

    if (d.alerts.open > 0) bits.push(`${d.alerts.open} 条提醒待处理`);

    if (bits.length === 0) {
      // "什么都没有"和"一切正常"是两回事。
      // 新租户还没接搜索数据、也没产出过内容,这时说"网站在正常运转"是句空话 ——
      // 而且下面紧跟着"还没有可以汇总的数据",自相矛盾。
      const neverStarted =
        !d.search &&
        d.content.published === 0 &&
        d.content.pendingReview === 0 &&
        d.content.latest.length === 0 &&
        d.alerts.open === 0;
      return neverStarted
        ? '还没有可以汇总的数据。接上搜索数据、开始产出内容之后，这里会告诉你效果。'
        : '这周没有需要你处理的事，网站在正常运转。';
    }
    return `这周${bits.join('，')}。`;
  }

  private async contentBlock(
    tenantId: string,
    since: Date,
  ): Promise<GrowthDigestDto['content']> {
    const [published, pendingReview, latest] = await Promise.all([
      this.prisma.topicCandidate.count({
        where: { tenantId, status: 'PUBLISHED', publishedAt: { gte: since } },
      }),
      this.prisma.topicCandidate.count({
        where: { tenantId, status: 'NEEDS_REVIEW' },
      }),
      this.prisma.topicCandidate.findMany({
        where: { tenantId, status: 'PUBLISHED', publishedAt: { not: null } },
        orderBy: { publishedAt: 'desc' },
        take: 3,
        select: { title: true, publishedAt: true, postId: true },
      }),
    ]);

    return {
      published,
      pendingReview,
      latest: latest.map((a) => ({
        title: a.title,
        publishedAt: a.publishedAt!.toISOString(),
        postId: a.postId ?? undefined,
      })),
    };
  }

  private async searchBlock(
    ctx: TenantContext,
    from: Date,
    to: Date,
  ): Promise<GrowthDigestDto['search']> {
    const conn = await this.prisma.gscConnection.findUnique({
      where: { tenantId: ctx.tenantId },
      select: { status: true },
    });
    // 未接入时返回空,而不是一堆 0 —— "没有数据"和"数据是零"是两回事,
    // 前者该显示引导,后者才该显示坏消息。
    if (conn?.status !== 'ACTIVE') return undefined;

    const [overview, movers] = await Promise.all([
      this.gsc.overview(ctx, ymd(from), ymd(to)),
      this.monitor.weeklyMovers(ctx.tenantId, 3),
    ]);

    const shape = (m: { query: string; from: number; to: number }): DigestMoverDto => m;
    return {
      clicks: overview.clicks,
      previousClicks: overview.previous?.clicks ?? 0,
      impressions: overview.impressions,
      previousImpressions: overview.previous?.impressions ?? 0,
      gainers: movers.gainers.map(shape),
      losers: movers.losers.map(shape),
      warmingUp: overview.warmingUp,
    };
  }

  private async alertBlock(tenantId: string): Promise<GrowthDigestDto['alerts']> {
    const [open, critical, top] = await Promise.all([
      this.prisma.growthAlert.count({ where: { tenantId, status: 'OPEN' } }),
      this.prisma.growthAlert.count({
        where: { tenantId, status: 'OPEN', severity: 'CRITICAL' },
      }),
      this.prisma.growthAlert.findFirst({
        where: { tenantId, status: 'OPEN' },
        orderBy: [{ severity: 'desc' }, { lastSeenAt: 'desc' }],
        select: { id: true, title: true, severity: true },
      }),
    ]);
    return {
      open,
      critical,
      top: top
        ? { id: top.id, title: top.title, severity: top.severity as 'WARNING' | 'CRITICAL' }
        : undefined,
    };
  }

  private async goalBlock(ctx: TenantContext): Promise<GrowthDigestDto['goal']> {
    const m = await this.monitor.getMonitor(ctx);
    if (!m.progress) return undefined;
    return {
      target: m.progress.target,
      current: m.progress.current,
      projected: m.progress.projected,
      onTrack: m.progress.onTrack,
    };
  }

  private async aeoBlock(ctx: TenantContext): Promise<GrowthDigestDto['aeo']> {
    const cfg = await this.prisma.aeoConfig.findUnique({
      where: { tenantId: ctx.tenantId },
      select: { enabled: true },
    });
    // 没开就不显示 —— 它要花钱,没开是正常状态,不该在周报里显示成一排 0。
    if (!cfg?.enabled) return undefined;

    const ov = await this.aeo.overview(ctx);
    // 逐引擎相加只用于"有多少个问题被引用/提到"这个计数,
    // **不是**跨引擎的比率 —— 各引擎能力不同,比率不可比(见 growth-aeo.contract 顶部)。
    const cited = ov.engines.reduce((n, e) => n + e.cited, 0);
    const mentioned = ov.engines.reduce((n, e) => n + e.mentioned, 0);
    const total = ov.engines.reduce((n, e) => n + e.total, 0);
    return { cited, mentioned, total };
  }
}
