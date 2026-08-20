import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { PortfolioService } from './portfolio.service';
import {
  PortfolioListQueryDto,
  SetPortfolioStatusDto,
  UpsertPortfolioItemDto,
} from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';
import { SetTranslationsDto } from '../blog/dto';

// 案例后台。角色口径对齐产品/文章:内容编辑 EDITOR+(不含 PII,不涉及计费)。
// ModuleGuard:站点未启用 portfolio 模块时,这些端点一律 403(后端强制,不只前端隐藏)。
@Controller('admin/portfolio')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('portfolio')
@TenantRoles('EDITOR')
export class AdminPortfolioController {
  constructor(private readonly portfolio: PortfolioService) {}

  @Get()
  list(@CurrentTenant() ctx: TenantContext, @Query() query: PortfolioListQueryDto) {
    return this.portfolio.list(ctx, query);
  }

  @Post()
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: UpsertPortfolioItemDto) {
    return this.portfolio.create(ctx, dto);
  }

  @Get(':id')
  get(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.portfolio.get(ctx, id);
  }

  @Patch(':id')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpsertPortfolioItemDto,
  ) {
    return this.portfolio.update(ctx, id, dto);
  }

  @Patch(':id/status')
  setStatus(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: SetPortfolioStatusDto,
  ) {
    return this.portfolio.setStatus(ctx, id, dto);
  }

  @Patch(':id/translations')
  setTranslations(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: SetTranslationsDto,
  ) {
    return this.portfolio.setTranslations(ctx, id, dto.locale, dto.fields);
  }

  // 软删除进回收站(不物理删,可恢复)。
  @Delete(':id')
  remove(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.portfolio.remove(ctx, id);
  }

  // 恢复是对既有资源的动作,不是建资源 → 200 而非默认的 201。
  @Post(':id/restore')
  @HttpCode(200)
  restore(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.portfolio.restore(ctx, id);
  }
}
