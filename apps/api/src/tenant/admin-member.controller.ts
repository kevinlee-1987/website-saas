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
  InviteMemberDto,
  ResetMemberPasswordDto,
  UpdateMemberRoleDto,
} from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 租户层:成员管理。按子域名/X-Tenant-Slug 解析租户,OWNER 专属。
@Controller('admin/members')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
@TenantRoles('OWNER')
export class AdminMemberController {
  constructor(private readonly tenant: TenantService) {}

  @Get()
  list(@CurrentTenant() ctx: TenantContext) {
    return this.tenant.listMembers(ctx);
  }

  @Post('invite')
  invite(@CurrentTenant() ctx: TenantContext, @Body() dto: InviteMemberDto) {
    return this.tenant.inviteMember(
      ctx,
      dto.email,
      dto.role,
      dto.initialPassword,
    );
  }

  @Patch('role')
  updateRole(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.tenant.updateMemberRole(ctx, dto.membershipId, dto.role);
  }

  // OWNER 代成员重置密码
  @Patch('password')
  resetPassword(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: ResetMemberPasswordDto,
  ) {
    return this.tenant.resetMemberPassword(
      ctx,
      dto.membershipId,
      dto.newPassword,
    );
  }

  // OWNER 移除成员(删 membership,不删 User;不可移除最后一个 OWNER)
  @Delete(':membershipId')
  remove(
    @CurrentTenant() ctx: TenantContext,
    @Param('membershipId') membershipId: string,
  ) {
    return this.tenant.removeMember(ctx, membershipId);
  }
}
