import type { EntitlementSnapshot, TenantPlan } from '../common/contract.types';

export interface PlanDefinition {
  key: TenantPlan;
  name: string;
  currency: 'USD';
  monthlyPriceCents: number | null;
  entitlements: EntitlementSnapshot;
}

export const PLAN_CATALOG: Record<TenantPlan, PlanDefinition> = {
  free: {
    key: 'free',
    name: 'Free',
    currency: 'USD',
    monthlyPriceCents: 0,
    entitlements: {
      members: 1,
      customDomains: 0,
      products: 25,
      pages: 10,
      forms: 1,
      publicAi: false,
    },
  },
  pro: {
    key: 'pro',
    name: 'Pro',
    currency: 'USD',
    monthlyPriceCents: 9900,
    entitlements: {
      members: 10,
      customDomains: 3,
      products: 1000,
      pages: 100,
      forms: 20,
      publicAi: true,
    },
  },
  enterprise: {
    key: 'enterprise',
    name: 'Enterprise',
    currency: 'USD',
    monthlyPriceCents: null,
    entitlements: {
      members: -1,
      customDomains: -1,
      products: -1,
      pages: -1,
      forms: -1,
      publicAi: true,
    },
  },
};

export function isTenantPlan(value: string): value is TenantPlan {
  return Object.prototype.hasOwnProperty.call(PLAN_CATALOG, value);
}

export function entitlementSnapshot(plan: TenantPlan): EntitlementSnapshot {
  return { ...PLAN_CATALOG[plan].entitlements };
}

