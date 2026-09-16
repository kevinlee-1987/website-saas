// contracts/tenant.contract.ts
// 归属实现: Sub-agent A | 消费方: 全部
// Phase 0 冻结。改动须回报 Commander。

// ---------- 枚举 (与 prisma 对齐) ----------
export type TenantRole = 'OWNER' | 'ADMIN' | 'EDITOR' | 'VIEWER';
export type TenantStatus = 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
export type PlatformRole = 'SUPER_ADMIN' | 'BILLING' | 'SUPPORT' | 'SALES';
export type ResellerRole = 'OWNER' | 'ADMIN' | 'VIEWER';
export type ResellerStatus = 'ACTIVE' | 'SUSPENDED';
export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELED' | 'EXPIRED';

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
  manualRecords?: ManualBillingRecord[];
}

/** 已由操作人核实的线下收/退款记录；本接口不会实际转账。 */
export interface ManualBillingInput {
  action: 'RECEIPT' | 'REFUND' | 'CANCEL';
  amountMinor?: number;
  currency?: 'CNY' | 'USD';
  reference?: string;
  occurredAt: string;
  reason: string;
  receiptId?: string;
  periodStart?: string;
  periodEnd?: string;
}

export interface ManualBillingRecord extends ManualBillingInput {
  id: string;
  actorId: string;
  createdAt: string;
}

export interface UpdateSubscriptionDto {
  planKey?: TenantPlan;
  status?: SubscriptionStatus;
  idempotencyKey: string;
  manual?: ManualBillingInput;
  cancelAtPeriodEnd?: boolean;
}

export interface PlanDefinitionDto {
  key: TenantPlan;
  name: string;
  currency: 'USD';
  monthlyPriceCents: number | null;
  entitlements: EntitlementSnapshot;
}

export interface PlatformSubscriptionDto extends SubscriptionDto {
  tenant: { id: string; slug: string; name: string };
}

export interface ResellerMembershipInfo {
  resellerId: string;
  slug: string;
  role: ResellerRole;
}

export interface ResellerDto {
  id: string;
  slug: string;
  name: string;
  status: ResellerStatus;
  createdAt: string;
  memberCount: number;
  workspaceCount: number;
}

export interface CreateResellerDto {
  slug: string;
  name: string;
  ownerEmail: string;
  ownerPassword: string;
}

export interface UpdateResellerStatusDto {
  status: ResellerStatus;
}

// ---------- 租户上下文 (中间件注入,所有受保护请求都带) ----------
export interface TenantContext {
  tenantId: string;
  slug: string;
  userId: string;
  role: TenantRole;
}

// ---------- 平台层:租户管理 (PlatformAdmin 调用) ----------
// 套餐枚举(线下销售开通,套餐决定档位/权益;值可后续扩展)
export const TENANT_PLANS = ['free', 'starter', 'pro', 'enterprise'] as const;
export type TenantPlan = (typeof TENANT_PLANS)[number];

export interface CreateTenantDto {
  slug: string;          // 子域名,唯一,小写字母数字连字符
  name: string;
  ownerEmail: string;    // 自动建 OWNER membership
  ownerPassword: string;
  plan?: string;         // 默认 free
  contactName?: string;  // 联系人(销售/客服记录)
  contactPhone?: string; // 手机号
  contactEmail?: string; // 联系邮箱(可与 OWNER 邮箱不同)
}

export interface UpdateTenantStatusDto {
  status: TenantStatus;  // 封禁=SUSPENDED
}

// 编辑租户(平台 SUPER_ADMIN / SALES):改套餐与联系资料(slug 不可改)
export interface UpdateTenantDto {
  name?: string;
  plan?: string;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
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
  reseller?: Pick<ResellerDto, 'id' | 'slug' | 'name'>;
}

