import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { QuoteService } from './quote.service';
import { QuotePricingDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 询价管理:列表 EDITOR+;出报价 / 转订单 ADMIN+(随 quote 模块门控)
@Controller('admin/quotes')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('quote')
export class AdminQuoteController {
  constructor(private readonly shop: QuoteService) {}

  @Get()
  @TenantRoles('EDITOR')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.shop.listQuotes(ctx);
  }

  @Post(':id/price')
  @HttpCode(200) // 出报价是对既有询价单的动作(PENDING→QUOTED),非建资源,返回 200
  @TenantRoles('ADMIN')
  price(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: QuotePricingDto,
  ) {
    return this.shop.priceQuote(ctx, id, dto);
  }

  @Post(':id/to-order')
  @TenantRoles('ADMIN')
  toOrder(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.shop.quoteToOrder(ctx, id);
  }
}
