import { Module } from '@nestjs/common';
import { DomainService } from './domain.service';
import { DomainScheduleService } from './domain.schedule';
import { CloudflareService } from './cloudflare.service';
import { DomainController } from './domain.controller';

// Commander 在 app.module 注册本 DomainModule。
@Module({
  providers: [DomainService, CloudflareService, DomainScheduleService],
  controllers: [DomainController],
  exports: [DomainService, CloudflareService],
})
export class DomainModule {}
