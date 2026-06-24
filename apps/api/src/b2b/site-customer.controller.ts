import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { B2bService } from './b2b.service';
import { CustomerLoginDto } from './dto';
import { CustomerAuthGuard } from '../common/customer-auth.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentCustomer, RequireModule } from '../common/decorators';
import type { AppRequest } from '../common/request.types';
import type { CustomerJwtPayload } from './b2b.contract.types';

// 买家认证(第三身份)。租户由 X-Tenant-Slug / 子域名解析。
// ModuleGuard:未启用 customerGroup 模块时买家登录/账号端点 404。
@Controller('site/customer')
@UseGuards(ModuleGuard)
@RequireModule('customerGroup')
export class SiteCustomerController {
  constructor(private readonly b2b: B2bService) {}

  // 公开登录:收紧到每 IP 60s 内 5 次,防撞库(与平台 /auth/login 同口径)。
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  login(@Req() req: AppRequest, @Body() dto: CustomerLoginDto) {
    const resolved = req.resolvedTenant;
    if (!resolved) {
      throw new ForbiddenException('未解析到租户(缺少子域名或 X-Tenant-Slug)');
    }
    if (resolved.status === 'SUSPENDED' || resolved.status === 'CANCELLED') {
      throw new ForbiddenException('租户已停用');
    }
    return this.b2b.customerLogin(resolved, dto.email, dto.password);
  }

  @UseGuards(CustomerAuthGuard)
  @Get('me')
  me(@CurrentCustomer() customer: CustomerJwtPayload) {
    return this.b2b.customerMe(customer);
  }
}
