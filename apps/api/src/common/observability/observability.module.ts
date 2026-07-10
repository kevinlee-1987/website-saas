import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

// 可观测性:健康检查端点。PrismaService 为全局模块,HealthController 可直接注入。
// (全局异常过滤器、requestId 中间件、Sentry 初始化分别在 main.ts / app.module 装配。)
@Module({
  controllers: [HealthController],
})
export class ObservabilityModule {}
