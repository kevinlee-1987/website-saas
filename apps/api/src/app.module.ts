import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { TenantModule } from './tenant/tenant.module';
import { ThemeModule } from './theme/theme.module';
import { MediaModule } from './media/media.module';
import { ShopModule } from './shop/shop.module';
import { B2bModule } from './b2b/b2b.module';
import { BlogModule } from './blog/blog.module';
import { DomainModule } from './domain/domain.module';
import { AiModule } from './ai/ai.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PageModule } from './page/page.module';
import { CustomTemplateModule } from './custom-template/custom-template.module';
import { CacheModule } from './common/cache/cache.module';
import { WriteInvalidateInterceptor } from './common/cache/write-invalidate.interceptor';
import { CrmModule } from './crm/crm.module';
import { PortfolioModule } from './portfolio/portfolio.module';
import { GrowthModule } from './growth/growth.module';
import { FormModule } from './form/form.module';
import { ComplianceModule } from './compliance/compliance.module';
import { ResellerModule } from './reseller/reseller.module';
import { SignupModule } from './signup/signup.module';
import { BillingModule } from './billing/billing.module';
import { TenantResolveMiddleware } from './tenant/tenant-resolve.middleware';
import { PayloadGuardMiddleware } from './common/payload-guard.middleware';
import { ObservabilityModule } from './common/observability/observability.module';
import { RequestContextMiddleware } from './common/observability/request-context.middleware';
import { AuditModule } from './audit/audit.module';
import { JobsModule } from './jobs/jobs.module';
import { ContentRevisionModule } from './content-revision/content-revision.module';

@Module({
  imports: [
    // 全局限流(P0-2):默认每 IP 60s 内 120 次;登录类接口在控制器上收紧。
    // 测试可设 THROTTLE_DISABLED=1 跳过(e2e 突发请求不被误伤)。
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 120 }],
      skipIf: () => process.env.THROTTLE_DISABLED === '1',
    }),
    ScheduleModule.forRoot(),
    ObservabilityModule,
    AuditModule,
    JobsModule,
    ContentRevisionModule,
    NotificationsModule,
    PrismaModule,
    CacheModule,
    BillingModule,
    AuthModule,
    TenantModule,
    ThemeModule,
    MediaModule,
    ShopModule,
    B2bModule,
    BlogModule,
    DomainModule,
    AiModule,
    PageModule,
    CustomTemplateModule,
    FormModule,
    CrmModule,
    PortfolioModule,
    GrowthModule,
    ComplianceModule,
    ResellerModule,
    SignupModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // 写后失效:任何成功的租户写请求都让该租户公开读缓存失效(节点 7.3)。
    { provide: APP_INTERCEPTOR, useClass: WriteInvalidateInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // 全局:先赋 requestId + 访问日志,再做负载防护(拒原型污染键),最后解析租户。
    consumer
      .apply(RequestContextMiddleware, PayloadGuardMiddleware, TenantResolveMiddleware)
      .forRoutes('*');
  }
}
