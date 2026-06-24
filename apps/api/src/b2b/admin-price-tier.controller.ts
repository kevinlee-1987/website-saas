import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { B2bService } from './b2b.service';
import { SetVariantPriceTiersDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 阶梯价:ADMIN+。
@Controller('admin/price-tiers')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('priceTier')
@TenantRoles('ADMIN')
export class AdminPriceTierController {
  constructor(private readonly b2b: B2bService) {}

  // GET /admin/price-tiers/effective?variantId=&qty=&groupId=  (后台预览解析价)
  @Get('effective')
  effective(
    @CurrentTenant() ctx: TenantContext,
    @Query('variantId') variantId: string,
    @Query('qty') qty: string,
    @Query('groupId') groupId?: string,
  ) {
    if (!variantId) throw new BadRequestException('缺少 variantId');
    const q = Number(qty);
    if (!Number.isInteger(q) || q < 1) {
      throw new BadRequestException('qty 必须是正整数');
    }
    return this.b2b.previewEffective(ctx, variantId, q, groupId || undefined);
  }

  // GET /admin/price-tiers?groupId=&variantId=
  @Get()
  get(
    @CurrentTenant() ctx: TenantContext,
    @Query('groupId') groupId: string,
    @Query('variantId') variantId: string,
  ) {
    if (!groupId || !variantId) {
      throw new BadRequestException('缺少 groupId / variantId');
    }
    return this.b2b.getVariantPriceTiers(ctx, groupId, variantId);
  }

  // PUT /admin/price-tiers  覆盖该 (group,variant) 全部阶梯
  @Put()
  set(@CurrentTenant() ctx: TenantContext, @Body() dto: SetVariantPriceTiersDto) {
    return this.b2b.setVariantPriceTiers(ctx, dto);
  }
}
