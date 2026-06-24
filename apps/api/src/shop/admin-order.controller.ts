import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { OrderService } from './order.service';
import { UpdateOrderDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 订单:读 VIEWER+,改状态 ADMIN+(询价转单同一业务流,随 quote 模块门控)
@Controller('admin/orders')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('quote')
export class AdminOrderController {
  constructor(private readonly shop: OrderService) {}

  @Get()
  @TenantRoles('VIEWER')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.shop.listOrders(ctx);
  }

  @Get(':id')
  @TenantRoles('VIEWER')
  get(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.shop.getOrder(ctx, id);
  }

  @Patch(':id')
  @TenantRoles('ADMIN')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateOrderDto,
  ) {
    return this.shop.updateOrder(ctx, id, dto);
  }
}
