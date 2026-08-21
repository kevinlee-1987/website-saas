import { Module } from '@nestjs/common';
import { GscClient } from './gsc.client';
import { GscService } from './gsc.service';
import { GscScheduleService, ContentScheduleService } from './gsc.schedule';
import { ContentPlanService } from './content-plan.service';
import { FactSheetService } from './fact-sheet.service';
import { AdminContentController } from './admin-content.controller';
import { AiModule } from '../ai/ai.module';
import { BlogModule } from '../blog/blog.module';
import { AdminInsightsController } from './admin-insights.controller';
import { PlatformGscController } from './platform-gsc.controller';

// 增长模块。第一期:Search Console 接入与关键词报表;第二期:内容闭环(选题→核验草稿→发布)。
// 任务执行体由 JobWorkerService 调用(JobsModule 是 @Global,反向 import 本模块)。
@Module({
  // 生成要经 AiGateway 计量扣费,发布要走 BlogService 的正规发布路径(保住发布快照语义)。
  imports: [AiModule, BlogModule],
  providers: [
    GscClient,
    GscService,
    GscScheduleService,
    FactSheetService,
    ContentPlanService,
    ContentScheduleService,
  ],
  controllers: [AdminInsightsController, PlatformGscController, AdminContentController],
  exports: [GscService, ContentPlanService],
})
export class GrowthModule {}
