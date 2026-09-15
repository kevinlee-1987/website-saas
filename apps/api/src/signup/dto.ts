import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type {
  ActivateSignupApplicationInput,
  CreateSignupApplicationInput,
  TenantPlan,
  UpdateSignupApplicationInput,
} from '../common/contract.types';
import { TENANT_PLANS } from '../common/contract.types';

// 与 contracts/signup.contract.ts 逐字段对齐(只消费,不改 contracts/)。

// 公开提交。website 是蜜罐:必须留在 DTO 里(全局 whitelist 会剥掉未声明字段),
// 但正常表单不渲染,机器人填了就静默丢弃。
export class CreateSignupApplicationDto implements CreateSignupApplicationInput {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  companyName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(40)
  industry!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  businessDesc?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  contactName!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  wechat?: string;

  @IsOptional()
  @IsIn(TENANT_PLANS)
  planIntent?: TenantPlan;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9-]{1,63}$/)
  ref?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  website?: string;
}

// 平台流转:只允许 CONTACTED / REJECTED;ACTIVATED 只能走 activate 路径。
export class UpdateSignupApplicationDto implements UpdateSignupApplicationInput {
  @IsOptional()
  @IsIn(['CONTACTED', 'REJECTED'])
  status?: 'CONTACTED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

// 开通:校验口径同 CreateTenantDto(slug 正则 / 口令 >=10 / plan 白名单)。
export class ActivateSignupApplicationDto implements ActivateSignupApplicationInput {
  @IsString()
  @Matches(/^[a-z0-9-]{1,63}$/, {
    message: 'slug 仅允许小写字母、数字、连字符',
  })
  slug!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(10)
  ownerPassword!: string;

  @IsOptional()
  @IsIn(TENANT_PLANS)
  plan?: TenantPlan;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  contactName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  contactPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
