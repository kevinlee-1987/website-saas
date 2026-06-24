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
import { CreatePlatformAdminDto, ResetPlatformAdminPasswordDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { CurrentPlatform, PlatformRoles } from '../common/decorators';
import type { PlatformJwtPayload } from '../common/contract.types';

// 平台员工账号管理:仅 SUPER_ADMIN。用于给销售/客服/计费开账号。
@Controller('platform/admins')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
export class PlatformAdminController {
  constructor(private readonly tenant: TenantService) {}

  @Post()
  @PlatformRoles('SUPER_ADMIN')
  create(@Body() dto: CreatePlatformAdminDto) {
    return this.tenant.createPlatformAdmin(dto);
  }

  @Get()
  @PlatformRoles('SUPER_ADMIN')
  list() {
    return this.tenant.listPlatformAdmins();
  }

  // 重置员工密码:仅超管
  @Patch(':id/password')
  @PlatformRoles('SUPER_ADMIN')
  resetPassword(
    @Param('id') id: string,
    @Body() dto: ResetPlatformAdminPasswordDto,
  ) {
    return this.tenant.resetPlatformAdminPassword(id, dto.newPassword);
  }

  // 删员工:仅超管;不可删自己 / 最后一个超管
  @Delete(':id')
  @PlatformRoles('SUPER_ADMIN')
  remove(
    @Param('id') id: string,
    @CurrentPlatform() me: PlatformJwtPayload,
  ) {
    return this.tenant.deletePlatformAdmin(id, me.sub);
  }
}
