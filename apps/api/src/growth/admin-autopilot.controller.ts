import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { AutopilotService } from './autopilot.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';
import type { UpdateAutopilotDto } from './growth.types';

// 自动托管状态(增长改版收口)。
//
// 权限:看进度是只读,VIEWER+;
// 关掉托管会让平台停止替客户做任何事,影响面等同于"退订这项服务",收 ADMIN+。
@Controller('admin/autopilot')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminAutopilotController {
  constructor(private readonly autopilot: AutopilotService) {}

  @Get()
  @TenantRoles('VIEWER')
  status(@CurrentTenant() ctx: TenantContext) {
    return this.autopilot.status(ctx);
  }

  @Patch()
  @TenantRoles('ADMIN')
  update(@CurrentTenant() ctx: TenantContext, @Body() dto: UpdateAutopilotDto) {
    return this.autopilot.update(ctx, dto);
  }
}
