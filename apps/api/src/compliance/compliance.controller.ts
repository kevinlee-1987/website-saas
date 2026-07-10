import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ComplianceService } from './compliance.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 合规:租户数据导出(OWNER 专属 —— 全站个人数据下载,权限收在最高档)。
@Controller('admin/compliance')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
@TenantRoles('OWNER')
export class ComplianceController {
  constructor(private readonly compliance: ComplianceService) {}

  // GET /admin/compliance/export → 触发浏览器下载本租户数据 JSON。
  @Get('export')
  async export(
    @CurrentTenant() ctx: TenantContext,
    @Res() res: Response,
  ): Promise<void> {
    const data = await this.compliance.exportTenantData(ctx);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="tenant-data-export-${ctx.tenantId}.json"`,
    );
    res.status(200).send(JSON.stringify(data, null, 2));
  }
}
