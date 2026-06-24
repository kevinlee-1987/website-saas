import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CatalogService } from './catalog.service';
import {
  ProductListQueryDto,
  SetProductStatusDto,
  SetTranslationsDto,
  UpsertProductDto,
} from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 产品:读 VIEWER+,增改与发布 EDITOR+(内容/产品发布角色)
// ModuleGuard 在 TenantRoleGuard 之后:站点未启用 products 模块时,后台读写一律 403(防 UI 隐藏后仍可直连接口越权)。
@Controller('admin/products')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('products')
export class AdminProductController {
  constructor(private readonly shop: CatalogService) {}

  @Get()
  @TenantRoles('VIEWER')
  list(@CurrentTenant() ctx: TenantContext, @Query() q: ProductListQueryDto) {
    return this.shop.listProducts(ctx, q);
  }

  @Get(':id')
  @TenantRoles('VIEWER')
  get(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.shop.getProduct(ctx, id);
  }

  @Post()
  @TenantRoles('EDITOR')
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: UpsertProductDto) {
    return this.shop.createProduct(ctx, dto);
  }

  @Patch(':id')
  @TenantRoles('EDITOR')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpsertProductDto,
  ) {
    return this.shop.updateProduct(ctx, id, dto);
  }

  @Patch(':id/status')
  @TenantRoles('EDITOR')
  setStatus(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: SetProductStatusDto,
  ) {
    return this.shop.setProductStatus(ctx, id, dto);
  }

  @Patch(':id/translations')
  @TenantRoles('EDITOR')
  setTranslations(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: SetTranslationsDto,
  ) {
    return this.shop.setProductTranslations(ctx, id, dto);
  }

  // 移入回收站(软删除)
  @Delete(':id')
  @TenantRoles('EDITOR')
  softDelete(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.shop.softDeleteProduct(ctx, id);
  }

  // 从回收站恢复
  @Post(':id/restore')
  @TenantRoles('EDITOR')
  restore(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.shop.restoreProduct(ctx, id);
  }

  // 彻底删除(仅回收站项;被询价引用则拒绝)
  @Delete(':id/purge')
  @TenantRoles('EDITOR')
  purge(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.shop.purgeProduct(ctx, id);
  }
}