// 租户账户明细(平台详情视图):基本资料 + 联系方式 + OWNER 账号 + AI 余额
export interface TenantOwnerInfo {
  email: string;
  name?: string;
  role: string;          // TenantRole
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
  aiCredits: number;     // 当前 AI 额度余额
  memberCount: number;
  siteCount: number;
  owners: TenantOwnerInfo[];  // OWNER/ADMIN 成员账号(邮箱/姓名/角色)
  reseller?: Pick<ResellerDto, 'id' | 'slug' | 'name'>;
}

// ---------- 平台层:员工账号管理 (SUPER_ADMIN 调用) ----------
export interface PlatformAdminDto {
  id: string;
  email: string;
  name?: string;
  role: PlatformRole;
  createdAt: string;
}
export interface CreatePlatformAdminDto {
  email: string;
  password: string;       // >=10
  name?: string;
  role: PlatformRole;     // 通常建 SALES
}

// ---------- 租户层:成员管理 (OWNER 调用) ----------
export interface InviteMemberDto {
  email: string;
  role: TenantRole;          // 不可设 OWNER 之外的方式提权,后端校验
  initialPassword?: string;  // 新用户必填(>=10);堵"邀请后登录不了"。已存在用户忽略此字段
}

export interface UpdateMemberRoleDto {
  membershipId: string;
  role: TenantRole;
}

export interface MemberDto {
  membershipId: string;
  userId: string;
  email: string;
  name?: string;
  role: TenantRole;
}

export interface ResetMemberPasswordDto {
  membershipId: string;
  newPassword: string;       // >=10;OWNER 代成员重置
}

// ---------- 账号生命周期 ----------
// 自助改密(平台管理员 / 租户用户通用,登录态,校验旧密码)
export interface ChangePasswordDto {
  oldPassword: string;
  newPassword: string;       // >=10
}
// 平台超管重置某租户 OWNER 密码(交接/找回)
export interface ResetTenantOwnerPasswordDto {
  ownerEmail: string;        // 必须是该租户的 OWNER
  newPassword: string;       // >=10
}
// 平台超管重置员工密码
export interface ResetPlatformAdminPasswordDto {
  newPassword: string;       // >=10
}

// ---------- 自定义域名 (Cloudflare for SaaS) ----------
// PENDING(加 TXT)→ READY(证书好了,可以切 CNAME)→ ACTIVE(已切,流量在我们这)
export type DomainStatus = 'PENDING' | 'READY' | 'ACTIVE' | 'ERROR';
// 客户需要去 DNS 服务商加的一条记录。
//
// 为什么做成统一列表而不是散字段:接入流程要分**两步**下发不同的记录
// (先 TXT 验证、证书好了再 CNAME 切流量),散字段会让前端到处判空;
// 而且这份列表就是要发给域名代理商/IT 的原文 —— 实践中最常见的卡点是
// 老板压根找不到注册商密码,得把记录原样转发出去让别人代加。
export interface DomainDnsRecordDto {
  /** OWNERSHIP/CERT 是验证用(不影响现有解析);ROUTING 才会真正切走流量 */
  purpose: 'OWNERSHIP' | 'CERT' | 'ROUTING';
  type: 'TXT' | 'CNAME';
  /** 主机记录。多数服务商填的是不带主域的前缀 */
  name: string;
  value: string;
  /** 给老板看的一句人话 */
  hint: string;
}

export interface DomainDto {
  id: string;
  hostname: string;
  status: DomainStatus;
  cnameTarget?: string;   // 客户需把该域名 CNAME 指向此目标(我们的 CF fallback origin)
  sslStatus?: string;     // CF 返回的证书状态(展示用,如 pending_validation/active)
  /**
   * 证书是否已签好。
   * **false 时切 CNAME 会导致 HTTPS 中断** —— 老网站还在跑的客户尤其致命:
   * 流量一切过来、证书还没签出,访客看到的是满屏证书错误。
   * 所以接入流程必须等它变 true 再让客户动 CNAME。
   */
  certReady: boolean;
  /** 当前这一步该让客户去加的记录 */
  records: DomainDnsRecordDto[];
  /**
   * 是不是根域(acme.com 而非 www.acme.com)。
   * 根域**不能用普通 CNAME** —— 这是 DNS 规范限制(apex 上必须有 SOA/NS,
   * 而 CNAME 不允许与其他记录共存),多数 DNS 面板会直接拒绝。
   * 为 true 时前端要给不同的指引,否则客户会拿着一条加不上的记录卡住。
   */
  isApex: boolean;
  /** 根域接不上时的备选主机名(www.acme.com);非根域为空 */
  wwwAlternative?: string;
  createdAt: string;
}
export interface CreateDomainDto {
  hostname: string;       // FQDN,如 www.acme.com
}

