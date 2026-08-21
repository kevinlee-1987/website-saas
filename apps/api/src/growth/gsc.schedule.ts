import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { GscService } from './gsc.service';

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
