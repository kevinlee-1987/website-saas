import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { MonitorService } from './monitor.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';
import type { GrowthAlertStatus, UpdateGrowthMonitorDto } from './growth.types';

// 监测与提醒后台(增长第三期)。
//
// 权限:看提醒是只读统计,VIEWER+(和搜索数据同口径);
// 改配置(收件人、月度目标、开关)会影响"谁会被打扰、按什么标准打扰",收 ADMIN+;
// 标记"知道了"是日常处理动作,EDITOR+ 就够 —— 卡太死会让实际盯数据的人做不了事。
@Controller('admin/monitor')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminMonitorController {
  constructor(private readonly monitor: MonitorService) {}

  @Get()
  @TenantRoles('VIEWER')
  getConfig(@CurrentTenant() ctx: TenantContext) {
    return this.monitor.getMonitor(ctx);
  }

  @Patch()
  @TenantRoles('ADMIN')
  updateConfig(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: UpdateGrowthMonitorDto,
  ) {
    return this.monitor.updateMonitor(ctx, dto);
  }

  @Get('alerts')
  @TenantRoles('VIEWER')
  listAlerts(
    @CurrentTenant() ctx: TenantContext,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.monitor.listAlerts(ctx, {
      status: status as GrowthAlertStatus | undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  // 标记"知道了":不是解决,只是先不处理。指标回升后系统会自动标记已解决。
  @Post('alerts/:id/acknowledge')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  acknowledge(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.monitor.acknowledge(ctx, id);
  }
}
