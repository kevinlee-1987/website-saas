import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { LEAD_STAGES, type LeadStage } from './crm.types';

export const MAX_NOTE_LEN = 2000;
export const MAX_NAME_LEN = 200;
export const MAX_REASON_LEN = 500;

// 金额上限对齐 Decimal(12,2)。
export const MAX_LEAD_VALUE = 9_999_999_999;

export class CreateLeadDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_NAME_LEN)
  buyerName!: string;

  @IsEmail({}, { message: 'buyerEmail 不是合法邮箱' })
  @MaxLength(MAX_NAME_LEN)
  buyerEmail!: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_NAME_LEN)
  buyerCompany?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_NAME_LEN)
  buyerPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  ownerUserId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(MAX_LEAD_VALUE)
  value?: number;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_NOTE_LEN)
  note?: string;
}

// 局部更新:未传的字段不动。ownerUserId 传 null = 取消分配。
export class UpdateLeadDto {
  @IsOptional()
  @IsIn(LEAD_STAGES, { message: 'stage 不在允许取值内' })
  stage?: LeadStage;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  ownerUserId?: string | null;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(MAX_LEAD_VALUE)
  value?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(8)
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_NAME_LEN)
  buyerCompany?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_NAME_LEN)
  buyerPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_REASON_LEN)
  lostReason?: string;

  @IsOptional()
  @IsString()
  @MaxLength(MAX_NOTE_LEN)
  note?: string;
}

export class AddLeadNoteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_NOTE_LEN)
  body!: string;
}
