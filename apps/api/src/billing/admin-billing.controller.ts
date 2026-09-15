import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';
import { BillingService } from './billing.service';

@Controller('admin/billing')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
@TenantRoles('VIEWER')
export class AdminBillingController {
  constructor(private readonly billing: BillingService) {}

  @Get('plans')
  plans() {
    return this.billing.catalog();
  }

  @Get('subscription')
  @TenantRoles('OWNER')
  subscription(@CurrentTenant() context: TenantContext) {
    return this.billing.get(context.tenantId);
  }
}
