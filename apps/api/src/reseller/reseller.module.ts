import { Module } from '@nestjs/common';
import { TenantModule } from '../tenant/tenant.module';
import { ResellerRoleGuard } from '../common/reseller-role.guard';
import { PlatformResellerController } from './platform-reseller.controller';
import { ResellerWorkspaceController } from './reseller-workspace.controller';
import { ResellerService } from './reseller.service';

@Module({
  imports: [TenantModule],
  providers: [ResellerService, ResellerRoleGuard],
  controllers: [PlatformResellerController, ResellerWorkspaceController],
})
export class ResellerModule {}
