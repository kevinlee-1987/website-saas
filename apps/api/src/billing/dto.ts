import { IsIn, IsOptional, IsString, MinLength, MaxLength, IsInt, Min, Max, IsISO8601, ValidateNested, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import type { SubscriptionStatus, TenantPlan } from '../common/contract.types';

const PLANS: TenantPlan[] = ['free', 'starter', 'pro', 'enterprise'];
const STATUSES: SubscriptionStatus[] = [
  'TRIALING',
  'ACTIVE',
  'PAST_DUE',
  'SUSPENDED',
  'CANCELED',
  'EXPIRED',
];

export class ManualBillingDto {
  @IsIn(['RECEIPT', 'REFUND', 'CANCEL']) action!: 'RECEIPT' | 'REFUND' | 'CANCEL';
  @IsOptional() @IsInt() @Min(1) @Max(1000000000) amountMinor?: number;
  @IsOptional() @IsIn(['CNY', 'USD']) currency?: 'CNY' | 'USD';
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) reference?: string;
  @IsISO8601({ strict: true, strictSeparator: true }) occurredAt!: string;
  @IsString() @MinLength(2) @MaxLength(500) reason!: string;
  @IsOptional() @IsString() @MaxLength(100) receiptId?: string;
  @IsOptional() @IsISO8601({ strict: true, strictSeparator: true }) periodStart?: string;
  @IsOptional() @IsISO8601({ strict: true, strictSeparator: true }) periodEnd?: string;
}

export class UpdateSubscriptionDto {
  @IsOptional()
  @IsIn(PLANS)
  planKey?: TenantPlan;

  @IsOptional()
  @IsIn(STATUSES)
  status?: SubscriptionStatus;

  @IsString()
  @MinLength(8)
  idempotencyKey!: string;

  @IsOptional() @ValidateNested() @Type(() => ManualBillingDto)
  manual?: ManualBillingDto;

  @IsOptional() @IsBoolean()
  cancelAtPeriodEnd?: boolean;
}
