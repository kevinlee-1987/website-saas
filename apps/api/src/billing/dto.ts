import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import type { SubscriptionStatus, TenantPlan } from '../common/contract.types';

const PLANS: TenantPlan[] = ['free', 'pro', 'enterprise'];
const STATUSES: SubscriptionStatus[] = [
  'TRIALING',
  'ACTIVE',
  'PAST_DUE',
  'SUSPENDED',
  'CANCELED',
  'EXPIRED',
];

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
}

