import { Module } from '@nestjs/common';
import { GscClient } from './gsc.client';
import { GscService } from './gsc.service';
import {
  GscScheduleService,
  ContentScheduleService,
  MonitorScheduleService,
  AeoScheduleService,
  AutopilotScheduleService,
} from './gsc.schedule';
import { AutopilotService } from './autopilot.service';
import { AdminAutopilotController } from './admin-autopilot.controller';
import { DigestService } from './digest.service';
import { AdminDigestController } from './admin-digest.controller';
import { AeoService } from './aeo.service';
import { AeoClient } from './aeo.client';
import { AdminAeoController } from './admin-aeo.controller';
import { MonitorService } from './monitor.service';
import { AdminMonitorController } from './admin-monitor.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { ContentPlanService } from './content-plan.service';
import { FactSheetService } from './fact-sheet.service';
import { AdminContentController } from './admin-content.controller';
import { AiModule } from '../ai/ai.module';
import { BlogModule } from '../blog/blog.module';
import { AdminInsightsController } from './admin-insights.controller';
import { PlatformGscController } from './platform-gsc.controller';

// 增长模块。第一期:Search Console 接入与关键词报表;第二期:内容闭环(选题→核验草稿→发布);
// 第三期:下滑监测与提醒(流量/关键词掉了主动告诉老板);第四期:AI 引擎收录探测。
// 另有自动托管:按条件把上面四期自动串起来,老板不用去四个页面挨个开开关。
// 任务执行体由 JobWorkerService 调用(JobsModule 是 @Global,反向 import 本模块)。
@Module({
  // 生成要经 AiGateway 计量扣费,发布要走 BlogService 的正规发布路径(保住发布快照语义)。
  // 监测要发提醒邮件(EmailService 只入队,真正投递由 worker 完成)。
  imports: [AiModule, BlogModule, NotificationsModule],
  providers: [
    GscClient,
    GscService,
    GscScheduleService,
    FactSheetService,
    ContentPlanService,
    ContentScheduleService,
    MonitorService,
    MonitorScheduleService,
    AeoClient,
    AeoService,
    AeoScheduleService,
    AutopilotService,
    AutopilotScheduleService,
    DigestService,
  ],
  controllers: [
    AdminInsightsController,
    PlatformGscController,
    AdminContentController,
    AdminMonitorController,
    AdminAeoController,
    AdminAutopilotController,
    AdminDigestController,
  ],
  exports: [GscService, ContentPlanService, MonitorService, AeoService, AutopilotService],
})
export class GrowthModule {}
