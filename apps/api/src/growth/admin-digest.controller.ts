import { Controller, Get, UseGuards } from '@nestjs/common';
import { DigestService } from './digest.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 增长周报(仪表盘第一屏)。
// 纯只读汇总,VIEWER+ —— 与搜索数据、体检、AI 搜索同口径。
@Controller('admin/growth')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminDigestController {
  constructor(private readonly digest: DigestService) {}

  @Get('digest')
  @TenantRoles('VIEWER')
  weekly(@CurrentTenant() ctx: TenantContext) {
    return this.digest.weekly(ctx);
  }
}
