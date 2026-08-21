import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { GscService } from './gsc.service';
import { ContentPlanService } from './content-plan.service';
import { PrismaService } from '../prisma/prisma.service';
import { MonitorService } from './monitor.service';
import { JobQueueService } from '../jobs/job-queue.service';
import { AeoService } from './aeo.service';
import { AutopilotService } from './autopilot.service';

// 周期调度。只负责**入队**,不在 tick 里直接拉数据 ——
// 几百个站串行拉会把单次 tick 拖死,而且失败无法单独重试。
@Injectable()
export class GscScheduleService {
  private readonly logger = new Logger(GscScheduleService.name);

  constructor(private readonly gsc: GscService) {}

  // 每天凌晨给所有 ACTIVE 连接入队一个同步任务(拉 SYNC_LAG_DAYS 天前那一天)。
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async dailySync(): Promise<void> {
    if (process.env.JOB_WORKER_DISABLED === '1') return;
    try {
      const n = await this.gsc.enqueueDailySync();
      if (n > 0) this.logger.log(`GSC 每日同步:已入队 ${n} 个站点`);
    } catch (e) {
      this.logger.warn(`GSC 每日同步入队失败: ${String(e)}`);
    }
  }

  // 每周清理超出保留期的明细。放在周日凌晨,避开日常同步。
  @Cron(CronExpression.EVERY_WEEK)
  async retention(): Promise<void> {
    if (process.env.JOB_WORKER_DISABLED === '1') return;
    try {
      await this.gsc.runRetention();
    } catch (e) {
      this.logger.warn(`GSC 明细清理失败: ${String(e)}`);
    }
  }
}

// 内容自动化的周期调度(增长第二期)。与 GSC 同放一处:都是"平台替租户定期做事"。
@Injectable()
export class ContentScheduleService {
  private readonly logger = new Logger(ContentScheduleService.name);

  constructor(private readonly plan: ContentPlanService, private readonly prisma: PrismaService) {}

  // 每周一早上给所有开了自动化的租户规划一批选题。
  // 同样只负责触发,真正的拟题/生成都在队列里 —— 几百个租户串行跑会把 tick 拖死。
  @Cron(CronExpression.EVERY_WEEK)
  async weeklyPlan(): Promise<void> {
    if (process.env.JOB_WORKER_DISABLED === '1') return;
    const tenants = await this.prisma.contentAutomation.findMany({
      where: { enabled: true },
      select: { tenantId: true },
    });
    for (const t of tenants) {
      try {
        const ctx = await this.plan.contextFor(t.tenantId);
        await this.plan.planTopics(ctx);
      } catch (e) {
        // 单个租户失败不能影响其他租户 —— 这是跨租户任务的基本要求。
        this.logger.warn(`租户 ${t.tenantId} 周度选题失败: ${String(e)}`);
      }
    }
  }
}

// 下滑监测调度(增长第三期)。
@Injectable()
export class MonitorScheduleService {
  private readonly logger = new Logger(MonitorScheduleService.name);

  constructor(
    private readonly monitor: MonitorService,
    private readonly jobs: JobQueueService,
  ) {}

  // 每天检测一次。数据是按天沉淀的,天级足够;
  // 而真出问题时(页面挂了、被降权)老板需要尽快知道,周级太迟。
  // 频繁误报的风险不在这里防 —— 在 alert-rules 的阈值和这里的去重/冷却里防。
  @Cron(CronExpression.EVERY_DAY_AT_6AM)
  async dailyCheck(): Promise<void> {
    if (process.env.JOB_WORKER_DISABLED === '1') return;
    try {
      const n = await this.monitor.enqueueDailyCheck(this.jobs);
      if (n > 0) this.logger.log(`下滑监测:已入队 ${n} 个站点`);
    } catch (e) {
      this.logger.warn(`下滑监测入队失败: ${String(e)}`);
    }
  }
}

// AI 引擎收录探测调度(增长第四期)。
@Injectable()
export class AeoScheduleService {
  private readonly logger = new Logger(AeoScheduleService.name);

  constructor(private readonly aeo: AeoService, private readonly prisma: PrismaService) {}

  // 每周一轮。刻意不做成每天:每个问题 × 每个引擎都是一次真实付费调用,
  // 而 AI 引擎的答案本来也不是天天变 —— 天级探测是纯烧钱。
  @Cron(CronExpression.EVERY_WEEK)
  async weeklyRun(): Promise<void> {
    if (process.env.JOB_WORKER_DISABLED === '1') return;
    const rows = await this.prisma.aeoConfig.findMany({
      where: { enabled: true },
      select: { tenantId: true },
    });
    for (const r of rows) {
      try {
        const n = await this.aeo.enqueueRun(r.tenantId);
        if (n > 0) this.logger.log(`AEO 探测:租户 ${r.tenantId} 已入队 ${n} 次`);
      } catch (e) {
        // 单个租户失败不能影响其他租户。
        this.logger.warn(`租户 ${r.tenantId} AEO 探测入队失败: ${String(e)}`);
      }
    }
  }
}

// 自动托管推进调度。
@Injectable()
export class AutopilotScheduleService {
  private readonly logger = new Logger(AutopilotScheduleService.name);

  constructor(
    private readonly autopilot: AutopilotService,
    private readonly jobs: JobQueueService,
  ) {}

  // 每天推一次。前置条件(域名生效、页面发布、资料补齐)什么时候满足不可预知,
  // 所以要定期回来看 —— 不能指望老板补完资料后主动来点一下。
  @Cron(CronExpression.EVERY_DAY_AT_7AM)
  async dailyReconcile(): Promise<void> {
    if (process.env.JOB_WORKER_DISABLED === '1') return;
    try {
      const n = await this.autopilot.enqueueDailyReconcile(this.jobs);
      if (n > 0) this.logger.log(`自动托管:已入队 ${n} 个租户`);
    } catch (e) {
      this.logger.warn(`自动托管入队失败: ${String(e)}`);
    }
  }
}
