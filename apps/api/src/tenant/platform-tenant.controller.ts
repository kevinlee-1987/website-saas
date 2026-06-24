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
import { TenantService } from './tenant.service';
import {
  CreateTenantDto,
  ResetTenantOwnerPasswordDto,
  UpdateTenantDto,
  UpdateTenantStatusDto,
} from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { PlatformRoles } from '../common/decorators';

// 平台层:租户管理。仅平台 token(type==='platform')可访问。
@Controller('platform/tenants')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
export class PlatformTenantController {
  constructor(private readonly tenant: TenantService) {}

  // 开通租户:超管 + 销售(销售手动开通是主流程)
  @Post()
  @PlatformRoles('SUPER_ADMIN', 'SALES')
  create(@Body() dto: CreateTenantDto) {
    return this.tenant.createTenant(dto);
  }

  @Get()
  @PlatformRoles('SUPER_ADMIN', 'BILLING', 'SUPPORT', 'SALES')
  list() {
    return this.tenant.listTenants();
  }

  // 租户详情(套餐/联系资料/OWNER/AI 余额/计数):与 list 同样可查看
  @Get(':id')
  @PlatformRoles('SUPER_ADMIN', 'BILLING', 'SUPPORT', 'SALES')
  detail(@Param('id') id: string) {
    return this.tenant.getTenantDetail(id);
  }

  // 编辑租户(改套餐/联系资料,slug 不可改):超管 + 销售
  @Patch(':id')
  @PlatformRoles('SUPER_ADMIN', 'SALES')
  update(@Param('id') id: string, @Body() dto: UpdateTenantDto) {
    return this.tenant.updateTenant(id, dto);
  }

  // 封禁/恢复/改状态:超管 + 销售(客户生命周期管理)
  @Patch(':id/status')
  @PlatformRoles('SUPER_ADMIN', 'SALES')
  updateStatus(@Param('id') id: string, @Body() dto: UpdateTenantStatusDto) {
    return this.tenant.updateStatus(id, dto.status);
  }

  // 重置某租户 OWNER 密码(交接/找回):仅超管
  @Patch(':id/owner-password')
  @PlatformRoles('SUPER_ADMIN')
  resetOwnerPassword(
    @Param('id') id: string,
    @Body() dto: ResetTenantOwnerPasswordDto,
  ) {
    return this.tenant.resetTenantOwnerPassword(
      id,
      dto.ownerEmail,
      dto.newPassword,
    );
  }

  // 硬删租户(级联):仅超管
  @Delete(':id')
  @PlatformRoles('SUPER_ADMIN')
  remove(@Param('id') id: string) {
    return this.tenant.deleteTenant(id);
  }
}
