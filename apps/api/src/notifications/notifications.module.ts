import { Global, Module } from '@nestjs/common';
import { EmailService } from './email.service';
import { ScheduledPublishService } from './scheduled-publish.service';

// @Global:EmailService 全局可注入(shop/tenant 等模块无需各自 imports)。
// 依赖:PrismaModule(@Global) 提供 PrismaService。
// 注意:@Cron 生效需要 ScheduleModule.forRoot(),由 Commander 在 app.module 注册;
// 本模块只提供 service。把 NotificationsModule 加入 app.module 的 imports 即可接线。
@Global()
@Module({
  providers: [EmailService, ScheduledPublishService],
  exports: [EmailService, ScheduledPublishService],
})
export class NotificationsModule {}
