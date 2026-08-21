import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditService } from './audit.service';
import { AuditInterceptor } from './audit.interceptor';
import { AuditScheduleService } from './audit.schedule';
import { AdminAuditController, PlatformAuditController, ResellerAuditController } from './audit.controller';

@Module({
  providers: [
    AuditService,
    AuditScheduleService,
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
  controllers: [AdminAuditController, ResellerAuditController, PlatformAuditController],
  exports: [AuditService],
})
export class AuditModule {}
