import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { DomainService } from './domain.service';

// 域名接入状态轮询。
//
// 为什么必须自动轮询:接入流程是"客户去 DNS 服务商加记录 → 我们这边状态才会变"。
// 加记录这件事往往不是老板自己做的(他多半找不到注册商密码),而是转发给代理商/IT,
// 可能几小时后才加上。指望他记得回后台点"刷新",等于把整个流程卡在他的记忆力上。
//
// 只轮询未完成的域名,且只在有 CF id 时轮询 —— 已 ACTIVE 的不再打 CF,省配额。
@Injectable()
export class DomainScheduleService {
  private readonly logger = new Logger(DomainScheduleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly domains: DomainService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async pollPending(): Promise<void> {
    if (process.env.JOB_WORKER_DISABLED === '1') return;
    try {
      const rows = await this.prisma.domain.findMany({
        // ERROR 也不轮询:签发失败要人工介入(改记录/换域名),自动重查只是白打 CF。
        where: { status: { in: ['PENDING', 'READY'] }, cfHostnameId: { not: null } },
        select: { id: true, tenantId: true },
        take: 200,
      });
      let advanced = 0;
      for (const row of rows) {
        try {
          const before = row;
          const dto = await this.domains.pollOne(row.id);
          if (dto) advanced += 1;
          void before;
        } catch (e) {
          // 单个域名查失败不能影响其他租户。
          this.logger.warn(`域名状态轮询失败 id=${row.id}: ${String(e)}`);
        }
      }
      if (advanced > 0) this.logger.log(`域名状态轮询:检查了 ${advanced} 个`);
    } catch (e) {
      this.logger.warn(`域名状态轮询入口失败: ${String(e)}`);
    }
  }
}
