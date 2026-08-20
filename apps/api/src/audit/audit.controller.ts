import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuditService } from './audit.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { ResellerRoleGuard } from '../common/reseller-role.guard';
import { CurrentReseller, CurrentTenant, PlatformRoles, ResellerRoles, TenantRoles } from '../common/decorators';
import type { ResellerContext, TenantContext } from '../common/contract.types';

@Controller('admin/audit-events')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
@TenantRoles('OWNER', 'ADMIN')
export class AdminAuditController {
  constructor(private readonly audit: AuditService) {}
  @Get()
  list(@CurrentTenant() tenant: TenantContext) { return this.audit.listTenant(tenant.tenantId); }
}

@Controller('reseller/audit-events')
@UseGuards(JwtAuthGuard, ResellerRoleGuard)
@ResellerRoles('OWNER', 'ADMIN')
export class ResellerAuditController {
  constructor(private readonly audit: AuditService) {}
  @Get()
  list(@CurrentReseller() reseller: ResellerContext) {
    return this.audit.listReseller(reseller.resellerId);
  }
}

@Controller('platform/audit-events')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
@PlatformRoles('SUPER_ADMIN', 'SUPPORT')
export class PlatformAuditController {
  constructor(private readonly audit: AuditService) {}
  @Get()
  list() { return this.audit.listPlatform(); }
}
