// 套餐目录:权益真值。api 与 web 都从这里读,不允许任何一侧手抄限额。
// (此前只在 apps/api/src/billing/plans.ts,web 引不到,定价页无法保证"权益数字与真实限额一致";
//  2026-09-16 搬进 contracts,api 侧改为再导出。)
import type { EntitlementSnapshot, TenantPlan } from './tenant.contract';

export interface PlanDefinition {
  key: TenantPlan;
  name: string;
  currency: 'USD';
  // 内部结算口径(美元分)。对外展示的人民币参考价在 commercial-pricing.ts 的 SITE_PLANS,
  // 两处必须同步改(接支付前 Kevin 拍板一次)。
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
  starter: {
    key: 'starter',
    name: 'Starter',
    currency: 'USD',
    monthlyPriceCents: 280,
    entitlements: {
      members: 3,
      customDomains: 1,
      products: 200,
      pages: 30,
      forms: 5,
      publicAi: false,
    },
  },
  pro: {
    key: 'pro',
    name: 'Pro',
    currency: 'USD',
    monthlyPriceCents: 562,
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
    monthlyPriceCents: 1407,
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
