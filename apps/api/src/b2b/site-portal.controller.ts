import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { B2bService } from './b2b.service';
import { CreatePortalQuoteDto } from './dto';
import { CustomerAuthGuard } from '../common/customer-auth.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentCustomer, RequireModule } from '../common/decorators';
import type { CustomerJwtPayload } from './b2b.contract.types';

// 买家门户:全程 CustomerAuthGuard,严格按 token 的 tenantId + customerId 隔离。
// ModuleGuard:未启用 customerGroup 模块时整个门户 404。
@Controller('site/customer')
@UseGuards(CustomerAuthGuard, ModuleGuard)
@RequireModule('customerGroup')
export class SitePortalController {
  constructor(private readonly b2b: B2bService) {}

  // 产品目录:除门户(customerGroup)外还需 products 模块。
  @Get('products')
  @RequireModule('products')
  products(@CurrentCustomer() customer: CustomerJwtPayload) {
    return this.b2b.portalProducts(customer);
  }

  // 询价相关:叠加 quote 模块门控,与后台 admin/quotes、admin/orders 一致,
  // 避免"关了 quote 模块,买家仍能下/看询价,生成后台无法管理的孤儿单"。
  @Get('quotes')
  @RequireModule('quote')
  listQuotes(@CurrentCustomer() customer: CustomerJwtPayload) {
    return this.b2b.portalListQuotes(customer);
  }

  @Get('quotes/:id')
  @RequireModule('quote')
  getQuote(
    @CurrentCustomer() customer: CustomerJwtPayload,
    @Param('id') id: string,
  ) {
    return this.b2b.portalGetQuote(customer, id);
  }

  @Post('quotes')
  @RequireModule('quote')
  createQuote(
    @CurrentCustomer() customer: CustomerJwtPayload,
    @Body() dto: CreatePortalQuoteDto,
  ) {
    return this.b2b.portalCreateQuote(customer, dto);
  }

  @Post('quotes/:id/reorder')
  @RequireModule('quote')
  reorder(
    @CurrentCustomer() customer: CustomerJwtPayload,
    @Param('id') id: string,
  ) {
    return this.b2b.portalReorder(customer, id);
  }
}
