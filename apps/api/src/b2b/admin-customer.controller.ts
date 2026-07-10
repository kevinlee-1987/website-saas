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
import { B2bService } from './b2b.service';
import { CreateCustomerDto, UpdateCustomerDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 买家账号:ADMIN+。列表/返回绝不含 password 哈希(service 层显式 select)。
@Controller('admin/customers')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('customerGroup')
@TenantRoles('ADMIN')
export class AdminCustomerController {
  constructor(private readonly b2b: B2bService) {}

  @Get()
  list(@CurrentTenant() ctx: TenantContext) {
    return this.b2b.listCustomers(ctx);
  }

  @Post()
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: CreateCustomerDto) {
    return this.b2b.createCustomer(ctx, dto);
  }

  @Patch(':id')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.b2b.updateCustomer(ctx, id, dto);
  }

  // 抹除买家账号 + 其历史询价 PII(GDPR/PIPL 删除权,不可逆)。租户作用域。
  @Delete(':id')
  erase(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.b2b.eraseCustomer(ctx, id);
  }
}
