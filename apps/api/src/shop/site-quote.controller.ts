import {
  Body,
  Controller,
  ForbiddenException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { QuoteService } from './quote.service';
import { CreateQuoteDto } from './dto';
import { ModuleGuard } from '../common/module-access.guard';
import { RequireModule } from '../common/decorators';
import type { AppRequest } from '../common/request.types';

// 公开询价提交:按子域名 / X-Tenant-Slug 解析租户,无需登录。
// tenant 作用域只取中间件解析出的 resolvedTenant,绝不信任 body 里的 tenantId。
// ModuleGuard:未启用 quote 模块时提交端点 404。
@Controller('site')
@UseGuards(ModuleGuard)
@RequireModule('quote')
export class SiteQuoteController {
  constructor(private readonly shop: QuoteService) {}

  @Post('quotes')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  createQuote(@Req() req: AppRequest, @Body() dto: CreateQuoteDto) {
    const resolved = req.resolvedTenant;
    if (!resolved) {
      throw new ForbiddenException('未解析到租户(缺少子域名或 X-Tenant-Slug)');
    }
    if (resolved.status === 'SUSPENDED' || resolved.status === 'CANCELLED') {
      throw new ForbiddenException('租户已停用');
    }
    return this.shop.createQuote(resolved, dto);
  }
}
