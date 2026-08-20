import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { BadRequestException } from '@nestjs/common';
import type { Response } from 'express';
import { ComplianceService } from './compliance.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 删除权入参。confirm 必须原样回传目标邮箱 —— 这是不可逆操作,
// 多打一次邮箱可以挡住"点错行/复制错 id"这类误删。
export class EraseByEmailDto {
  @IsEmail({}, { message: 'email 不是合法邮箱' })
  @MaxLength(254)
  email!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  confirmEmail!: string;
}

// 合规:租户数据导出 + 按邮箱行使删除权。
// 全部 OWNER 专属 —— 导出是全站个人数据下载,擦除不可逆,权限都收在最高档。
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

  // GET /admin/compliance/erasure-preview?email= → 先看会动到哪些数据(不改任何东西)。
  // 擦除不可逆,必须给操作者一个"看清楚再按"的机会。
  @Get('erasure-preview')
  preview(@CurrentTenant() ctx: TenantContext, @Query('email') email: string) {
    return this.compliance.previewErasure(ctx, email ?? '');
  }

  // POST /admin/compliance/erase → 执行擦除,返回各类数据的处理条数(可留档备查)。
  // 200 而非 201:这是对既有数据的动作,不是创建资源。
  @Post('erase')
  @HttpCode(200)
  erase(@CurrentTenant() ctx: TenantContext, @Body() dto: EraseByEmailDto) {
    if (dto.email.trim().toLowerCase() !== dto.confirmEmail.trim().toLowerCase()) {
      throw new BadRequestException('confirmEmail 与 email 不一致,已中止');
    }
    return this.compliance.eraseByEmail(ctx, dto.email);
  }
}
