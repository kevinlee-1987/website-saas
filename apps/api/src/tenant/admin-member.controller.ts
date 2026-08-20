import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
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
  resetPassword(@Body() _dto: ResetMemberPasswordDto): never {
    // User 是跨租户共享身份。租户 OWNER 若能直接改 User.password，会同时接管
    // 该成员在其他租户的身份。保留端点返回明确错误，兼容旧客户端；节点 6
    // 将以一次性邀请/找回密码 token 替代管理员代设密码。
    throw new ForbiddenException(
      '租户管理员不能修改成员登录密码，请由成员本人通过安全流程重置',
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
