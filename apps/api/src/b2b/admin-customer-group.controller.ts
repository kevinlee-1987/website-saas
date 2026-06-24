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
import { UpsertCustomerGroupDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 客户分组:ADMIN+。Bearer tenant token + X-Tenant-Slug。
@Controller('admin/customer-groups')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('customerGroup')
@TenantRoles('ADMIN')
export class AdminCustomerGroupController {
  constructor(private readonly b2b: B2bService) {}

  @Get()
  list(@CurrentTenant() ctx: TenantContext) {
    return this.b2b.listGroups(ctx);
  }

  @Post()
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: UpsertCustomerGroupDto) {
    return this.b2b.createGroup(ctx, dto);
  }

  @Patch(':id')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpsertCustomerGroupDto,
  ) {
    return this.b2b.updateGroup(ctx, id, dto);
  }

  @Delete(':id')
  remove(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.b2b.deleteGroup(ctx, id);
  }
}
