import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsNotEmpty,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

// 与 shop 一致:slug 白名单、金额非负十进制(<=10 整数位 + 最多 2 位小数)。
const SLUG_RE = /^[a-z0-9-]{1,80}$/;
const DECIMAL_RE = /^\d{1,10}(\.\d{1,2})?$/;

// ---------- 客户分组 ----------
export class UpsertCustomerGroupDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @IsString()
  @Matches(SLUG_RE, { message: 'slug 仅允许小写字母、数字、连字符(<=80)' })
  slug!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

// ---------- 买家账号 ----------
export class CreateCustomerDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  @IsString()
  @MinLength(8, { message: 'password 至少 8 位' })
  @MaxLength(200)
  password!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  groupId?: string;
}

export class UpdateCustomerDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name?: string;

  // null = 移出分组;string = 改分组;undefined = 不动。
  @IsOptional()
  @IsString()
  @MaxLength(64)
  groupId?: string | null;

  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'], { message: 'status 非法' })
  status?: 'ACTIVE' | 'DISABLED';

  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'password 至少 8 位' })
  @MaxLength(200)
  password?: string;
}

// ---------- 阶梯价 ----------
export class PriceTierInputDto {
  @IsInt()
  @Min(1, { message: 'minQty 必须 >=1' })
  @Max(1_000_000, { message: 'minQty 超出上限(<=1,000,000)' })
  minQty!: number;

  @IsString()
  @Matches(DECIMAL_RE, { message: 'price 必须是非负十进制(最多 2 位小数)' })
  price!: string;
}

export class SetVariantPriceTiersDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  groupId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  variantId!: string;

  @IsArray()
  @ArrayMaxSize(50, { message: 'tiers 数量超出上限(<=50)' })
  @ValidateNested({ each: true })
  @Type(() => PriceTierInputDto)
  tiers!: PriceTierInputDto[]; // 空数组 = 清除
}

// ---------- 买家登录 ----------
export class CustomerLoginDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  password!: string;
}

// ---------- 门户报价 ----------
export class CreatePortalQuoteItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  productId!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  variantId?: string;

  @IsInt()
  @Min(1, { message: 'qty 必须是正整数' })
  @Max(1_000_000, { message: 'qty 超出上限(<=1,000,000)' })
  qty!: number;
}

export class CreatePortalQuoteDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  incoterm?: string; // 默认 FOB

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10)
  currency?: string; // 默认 USD

  @IsArray()
  @ArrayMinSize(1, { message: 'items 不能为空' })
  @ArrayMaxSize(50, { message: 'items 数量超出上限(<=50)' })
  @ValidateNested({ each: true })
  @Type(() => CreatePortalQuoteItemDto)
  items!: CreatePortalQuoteItemDto[];
}
