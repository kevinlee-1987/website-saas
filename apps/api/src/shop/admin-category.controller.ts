import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CatalogService } from './catalog.service';
import { UpsertCategoryDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 分类:读 VIEWER+,增改删 EDITOR+(产品子资源,随 products 模块门控)
@Controller('admin/categories')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('products')
export class AdminCategoryController {
  constructor(private readonly shop: CatalogService) {}

  @Get()
  @TenantRoles('VIEWER')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.shop.listCategories(ctx);
  }

  @Post()
  @TenantRoles('EDITOR')
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: UpsertCategoryDto) {
    return this.shop.createCategory(ctx, dto);
  }

  @Patch(':id')
  @TenantRoles('EDITOR')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpsertCategoryDto,
  ) {
    return this.shop.updateCategory(ctx, id, dto);
  }

  @Delete(':id')
  @TenantRoles('EDITOR')
  remove(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.shop.deleteCategory(ctx, id);
  }
}
