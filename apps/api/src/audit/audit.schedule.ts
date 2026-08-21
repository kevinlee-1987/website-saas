import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuditService } from './audit.service';

// 审计日志到期清理。
// 每周一次即可:保留期是以月计的,天级清理只是徒增写放大。
@Injectable()
export class AuditScheduleService {
  private readonly logger = new Logger(AuditScheduleService.name);

  constructor(private readonly audit: AuditService) {}

  @Cron(CronExpression.EVERY_WEEK)
  async purge(): Promise<void> {
    if (process.env.JOB_WORKER_DISABLED === '1') return;
    try {
      const n = await this.audit.purgeExpired();
      if (n > 0) this.logger.log(`审计日志清理:删除 ${n} 条(已过保留期)`);
    } catch (e) {
      // 清理失败不影响任何业务路径,下周再来。
      this.logger.warn(`审计日志清理失败: ${String(e)}`);
    }
  }
}
