import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';
import type {
  PlatformRole,
  TenantRole,
  TenantStatus,
  TenantPlan,
} from '../common/contract.types';
import { TENANT_PLANS } from '../common/contract.types';

const TENANT_ROLES: TenantRole[] = ['OWNER', 'ADMIN', 'EDITOR', 'VIEWER'];
const TENANT_STATUSES: TenantStatus[] = [
  'TRIAL',
  'ACTIVE',
  'SUSPENDED',
  'CANCELLED',
];
// 平台员工角色(超管创建员工时可指定);销售=SALES。
const PLATFORM_ROLES: PlatformRole[] = [
  'SUPER_ADMIN',
  'BILLING',
  'SUPPORT',
  'SALES',
];

export class CreateTenantDto {
  @IsString()
  @Matches(/^[a-z0-9-]{1,63}$/, {
    message: 'slug 仅允许小写字母、数字、连字符',
  })
  slug!: string;

  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsEmail()
  ownerEmail!: string;

  // P0-2:口令策略收紧到 >=10(登录态校验不限长,仅建账户时强制)。
  @IsString()
  @MinLength(10)
  ownerPassword!: string;

  @IsOptional()
  @IsString()
  plan?: TenantPlan;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;
}

// 编辑租户(平台 SUPER_ADMIN / SALES):改套餐与联系资料(slug 不可改)
export class UpdateTenantDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsIn(TENANT_PLANS)
  plan?: TenantPlan;

  @IsOptional()
  @IsString()
  contactName?: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;
}

export class UpdateTenantStatusDto {
  @IsIn(TENANT_STATUSES)
  status!: TenantStatus;
}

export class InviteMemberDto {
  @IsEmail()
  email!: string;

  @IsIn(TENANT_ROLES)
  role!: TenantRole;

  // 新用户必填(>=10);堵"邀请后登录不了"。已存在用户忽略此字段。
  @IsOptional()
  @IsString()
  @MinLength(10)
  initialPassword?: string;
}

// OWNER 代成员重置密码
export class ResetMemberPasswordDto {
  @IsString()
  @IsNotEmpty()
  membershipId!: string;

  @IsString()
  @MinLength(10)
  newPassword!: string;
}

// 平台超管重置某租户 OWNER 密码
export class ResetTenantOwnerPasswordDto {
  @IsEmail()
  ownerEmail!: string;

  @IsString()
  @MinLength(10)
  newPassword!: string;
}

// 平台超管重置员工密码
export class ResetPlatformAdminPasswordDto {
  @IsString()
  @MinLength(10)
  newPassword!: string;
}

export class UpdateMemberRoleDto {
  @IsString()
  @IsNotEmpty()
  membershipId!: string;

  @IsIn(TENANT_ROLES)
  role!: TenantRole;
}

// 平台员工(超管新增销售/客服/计费账号)
export class CreatePlatformAdminDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(10)
  password!: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsIn(PLATFORM_ROLES)
  role!: PlatformRole;
}
