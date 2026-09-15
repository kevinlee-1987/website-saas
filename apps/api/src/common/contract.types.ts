// 共享契约:复用 `contracts/`,不再手抄(见 crm.types.ts 的说明)。
// 保留本文件是为了不改动全仓上百处 import 路径;新增共享类型请加到 contracts/。
//
// 本文件只应剩两类内容:
//   1) 从 contracts/dist 的再导出;
//   2) **纯服务端**、契约不该暴露的类型(JWT 载荷内部结构、守卫注入的请求上下文)。
export type {
  TenantRole,
  TenantStatus,
  PlatformRole,
  ResellerRole,
  ResellerStatus,
  SubscriptionStatus,
  EntitlementSnapshot,
  SubscriptionUsage,
  SubscriptionDto,
  ManualBillingInput,
  ManualBillingRecord,
  PlatformSubscriptionDto,
  TenantContext,
  TenantListItem,
  TenantPlan,
  TenantOwnerInfo,
  TenantDetailDto,
  AuthResult,
  MfaChallengeResult,
} from '../../../../contracts/dist/tenant.contract';

export { TENANT_PLANS } from '../../../../contracts/dist/tenant.contract';

export type {
  ModuleId,
  SkinId,
  ThemeTokenSchema,
  TemplateDto,
  ThemeConfigDto,
  SiteDto,
  SiteRuntimeConfig,
} from '../../../../contracts/dist/theme.contract';

export type {
  DerivativeKind,
  DerivativeStatus,
  MediaDerivativeDto,
  MediaAssetDto,
} from '../../../../contracts/dist/blog.contract';

export type {
  SignupApplicationStatus,
  CreateSignupApplicationDto as CreateSignupApplicationInput,
  SignupApplicationReceipt,
  SignupApplicationDto,
  UpdateSignupApplicationDto as UpdateSignupApplicationInput,
  ActivateSignupApplicationDto as ActivateSignupApplicationInput,
} from '../../../../contracts/dist/signup.contract';

export { SIGNUP_APPLICATION_STATUSES } from '../../../../contracts/dist/signup.contract';

import type {
  PlatformRole,
  TenantRole,
  ResellerRole,
} from '../../../../contracts/dist/tenant.contract';

// ---- 以下是纯服务端类型:契约不暴露 ----

// JWT 载荷。前端只持有 token 字符串、不解析内部结构,故不进契约。
export type TokenSubjectType = 'platform' | 'tenant';

export interface PlatformJwtPayload {
  type: 'platform';
  sub: string; // PlatformAdmin.id
  email: string;
  role: PlatformRole;
  authVersion: number;
}

export interface TenantJwtPayload {
  type: 'tenant';
  sub: string; // User.id
  email: string;
  memberships: { tenantId: string; slug: string; role: TenantRole }[];
  authVersion: number;
}

export type JwtPayload = PlatformJwtPayload | TenantJwtPayload;

// 渠道上下文:由 ResellerRoleGuard 校验当前 membership 后注入 req.reseller。
export interface ResellerContext {
  resellerId: string;
  slug: string;
  userId: string;
  role: ResellerRole;
}
