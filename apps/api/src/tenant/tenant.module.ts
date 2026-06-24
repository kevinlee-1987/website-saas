import { Module } from '@nestjs/common';
import { TenantService } from './tenant.service';
import { PlatformTenantController } from './platform-tenant.controller';
import { PlatformAdminController } from './platform-admin.controller';
import { AdminMemberController } from './admin-member.controller';

@Module({
  providers: [TenantService],
  controllers: [
    PlatformTenantController,
    PlatformAdminController,
    AdminMemberController,
  ],
  exports: [TenantService],
})
export class TenantModule {}
