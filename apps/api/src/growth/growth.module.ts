import { Module } from '@nestjs/common';
import { GscClient } from './gsc.client';
import { GscService } from './gsc.service';
import { GscScheduleService } from './gsc.schedule';
import { AdminInsightsController } from './admin-insights.controller';
import { PlatformGscController } from './platform-gsc.controller';

// 增长模块第一期:Search Console 接入与关键词报表。
// 任务执行体由 JobWorkerService 调用(JobsModule 是 @Global,反向 import 本模块)。
@Module({
  providers: [GscClient, GscService, GscScheduleService],
  controllers: [AdminInsightsController, PlatformGscController],
  exports: [GscService],
})
export class GrowthModule {}
