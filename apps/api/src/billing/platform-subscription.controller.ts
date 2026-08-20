import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { CurrentPlatform, PlatformRoles } from '../common/decorators';
import type { PlatformJwtPayload } from '../common/contract.types';
import { BillingService } from './billing.service';
import { UpdateSubscriptionDto } from './dto';

@Controller('platform/subscriptions')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
export class PlatformSubscriptionController {
  constructor(private readonly billing: BillingService) {}

  @Get()
  @PlatformRoles('SUPER_ADMIN', 'BILLING', 'SUPPORT', 'SALES')
  list() {
    return this.billing.list();
  }

  @Get(':tenantId')
  @PlatformRoles('SUPER_ADMIN', 'BILLING', 'SUPPORT', 'SALES')
  get(@Param('tenantId') tenantId: string) {
    return this.billing.get(tenantId);
  }

  @Patch(':tenantId')
  @PlatformRoles('SUPER_ADMIN', 'BILLING', 'SALES')
  update(
    @Param('tenantId') tenantId: string,
    @Body() dto: UpdateSubscriptionDto,
    @CurrentPlatform() platform: PlatformJwtPayload,
  ) {
    return this.billing.update(tenantId, dto, platform.sub);
  }
}