// ---------- 认证 ----------
export interface LoginDto { email: string; password: string; }
export interface AuthResult {
  token: string;
  user: { id: string; email: string; name?: string };
  memberships: { tenantId: string; slug: string; role: TenantRole }[];
  platformRole?: PlatformRole; // 平台管理员登录时带;租户用户为 undefined
  resellerMemberships?: ResellerMembershipInfo[];
}
export interface MfaChallengeResult {
  mfaRequired: true;
  challengeToken: string;
}
export interface MfaStatusDto { enabled: boolean; }
export interface MfaSetupResult { secret: string; otpauthUri: string; }
export interface MfaEnableResult { enabled: true; recoveryCodes: string[]; }

export interface AuditEventDto {
  id: string;
  tenantId?: string;
  resellerId?: string;
  actorType: string;
  actorId: string;
  actorEmail?: string;
  method: string;
  path: string;
  statusCode: number;
  requestId?: string;
  ip?: string;
  createdAt: string;
}

export type BackgroundJobStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
export interface BackgroundJobDto {
  id: string;
  tenantId?: string;
  resellerId?: string;
  type: string;
  status: BackgroundJobStatus;
  idempotencyKey?: string;
  attempts: number;
  maxAttempts: number;
  runAt: string;
  lockedAt?: string;
  lockedBy?: string;
  lastError?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// ---------- 路由约定 ----------
// 平台层 (PlatformRole 守卫):
//   POST   /platform/tenants                (SUPER_ADMIN, SALES)
//   GET    /platform/tenants                (SUPER_ADMIN, BILLING, SUPPORT, SALES)
//   PATCH  /platform/tenants/:id/status     (SUPER_ADMIN, SALES)
//   POST   /platform/admins                 (SUPER_ADMIN 建平台员工)
//   GET    /platform/admins                 (SUPER_ADMIN 列平台员工)
// 租户层 (TenantRole 守卫,子域名解析 tenant):
//   GET    /admin/members                 (OWNER 列成员 -> MemberDto[])
//   POST   /admin/members/invite          (OWNER;新用户带 initialPassword)
//   PATCH  /admin/members/role            (OWNER)
//   PATCH  /admin/members/password        (OWNER 重置成员密码, ResetMemberPasswordDto)
//   DELETE /admin/members/:membershipId   (OWNER 移除成员;不可移除最后一个 OWNER)
//   GET    /admin/domains                 (ADMIN+ 列自定义域名 -> DomainDto[])
//   POST   /admin/domains                 (ADMIN+ 添加域名,建 CF custom hostname, CreateDomainDto)
//   POST   /admin/domains/:id/refresh     (ADMIN+ 重查 CF 状态)
//   DELETE /admin/domains/:id             (ADMIN+ 删除域名 + CF custom hostname)
// 认证 / 账号:
//   POST   /auth/login
//   POST   /auth/change-password          (登录态,平台/租户通用, ChangePasswordDto)
// 平台层 (PlatformRole 守卫):
//   PATCH  /platform/tenants/:id/owner-password  (SUPER_ADMIN, ResetTenantOwnerPasswordDto)
//   DELETE /platform/tenants/:id                 (SUPER_ADMIN 硬删租户,级联;SALES 只能改状态软删)
//   PATCH  /platform/admins/:id/password         (SUPER_ADMIN 重置员工密码, ResetPlatformAdminPasswordDto)
//   DELETE /platform/admins/:id                  (SUPER_ADMIN 删员工;不可删自己/最后一个超管)
