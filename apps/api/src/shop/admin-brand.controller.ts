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
import { BrandService } from './brand.service';
import { UpsertBrandDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 品牌:读 VIEWER+,增改删 EDITOR+(产品子资源,随 products 模块门控)
@Controller('admin/brands')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('products')
export class AdminBrandController {
  constructor(private readonly brands: BrandService) {}

  @Get()
  @TenantRoles('VIEWER')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.brands.list(ctx);
  }

  @Post()
  @TenantRoles('EDITOR')
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: UpsertBrandDto) {
    return this.brands.create(ctx, dto);
  }

  @Patch(':id')
  @TenantRoles('EDITOR')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpsertBrandDto,
  ) {
    return this.brands.update(ctx, id, dto);
  }

  @Delete(':id')
  @TenantRoles('EDITOR')
  remove(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.brands.remove(ctx, id);
  }
}
