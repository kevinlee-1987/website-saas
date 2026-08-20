// 与 contracts/*.contract.ts 逐字段对齐的本地副本(不修改 contracts/,只消费)。
// 任何与 contracts 的偏差都视为 bug。

export type TenantRole = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';
export type TenantStatus = 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
export type PlatformRole = 'SUPER_ADMIN' | 'BILLING' | 'SUPPORT' | 'SALES';
export type ResellerRole = 'OWNER' | 'ADMIN' | 'VIEWER';
export type ResellerStatus = 'ACTIVE' | 'SUSPENDED';
export type SubscriptionStatus =
  | 'TRIALING'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'SUSPENDED'
  | 'CANCELED'
  | 'EXPIRED';

export interface EntitlementSnapshot {
  members: number;
  customDomains: number;
  products: number;
  pages: number;
  forms: number;
  publicAi: boolean;
}

export interface SubscriptionUsage {
  members: number;
  customDomains: number;
  products: number;
  pages: number;
  forms: number;
}

export interface SubscriptionDto {
  id: string;
  tenantId: string;
  planKey: TenantPlan;
  status: SubscriptionStatus;
  entitlements: EntitlementSnapshot;
  usage: SubscriptionUsage;
  overLimit: string[];
  trialEndsAt?: string;
  currentPeriodStart: string;
  currentPeriodEnd?: string;
  graceEndsAt?: string;
  cancelAtPeriodEnd: boolean;
  version: number;
  updatedAt: string;
}

export interface PlatformSubscriptionDto extends SubscriptionDto {
  tenant: { id: string; slug: string; name: string };
}

export interface ResellerContext {
  resellerId: string;
  slug: string;
  userId: string;
  role: ResellerRole;
}

export interface TenantContext {
  tenantId: string;
  slug: string;
  userId: string;
  role: TenantRole;
}

export interface TenantListItem {
  id: string;
  slug: string;
  name: string;
  status: TenantStatus;
  plan: string;
  createdAt: string;
  memberCount: number;
  siteCount: number;
  reseller?: { id: string; slug: string; name: string };
}

// 套餐枚举(线下销售开通,套餐决定档位/权益;值可后续扩展)
export const TENANT_PLANS = ['free', 'pro', 'enterprise'] as const;
export type TenantPlan = (typeof TENANT_PLANS)[number];

// 租户账户明细(平台详情视图):基本资料 + 联系方式 + OWNER 账号 + AI 余额
export interface TenantOwnerInfo {
  email: string;
  name?: string;
  role: string; // TenantRole
}
export interface TenantDetailDto {
  id: string;
  slug: string;
  name: string;
  status: TenantStatus;
  plan: string;
  createdAt: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  aiCredits: number; // 当前 AI 额度余额
  memberCount: number;
  siteCount: number;
  owners: TenantOwnerInfo[]; // OWNER/ADMIN 成员账号(邮箱/姓名/角色)
  reseller?: { id: string; slug: string; name: string };
}

export interface AuthResult {
  token: string;
  user: { id: string; email: string; name?: string };
  memberships: { tenantId: string; slug: string; role: TenantRole }[];
  platformRole?: PlatformRole; // 平台管理员登录时带;租户用户为 undefined
  resellerMemberships?: {
    resellerId: string;
    slug: string;
    role: ResellerRole;
  }[];
}

export interface MfaChallengeResult {
  mfaRequired: true;
  challengeToken: string;
}

// ---- theme ----
// 行业模板 v2:模块闭合枚举(media/seo/ai/site/members 恒开,不在内;商城搁置)。
export type ModuleId =
  | 'products'
  | 'quote'
  | 'priceTier'
  | 'customerGroup'
  | 'blog'
  | 'portfolio'
  | 'pages'
  | 'forms';

export type SkinId =
  | 'pro-blue'
  | 'mono-ink'
  | 'corp-calm'
  | 'warm-trust'
  | 'tech-dark'
  | 'bold-studio';

export interface ThemeTokenSchema {
  colors: { key: string; label: string; default: string }[];
  fonts: { key: string; label: string; options: string[] }[];
  radius?: { key: string; label: string; default: number }[];
  assets?: { key: string; label: string; type: 'image' }[];
  modules?: ModuleId[];     // 缺省 = 全开(向后兼容)
  defaultSkin?: SkinId;
}

export interface TemplateDto {
  id: string;
  key: string;
  name: string;
  category: 'b2b' | 'shop' | 'blog' | 'landing';
  schemaJson: ThemeTokenSchema;
  previewUrl?: string;
  isPublished: boolean;
}

export interface ThemeConfigDto {
  id: string;
  name: string;
  templateKey: string;
  tokens: Record<string, string | number>;
  assets?: Record<string, string>;
  version: number;
  isDefault: boolean;
}

export interface SiteDto {
  id: string;
  name: string;
  publicAiEnabled?: boolean;
  publicAiDailyRequestLimit?: number;
  primaryDomain?: string;
  templateId: string;
  activeThemeId?: string;
}

export interface SiteRuntimeConfig {
  site: SiteDto;
  template: Pick<TemplateDto, 'key' | 'category'>;
  theme: { tokens: Record<string, string | number>; assets: Record<string, string> };
}

// ---- media ----
// 派生图规格(节点 7.3):统一 WebP,按宽度分档,原图始终保留。
export type DerivativeKind = 'THUMB' | 'MEDIUM' | 'LARGE';

// 派生状态:非图片 SKIPPED;图片入队 PENDING,转码完成 READY,重试耗尽 FAILED。
export type DerivativeStatus = 'SKIPPED' | 'PENDING' | 'READY' | 'FAILED';

export interface MediaDerivativeDto {
  kind: DerivativeKind;
  url: string;
  width: number;
  height: number;
  size: number;
  mimeType: string;
}

export interface MediaAssetDto {
  id: string;
  url: string;
  mimeType: string;
  width?: number;
  height?: number;
  alt?: string;
  size?: number;
  derivativeStatus?: DerivativeStatus;
  derivatives?: MediaDerivativeDto[];   // 就绪后回带,供 <img srcset> 用;未就绪/非图片为空
}

// ---- token payload ----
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
