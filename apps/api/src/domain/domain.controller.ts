import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { DomainService } from './domain.service';
import { CreateDomainDto } from './domain.dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 租户层:自定义域名(Cloudflare for SaaS)。域名属站点级,ADMIN+ 可管理。
@Controller('admin/domains')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
@TenantRoles('ADMIN')
export class DomainController {
  constructor(private readonly domain: DomainService) {}

  @Get()
  list(@CurrentTenant() ctx: TenantContext) {
    return this.domain.list(ctx);
  }

  @Post()
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: CreateDomainDto) {
    return this.domain.create(ctx, dto.hostname);
  }

  @Post(':id/refresh')
  @HttpCode(200) // 重查状态是对既有域名的动作,非建资源,返回 200
  refresh(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.domain.refresh(ctx, id);
  }

  @Delete(':id')
  remove(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.domain.remove(ctx, id);
  }
}
