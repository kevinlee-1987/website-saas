import { API_BASE } from "./config";
import {
  getToken,
  getTenantSlug,
  getResellerSlug,
  getCustomerToken,
  clearSession,
} from "./session";
import { publicTenantHeaders } from "./public-tenant";
import type { ApiClient, PublicListQuery } from "./client.types";
import type {
  AuthResult,
  MfaChallengeResult,
  MfaStatusDto,
  MfaSetupResult,
  MfaEnableResult,
  AuditEventDto,
  PortfolioItemDto,
  PublicPortfolioListItem,
  PublicPortfolioDetail,
  UpsertPortfolioItemDto,
  SetPortfolioStatusDto,
  PortfolioListQuery,
  PortfolioIndustryStat,
  LeadDto,
  LeadDetailDto,
  LeadListQuery,
  LeadListResult,
  CreateLeadDto,
  UpdateLeadDto,
  AddLeadNoteDto,
  LeadFunnelReport,
  BackgroundJobDto,
  RevisionEntityType,
  ContentRevisionDto,
  ContentRevisionDiffDto,
  LoginDto,
  SiteDto,
  UpdateSiteDto,
  ModuleId,
  SkinId,
  BlockNode,
  ThemeConfigDto,
  UpsertThemeConfigDto,
  TemplateDto,
  SiteRuntimeConfig,
  CreateTenantDto,
  UpdateTenantDto,
  TenantListItem,
  TenantDetailDto,
  TenantStatus,
  ResellerDto,
  CreateResellerDto,
  ResellerStatus,
  SubscriptionDto,
  PlatformSubscriptionDto,
  PlanDefinitionDto,
  UpdateSubscriptionDto,
  PlatformAdminDto,
  CreatePlatformAdminDto,
  MemberDto,
  InviteMemberDto,
  UpdateMemberRoleDto,
  ResetMemberPasswordDto,
  ChangePasswordDto,
  ResetTenantOwnerPasswordDto,
  ResetPlatformAdminPasswordDto,
  DomainDto,
  CreateDomainDto,
  ProductDto,
  UpsertProductDto,
  SetProductStatusDto,
  ProductListQuery,
  PostListQuery,
  BrandDto,
  UpsertBrandDto,
  CategoryDto,
  UpsertCategoryDto,
  QuoteDto,
  CreateQuoteDto,
  QuotePricingDto,
  OrderDto,
  OrderStatus,
  PostDto,
  UpsertPostDto,
  SetPostStatusDto,
  PostCategoryDto,
  TagDto,
  AttachSeoDto,
  SeoMetaDto,
  MediaAssetDto,
  CreateMediaDto,
  SetTranslationsDto,
  PageDto,
  UpsertPageDto,
  SetPageStatusDto,
  CustomTemplateDto,
  UpsertCustomTemplateDto,
  SetCustomTemplatePublishDto,
  PublishedCustomTemplateItem,
  FormDto,
  UpsertFormDto,
  SubmitFormDto,
  FormSubmissionDto,
  PublicList,
  PublicProductDetail,
  PublicPostListItem,
  PublicPostDetail,
  AiGenerateContentDto,
  AiGenerateResult,
  AiSeoMetaDto,
  AiSeoMetaResult,
  AiTopicDto,
  AiTopicResult,
  AiProductOptimizeDto,
  AiProductOptimizeResult,
  AiTranslateDto,
  AiTranslateResult,
  AiGenerateSiteDto,
  AiGenerateSiteResult,
  AiSiteBriefRequestDto,
  AiSiteBriefDto,
  AiSiteProposalsRequestDto,
  AiSiteProposalsDto,
  AiSiteApplyRequestDto,
  AiImageDto,
  AiImageResult,
  AiRestyleBlocksDto,
  AiRestyleResult,
  AiComposeFieldDto,
  AiComposeFieldResult,
  AiChatDto,
  AiChatResult,
  AiBalanceDto,
  AiUsageDto,
  AiUsageSummaryDto,
  PlatformAiReportDto,
  AppConfigDto,
  UpdateAppConfigDto,
  TestProviderDto,
  TestProviderResult,
  AiPricingDto,
  CreateTopupRequestDto,
  TopupRequestDto,
  TopupStatus,
  ReviewTopupDto,
  AgentToolDef,
  AgentPlanRequestDto,
  AgentPlanDto,
  AgentExecuteRequestDto,
  AgentExecuteResultDto,
  CustomerGroupDto,
  UpsertCustomerGroupDto,
  CustomerDto,
  CreateCustomerDto,
  UpdateCustomerDto,
  VariantPriceTiersDto,
  SetVariantPriceTiersDto,
  EffectivePriceDto,
  CustomerLoginDto,
  CustomerSessionDto,
  PortalProductPriceDto,
  PortalQuoteDto,
  GscConnectionDto,
  GscOverviewDto,
  GscQueryRow,
  GscPageRow,
  GscRowList,
  GscOpportunityRow,
  GscQueryListParams,
  GscAccountDto,
  UpsertGscAccountDto,
  ContentAutomationDto,
  UpdateContentAutomationDto,
  TopicCandidateDto,
  TopicReviewDto,
  TopicListQuery,
  TopicListDto,
  PlanTopicsResultDto,
  GrowthAlertDto,
  GrowthAlertListQuery,
  GrowthAlertListDto,
  GrowthMonitorDto,
  UpdateGrowthMonitorDto,
  AeoQuestionDto,
  AeoOverviewDto,
  AeoConfigDto,
  UpdateAeoConfigDto,
  SuggestAeoQuestionsResultDto,
  AutopilotStatusDto,
  UpdateAutopilotDto,
  GrowthDigestDto,
  CreatePortalQuoteDto,
  CreateSignupApplicationDto,
  SignupApplicationReceipt,
  SignupApplicationDto,
  SignupApplicationStatus,
  UpdateSignupApplicationDto,
  ActivateSignupApplicationDto,
} from "./types";

// Thrown on HTTP 404 so detail pages can map it to Next's notFound().
export class NotFoundError extends Error {
  constructor(message = "未找到") {
    super(message);
    this.name = "NotFoundError";
  }
}

// Thrown on HTTP 402 (AI 额度不足). The UI catches this to show a friendly
// "请联系平台充值" prompt instead of the raw backend message.
export class InsufficientCreditsError extends Error {
  constructor(message = "AI 额度不足") {
    super(message);
    this.name = "InsufficientCreditsError";
  }
}

// Thrown on HTTP 401. For authed tenant/platform calls we also clear the stale
// session and bounce to /login (see handleAuthExpiry) — so an expired token or a
// post-reseed JWT mismatch no longer leaves the user stuck on a wall of errors.
export class UnauthorizedError extends Error {
  constructor(message = "登录已过期，请重新登录") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

// Global 401 handler for AUTHENTICATED tenant/platform requests: clear the dead
// session and redirect to /login (preserving the current path as ?next). Guarded
// so it only runs in the browser, never on /login itself, and never twice.
let redirectingToLogin = false;
function handleAuthExpiry(): void {
  if (typeof window === "undefined") return;
  if (redirectingToLogin) return;
  if (window.location.pathname.startsWith("/login")) return;
  redirectingToLogin = true;
  clearSession();
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.replace(`/login?next=${next}`);
}

// Only treat a 401 as "session expired" when we actually sent a token (auth call
// with a stored token). A 401 on login itself (bad credentials, no token) is a
// normal error and must NOT trigger a redirect.
function maybeExpireSession(status: number, auth: boolean): void {
  if (status === 401 && auth && getToken()) handleAuthExpiry();
}

// Real backend client. Auth = Bearer JWT; multi-tenant scope = X-Tenant-Slug
// (local has no subdomains). Matches the frozen contract routes verbatim.

// `platform` routes use the Bearer platform token but MUST NOT send a tenant
// scope — the platform guard only accepts type==='platform' tokens and ignores
// X-Tenant-Slug. For everything else we attach the active tenant slug.
function authHeaders(
  auth: boolean,
  tenantSlug?: string,
  platform = false,
  reseller = false,
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (auth) {
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  if (reseller) {
    const slug = getResellerSlug();
    if (slug) headers["X-Reseller-Slug"] = slug;
  } else if (!platform) {
    const slug = tenantSlug ?? getTenantSlug();
    if (slug) headers["X-Tenant-Slug"] = slug;
  }
  return headers;
}

async function unwrap<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = `请求失败 (${res.status})`;
    try {
      const data = await res.json();
      message = data?.message ?? data?.error ?? message;
    } catch {
      /* keep default */
    }
    if (res.status === 404) throw new NotFoundError(message);
    if (res.status === 402) throw new InsufficientCreditsError(message);
    if (res.status === 401) throw new UnauthorizedError(message);
    throw new Error(message);
  }
  return (await res.json()) as T;
}

// Public storefront GET: NO Authorization header (anonymous visitor), but DOES
// send X-Tenant-Slug so the backend can scope to the right tenant. Resolves the
// slug from the caller (host/subdomain) or the local default. Works server-side.
async function publicGet<T>(path: string, tenantSlug?: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "GET",
    headers: publicTenantHeaders(tenantSlug),
    cache: "no-store",
  });
  return unwrap<T>(res);
}

// clientIp:仅服务端代理调用时传(见 submit-native route)。浏览器直连 API 时
// req.ip 就是访客本人,不需要也不该由客户端自己声明。
async function publicRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    tenantSlug?: string;
    clientIp?: string;
  } = {},
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...publicTenantHeaders(options.tenantSlug),
      ...(options.clientIp ? { "x-forwarded-for": options.clientIp } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: "no-store",
  });
  return unwrap<T>(res);
}

// 平台级匿名提交(开通申请):既无 Authorization 也无 X-Tenant-Slug / X-Site-Host。
// 它不是租户接口,带了租户头反而会被当成某站点的请求。
async function anonymousPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  return unwrap<T>(res);
}

function listQuery(q: PublicListQuery & { category?: string } = {}): string {
  const sp = new URLSearchParams();
  if (q.page) sp.set("page", String(q.page));
  if (q.pageSize) sp.set("pageSize", String(q.pageSize));
  if (q.category) sp.set("category", q.category);
  if (q.lang) sp.set("lang", q.lang); // 多语言:命中译文则后端覆盖字段
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// 详情读的 ?lang= 拼接(列表用 listQuery)。默认语言/空时不带,后端回退基础字段。
function langQuery(lang?: string): string {
  return lang ? `?lang=${encodeURIComponent(lang)}` : "";
}

// 后台列表查询串(产品/文章):跳过 undefined/空;布尔/数字转字符串。
function toQuery(obj: Record<string, unknown>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// 报表类端点共用的查询串拼装。只下发真正有值的参数——
// 传 from=undefined 会变成字面量 "undefined",后端日期校验直接 400。
function insightsQs(
  params?: GscQueryListParams & { minImpressions?: number; limit?: number },
): string {
  if (!params) return "";
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

async function request<T>(
  path: string,
  opts: {
    method?: string;
    body?: unknown;
    tenantSlug?: string;
    auth?: boolean;
    platform?: boolean;
    reseller?: boolean;
  } = {},
): Promise<T> {
  const { method = "GET", body, auth = true, platform = false, reseller = false } = opts;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...authHeaders(auth, opts.tenantSlug, platform, reseller),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  maybeExpireSession(res.status, auth);
  return unwrap<T>(res);
}

// Same as request() but tolerates an empty/204 response body (DELETE, password
// resets). Still surfaces backend error messages (400/401/404/409) via unwrap.
async function requestVoid(
  path: string,
  opts: {
    method?: string;
    body?: unknown;
    tenantSlug?: string;
    auth?: boolean;
    platform?: boolean;
    reseller?: boolean;
  } = {},
): Promise<void> {
  const { method = "GET", body, auth = true, platform = false, reseller = false } = opts;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...authHeaders(auth, opts.tenantSlug, platform, reseller),
  };
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if (!res.ok) {
    maybeExpireSession(res.status, auth);
    let message = `请求失败 (${res.status})`;
    try {
      const data = await res.json();
      message = data?.message ?? data?.error ?? message;
    } catch {
      /* keep default */
    }
    if (res.status === 404) throw new NotFoundError(message);
    if (res.status === 401) throw new UnauthorizedError(message);
    throw new Error(message);
  }
}

// 买家门户请求: 第三身份。Authorization 用 customer token (sb.customer.token),
// 不是租户 token;X-Tenant-Slug 由 host/subdomain 解析 (getPublicTenantSlug)。
// login 不带 auth (customerToken=false)。401 -> 调用方清 token 回登录页。
async function customerRequest<T>(
  path: string,
  opts: { method?: string; body?: unknown; auth?: boolean; tenantSlug?: string } = {},
): Promise<T> {
  const { method = "GET", body, auth = true, tenantSlug } = opts;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...publicTenantHeaders(tenantSlug),
  };
  if (auth) {
    const token = getCustomerToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  return unwrap<T>(res);
}

// Multipart upload: DO NOT set Content-Type — let the browser add the boundary.
async function upload<T>(path: string, form: FormData): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: authHeaders(true),
    body: form,
    cache: "no-store",
  });
  return unwrap<T>(res);
}

export const realClient: ApiClient = {
  login: (dto: LoginDto) =>
    request<AuthResult | MfaChallengeResult>("/auth/login", { method: "POST", body: dto, auth: false }),
  verifyMfa: (challengeToken: string, code: string) =>
    request<AuthResult>("/auth/mfa/verify", {
      method: "POST", body: { challengeToken, code }, auth: false,
    }),
  getMfaStatus: () => request<MfaStatusDto>("/auth/mfa/status"),
  setupMfa: (password: string) =>
    request<MfaSetupResult>("/auth/mfa/setup", { method: "POST", body: { password } }),
  enableMfa: (code: string) =>
    request<MfaEnableResult>("/auth/mfa/enable", { method: "POST", body: { code } }),
  disableMfa: (password: string, code: string) =>
    request<MfaStatusDto>("/auth/mfa/disable", { method: "POST", body: { password, code } }),

  // ---- platform super-admin (platform token, no X-Tenant-Slug) ----
  listTenants: () =>
    request<TenantListItem[]>("/platform/tenants", { platform: true }),
  getTenantDetail: (id: string) =>
    request<TenantDetailDto>(`/platform/tenants/${id}`, { platform: true }),
  createTenant: (dto: CreateTenantDto) =>
    request<TenantListItem>("/platform/tenants", {
      method: "POST",
      body: dto,
      platform: true,
    }),
  updateTenantStatus: (id: string, status: TenantStatus) =>
    request<TenantListItem>(`/platform/tenants/${id}/status`, {
      method: "PATCH",
      body: { status },
      platform: true,
    }),
  // 编辑租户 (SUPER_ADMIN/SALES): 改 name/plan/contact, slug 不可改; 返回更新后的详情。
  updateTenant: (id: string, dto: UpdateTenantDto) =>
    request<TenantDetailDto>(`/platform/tenants/${id}`, {
      method: "PATCH",
      body: dto,
      platform: true,
    }),
  listPlatformTemplates: () =>
    request<TemplateDto[]>("/platform/templates", { platform: true }),
  setTemplatePublish: (id: string, isPublished: boolean) =>
    request<TemplateDto>(`/platform/templates/${id}/publish`, {
      method: "PATCH",
      body: { isPublished },
      platform: true,
    }),

  // ---- platform staff accounts (SUPER_ADMIN only; SALES token -> 403) ----
  listPlatformAdmins: () =>
    request<PlatformAdminDto[]>("/platform/admins", { platform: true }),
  createPlatformAdmin: (dto: CreatePlatformAdminDto) =>
    request<PlatformAdminDto>("/platform/admins", {
      method: "POST",
      body: dto,
      platform: true,
    }),

  // ---- account lifecycle: platform (SUPER_ADMIN, platform token, no slug) ----
  resetTenantOwnerPassword: (id: string, dto: ResetTenantOwnerPasswordDto) =>
    requestVoid(`/platform/tenants/${id}/owner-password`, {
      method: "PATCH",
      body: dto,
      platform: true,
    }),
  deleteTenant: (id: string) =>
    requestVoid(`/platform/tenants/${id}`, { method: "DELETE", platform: true }),
  resetPlatformAdminPassword: (id: string, dto: ResetPlatformAdminPasswordDto) =>
    requestVoid(`/platform/admins/${id}/password`, {
      method: "PATCH",
      body: dto,
      platform: true,
    }),
  deletePlatformAdmin: (id: string) =>
    requestVoid(`/platform/admins/${id}`, { method: "DELETE", platform: true }),

  // ---- reseller ownership boundary ----
  listResellers: () =>
    request<ResellerDto[]>("/platform/resellers", { platform: true }),
  createReseller: (dto: CreateResellerDto) =>
    request<ResellerDto>("/platform/resellers", {
      method: "POST",
      body: dto,
      platform: true,
    }),
  updateResellerStatus: (id: string, status: ResellerStatus) =>
    request<ResellerDto>(`/platform/resellers/${id}/status`, {
      method: "PATCH",
      body: { status },
      platform: true,
    }),
  deleteReseller: (id: string) =>
    requestVoid(`/platform/resellers/${id}`, { method: "DELETE", platform: true }),
  listResellerWorkspaces: () =>
    request<TenantListItem[]>("/reseller/workspaces", { reseller: true }),
  getResellerWorkspace: (id: string) =>
    request<TenantDetailDto>(`/reseller/workspaces/${id}`, { reseller: true }),
  createResellerWorkspace: (dto: CreateTenantDto) =>
    request<TenantListItem>("/reseller/workspaces", {
      method: "POST",
      body: dto,
      reseller: true,
    }),

  // ---- subscription and entitlements ----
  getSubscription: () =>
    request<SubscriptionDto>("/admin/billing/subscription"),
  listPlans: () =>
    request<PlanDefinitionDto[]>("/admin/billing/plans"),
  listPlatformSubscriptions: () =>
    request<PlatformSubscriptionDto[]>("/platform/subscriptions", { platform: true }),
  listAdminAuditEvents: async () =>
    (await request<{ items: AuditEventDto[] }>("/admin/audit-events")).items,
  listPlatformAuditEvents: async () =>
    (await request<{ items: AuditEventDto[] }>("/platform/audit-events", { platform: true })).items,
  listResellerAuditEvents: async () =>
    (await request<{ items: AuditEventDto[] }>("/reseller/audit-events", { reseller: true })).items,
  listPlatformJobs: async () =>
    (await request<{ items: BackgroundJobDto[] }>("/platform/jobs", { platform: true })).items,
  retryPlatformJob: (id: string) =>
    request<BackgroundJobDto>(`/platform/jobs/${encodeURIComponent(id)}/retry`, {
      method: "POST", platform: true,
    }),
  // ---- 案例 / 工程业绩(EDITOR+;站点未启用 portfolio 模块时后台 403 / 前台 404) ----
  listPortfolio: (query?: PortfolioListQuery) => {
    const qs = new URLSearchParams();
    if (query?.status) qs.set("status", query.status);
    if (query?.industry) qs.set("industry", query.industry);
    if (query?.q) qs.set("q", query.q);
    if (query?.deleted) qs.set("deleted", "true");
    if (query?.page !== undefined) qs.set("page", String(query.page));
    if (query?.pageSize !== undefined) qs.set("pageSize", String(query.pageSize));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{ items: PortfolioItemDto[]; total: number; page: number; pageSize: number }>(
      `/admin/portfolio${suffix}`,
    );
  },
  getPortfolioItem: (id: string) =>
    request<PortfolioItemDto>(`/admin/portfolio/${encodeURIComponent(id)}`),
  createPortfolioItem: (dto: UpsertPortfolioItemDto) =>
    request<PortfolioItemDto>("/admin/portfolio", { method: "POST", body: dto }),
  updatePortfolioItem: (id: string, dto: UpsertPortfolioItemDto) =>
    request<PortfolioItemDto>(`/admin/portfolio/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: dto,
    }),
  setPortfolioStatus: (id: string, dto: SetPortfolioStatusDto) =>
    request<PortfolioItemDto>(`/admin/portfolio/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: dto,
    }),
  deletePortfolioItem: (id: string) =>
    request<{ deleted: true }>(`/admin/portfolio/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  restorePortfolioItem: (id: string) =>
    request<PortfolioItemDto>(`/admin/portfolio/${encodeURIComponent(id)}/restore`, {
      method: "POST",
    }),

  getPublicPortfolio: (tenantSlug?: string, query = {}) => {
    const qs = new URLSearchParams();
    const q = query as { page?: number; pageSize?: number; industry?: string; lang?: string };
    if (q.page !== undefined) qs.set("page", String(q.page));
    if (q.pageSize !== undefined) qs.set("pageSize", String(q.pageSize));
    if (q.industry) qs.set("industry", q.industry);
    if (q.lang) qs.set("lang", q.lang);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return publicGet<{ items: PublicPortfolioListItem[]; total: number; page: number; pageSize: number }>(
      `/site/portfolio${suffix}`,
      tenantSlug,
    );
  },
  getPublicPortfolioItem: (slug: string, tenantSlug?: string, lang?: string) =>
    publicGet<PublicPortfolioDetail>(
      `/site/portfolio/${encodeURIComponent(slug)}${langQuery(lang)}`,
      tenantSlug,
    ),
  getPublicPortfolioIndustries: (tenantSlug?: string) =>
    publicGet<PortfolioIndustryStat[]>("/site/portfolio/industries", tenantSlug),

  // ---- CRM 线索(ADMIN+;租户作用域由 X-Tenant-Slug 决定) ----
  listLeads: (query?: LeadListQuery) => {
    const qs = new URLSearchParams();
    if (query?.stage) qs.set("stage", query.stage);
    if (query?.source) qs.set("source", query.source);
    if (query?.ownerUserId) qs.set("ownerUserId", query.ownerUserId);
    if (query?.q) qs.set("q", query.q);
    if (query?.limit !== undefined) qs.set("limit", String(query.limit));
    if (query?.offset !== undefined) qs.set("offset", String(query.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<LeadListResult>(`/admin/leads${suffix}`);
  },
  getLead: (id: string) =>
    request<LeadDetailDto>(`/admin/leads/${encodeURIComponent(id)}`),
  createLead: (dto: CreateLeadDto) =>
    request<LeadDto>("/admin/leads", { method: "POST", body: dto }),
  updateLead: (id: string, dto: UpdateLeadDto) =>
    request<LeadDetailDto>(`/admin/leads/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: dto,
    }),
  addLeadNote: (id: string, dto: AddLeadNoteDto) =>
    request<LeadDetailDto>(`/admin/leads/${encodeURIComponent(id)}/notes`, {
      method: "POST",
      body: dto,
    }),
  getLeadFunnel: (from?: string, to?: string) => {
    const qs = new URLSearchParams();
    if (from) qs.set("from", from);
    if (to) qs.set("to", to);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<LeadFunnelReport>(`/admin/leads/funnel${suffix}`);
  },
  listContentRevisions: async (type: RevisionEntityType, id: string) =>
    (await request<{ items: ContentRevisionDto[] }>(`/admin/content-revisions/${type}/${encodeURIComponent(id)}`)).items,
  diffContentRevisions: (type: RevisionEntityType, id: string, from: number, to: number) =>
    request<ContentRevisionDiffDto>(`/admin/content-revisions/${type}/${encodeURIComponent(id)}/diff?from=${from}&to=${to}`),
  restoreContentRevision: (type: RevisionEntityType, id: string, version: number) =>
    request<{ version: number; restoredFromVersion: number }>(
      `/admin/content-revisions/${type}/${encodeURIComponent(id)}/${version}/restore`, { method: "POST" }),
  getPlatformSubscription: (tenantId: string) =>
    request<SubscriptionDto>(`/platform/subscriptions/${tenantId}`, { platform: true }),
  updatePlatformSubscription: (tenantId: string, dto: UpdateSubscriptionDto) =>
    request<SubscriptionDto>(`/platform/subscriptions/${tenantId}`, {
      method: "PATCH",
      body: dto,
      platform: true,
    }),

  // ---- tenant member management (OWNER, Bearer + X-Tenant-Slug) ----
  listMembers: () => request<MemberDto[]>("/admin/members"),
  inviteMember: (dto: InviteMemberDto) =>
    request<MemberDto>("/admin/members/invite", { method: "POST", body: dto }),
  updateMemberRole: (dto: UpdateMemberRoleDto) =>
    request<MemberDto>("/admin/members/role", { method: "PATCH", body: dto }),
  resetMemberPassword: (dto: ResetMemberPasswordDto) =>
    requestVoid("/admin/members/password", { method: "PATCH", body: dto }),
  removeMember: (membershipId: string) =>
    requestVoid(`/admin/members/${membershipId}`, { method: "DELETE" }),

  // ---- self-service: change own password (current Bearer; tenant or platform) ----
  changePassword: (dto: ChangePasswordDto) =>
    requestVoid("/auth/change-password", { method: "POST", body: dto }),

  // ---- custom domains (ADMIN+, Bearer + X-Tenant-Slug) ----
  listDomains: () => request<DomainDto[]>("/admin/domains"),
  addDomain: (dto: CreateDomainDto) =>
    request<DomainDto>("/admin/domains", { method: "POST", body: dto }),
  refreshDomain: (id: string) =>
    request<DomainDto>(`/admin/domains/${id}/refresh`, { method: "POST" }),
  deleteDomain: (id: string) =>
    requestVoid(`/admin/domains/${id}`, { method: "DELETE" }),

  getSite: () => request<SiteDto>("/admin/site"),
  updateSite: (dto: UpdateSiteDto) =>
    request<SiteDto>("/admin/site", { method: "PATCH", body: dto }),
  enrichBlueprint: (dto: { blueprintKey: string; businessDesc: string; lang?: string }) =>
    request<{ copyLocalized: boolean; heroImaged: boolean }>("/admin/ai/enrich-blueprint", {
      method: "POST",
      body: dto,
    }),
  listBlueprints: () =>
    request<{ key: string; label: string; fit: string; modules: ModuleId[]; defaultSkin: SkinId; preview: BlockNode[] }[]>(
      "/admin/site/blueprints",
    ),
  listSkins: () =>
    request<
      {
        id: SkinId;
        label: string;
        tokens: { primary: string; bg: string };
        layout: { navLayout: string; heroLayout: string; cardLayout: string };
        variantFamily: Record<string, string>;
      }[]
    >("/admin/site/skins"),
  applyBlueprint: (key: string) =>
    request<{ applied: string; skin: string; pagesCreated: number; modules: ModuleId[] }>(
      `/admin/site/apply-blueprint/${encodeURIComponent(key)}`,
      { method: "POST" },
    ),
  applySkin: (skinId: string) =>
    request<{ skin: string; themeId: string }>(
      `/admin/site/apply-skin/${encodeURIComponent(skinId)}`,
      { method: "POST" },
    ),

  getThemes: () => request<ThemeConfigDto[]>("/admin/themes"),
  createTheme: (dto: UpsertThemeConfigDto) =>
    request<ThemeConfigDto>("/admin/themes", { method: "POST", body: dto }),
  updateTheme: (id: string, dto: Partial<UpsertThemeConfigDto>) =>
    request<ThemeConfigDto>(`/admin/themes/${id}`, { method: "PATCH", body: dto }),

  // 租户「选模板」入口: 租户层只读列表(Bearer JWT + X-Tenant-Slug, VIEWER+),
  // 只返回 isPublished=true 的 TemplateDto[]。平台守卫 /platform/templates 租户 token 会 403。
  getTemplates: () => request<TemplateDto[]>("/admin/templates"),

  getRuntimeConfig: (tenantSlug?: string) =>
    publicGet<SiteRuntimeConfig>("/site/runtime-config", tenantSlug),

  // ---- products ----
  // 便捷:取数组(取首页 100 条,供仪表盘/选择器等;列表 UI 用 listProducts 带筛选分页)。
  getProducts: () =>
    request<PublicList<ProductDto>>("/admin/products?pageSize=100").then((r) => r.items),
  listProducts: (query: ProductListQuery = {}) =>
    request<PublicList<ProductDto>>(`/admin/products${toQuery(query as Record<string, unknown>)}`),
  createProduct: (dto: UpsertProductDto) =>
    request<ProductDto>("/admin/products", { method: "POST", body: dto }),
  updateProduct: (id: string, dto: UpsertProductDto) =>
    request<ProductDto>(`/admin/products/${id}`, { method: "PATCH", body: dto }),
  setProductStatus: (id: string, dto: SetProductStatusDto) =>
    request<ProductDto>(`/admin/products/${id}/status`, { method: "PATCH", body: dto }),
  setProductTranslations: (id: string, dto: SetTranslationsDto) =>
    request<ProductDto>(`/admin/products/${id}/translations`, { method: "PATCH", body: dto }),
  deleteProduct: (id: string) =>
    request<{ id: string }>(`/admin/products/${id}`, { method: "DELETE" }),
  restoreProduct: (id: string) =>
    request<ProductDto>(`/admin/products/${id}/restore`, { method: "POST" }),
  purgeProduct: (id: string) =>
    request<{ id: string }>(`/admin/products/${id}/purge`, { method: "DELETE" }),

  // ---- categories ----
  getCategories: () => request<CategoryDto[]>("/admin/categories"),
  createCategory: (dto: UpsertCategoryDto) =>
    request<CategoryDto>("/admin/categories", { method: "POST", body: dto }),
  updateCategory: (id: string, dto: UpsertCategoryDto) =>
    request<CategoryDto>(`/admin/categories/${id}`, { method: "PATCH", body: dto }),
  deleteCategory: (id: string) =>
    request<{ id: string }>(`/admin/categories/${id}`, { method: "DELETE" }),

  // ---- brands ----
  getBrands: () => request<BrandDto[]>("/admin/brands"),
  createBrand: (dto: UpsertBrandDto) =>
    request<BrandDto>("/admin/brands", { method: "POST", body: dto }),
  updateBrand: (id: string, dto: UpsertBrandDto) =>
    request<BrandDto>(`/admin/brands/${id}`, { method: "PATCH", body: dto }),
  deleteBrand: (id: string) =>
    request<{ id: string }>(`/admin/brands/${id}`, { method: "DELETE" }),

  // ---- quotes / orders ----
  getQuotes: () => request<QuoteDto[]>("/admin/quotes"),
  priceQuote: (id: string, dto: QuotePricingDto) =>
    request<QuoteDto>(`/admin/quotes/${id}/price`, { method: "POST", body: dto }),
  quoteToOrder: (id: string) =>
    request<OrderDto>(`/admin/quotes/${id}/to-order`, { method: "POST" }),
  getOrders: () => request<OrderDto[]>("/admin/orders"),
  updateOrderStatus: (id: string, status: OrderStatus) =>
    request<OrderDto>(`/admin/orders/${id}`, { method: "PATCH", body: { status } }),

  // ---- posts ----
  getPosts: () =>
    request<PublicList<PostDto>>("/admin/posts?pageSize=100").then((r) => r.items),
  listPosts: (query: PostListQuery = {}) =>
    request<PublicList<PostDto>>(`/admin/posts${toQuery(query as Record<string, unknown>)}`),
  createPost: (dto: UpsertPostDto) =>
    request<PostDto>("/admin/posts", { method: "POST", body: dto }),
  updatePost: (id: string, dto: UpsertPostDto) =>
    request<PostDto>(`/admin/posts/${id}`, { method: "PATCH", body: dto }),
  setPostStatus: (id: string, dto: SetPostStatusDto) =>
    request<PostDto>(`/admin/posts/${id}/status`, { method: "PATCH", body: dto }),
  setPostTranslations: (id: string, dto: SetTranslationsDto) =>
    request<PostDto>(`/admin/posts/${id}/translations`, { method: "PATCH", body: dto }),
  deletePost: (id: string) =>
    request<{ id: string }>(`/admin/posts/${id}`, { method: "DELETE" }),
  restorePost: (id: string) =>
    request<PostDto>(`/admin/posts/${id}/restore`, { method: "POST" }),
  purgePost: (id: string) =>
    request<{ id: string }>(`/admin/posts/${id}/purge`, { method: "DELETE" }),

  // ---- post taxonomy ----
  getPostCategories: () => request<PostCategoryDto[]>("/admin/post-categories"),
  createPostCategory: (dto: { name: string; slug: string }) =>
    request<PostCategoryDto>("/admin/post-categories", { method: "POST", body: dto }),
  updatePostCategory: (id: string, dto: { name: string; slug: string }) =>
    request<PostCategoryDto>(`/admin/post-categories/${id}`, { method: "PATCH", body: dto }),
  deletePostCategory: (id: string) =>
    request<{ id: string }>(`/admin/post-categories/${id}`, { method: "DELETE" }),
  getTags: () => request<TagDto[]>("/admin/tags"),
  createTag: (dto: { name: string; slug: string }) =>
    request<TagDto>("/admin/tags", { method: "POST", body: dto }),

  // ---- pages (content.contract) ----
  getPages: () => request<PageDto[]>("/admin/pages"),
  getPage: (id: string) => request<PageDto>(`/admin/pages/${id}`),
  createPage: (dto: UpsertPageDto) =>
    request<PageDto>("/admin/pages", { method: "POST", body: dto }),
  updatePage: (id: string, dto: UpsertPageDto) =>
    request<PageDto>(`/admin/pages/${id}`, { method: "PATCH", body: dto }),
  setPageStatus: (id: string, dto: SetPageStatusDto) =>
    request<PageDto>(`/admin/pages/${id}/status`, { method: "PATCH", body: dto }),
  setPageTranslations: (id: string, dto: SetTranslationsDto) =>
    request<PageDto>(`/admin/pages/${id}/translations`, { method: "PATCH", body: dto }),

  // ---- 可复用自定义模板 · 平台库 (SUPER_ADMIN; platform token) ----
  getPlatformCustomTemplates: () =>
    request<CustomTemplateDto[]>("/platform/custom-templates", { platform: true }),
  getPlatformCustomTemplate: (id: string) =>
    request<CustomTemplateDto>(`/platform/custom-templates/${id}`, { platform: true }),
  createPlatformCustomTemplate: (dto: UpsertCustomTemplateDto) =>
    request<CustomTemplateDto>("/platform/custom-templates", { method: "POST", body: dto, platform: true }),
  updatePlatformCustomTemplate: (id: string, dto: UpsertCustomTemplateDto) =>
    request<CustomTemplateDto>(`/platform/custom-templates/${id}`, { method: "PATCH", body: dto, platform: true }),
  setPlatformCustomTemplatePublish: (id: string, dto: SetCustomTemplatePublishDto) =>
    request<CustomTemplateDto>(`/platform/custom-templates/${id}/publish`, { method: "PATCH", body: dto, platform: true }),
  deletePlatformCustomTemplate: (id: string) =>
    requestVoid(`/platform/custom-templates/${id}`, { method: "DELETE", platform: true }),
  // ---- 租户 picker (ADMIN+, X-Tenant-Slug): 仅已发布 ----
  getCustomTemplates: () =>
    request<PublishedCustomTemplateItem[]>("/admin/custom-templates"),

  // ---- forms (content.contract) ----
  getForms: () => request<FormDto[]>("/admin/forms"),
  getForm: (id: string) => request<FormDto>(`/admin/forms/${id}`),
  createForm: (dto: UpsertFormDto) =>
    request<FormDto>("/admin/forms", { method: "POST", body: dto }),
  updateForm: (id: string, dto: UpsertFormDto) =>
    request<FormDto>(`/admin/forms/${id}`, { method: "PATCH", body: dto }),
  getFormSubmissions: (id: string) =>
    request<FormSubmissionDto[]>(`/admin/forms/${id}/submissions`),

  // ---- unified SEO ----
  attachSeo: (dto: AttachSeoDto) =>
    request<SeoMetaDto>("/admin/seo/attach", { method: "POST", body: dto }),

  // ---- media ----
  getMedia: () => request<MediaAssetDto[]>("/admin/media"),
  uploadMedia: (file: File, alt?: string) => {
    const form = new FormData();
    form.append("file", file);
    if (alt) form.append("alt", alt);
    return upload<MediaAssetDto>("/admin/media", form);
  },
  updateMedia: (id: string, dto: Partial<CreateMediaDto>) =>
    request<MediaAssetDto>(`/admin/media/${id}`, { method: "PATCH", body: dto }),

  // ---- public storefront READ (no Authorization; X-Tenant-Slug only) ----
  getPublicProducts: (q = {}) =>
    publicGet<PublicList<ProductDto>>(`/site/products${listQuery(q)}`, q.tenantSlug),
  getPublicProduct: (slug: string, tenantSlug?: string, lang?: string) =>
    publicGet<PublicProductDetail>(
      `/site/products/${encodeURIComponent(slug)}${langQuery(lang)}`,
      tenantSlug,
    ),
  getPublicCategories: (tenantSlug?: string) =>
    publicGet<CategoryDto[]>("/site/categories", tenantSlug),
  getPublicPosts: (q = {}) =>
    publicGet<PublicList<PublicPostListItem>>(`/site/posts${listQuery(q)}`, q.tenantSlug),
  getPublicPost: (slug: string, tenantSlug?: string, lang?: string) =>
    publicGet<PublicPostDetail>(
      `/site/posts/${encodeURIComponent(slug)}${langQuery(lang)}`,
      tenantSlug,
    ),

  // 公开页面读 (仅 PUBLISHED; 404 -> NotFoundError)
  getPublicPage: (slug: string, tenantSlug?: string, lang?: string) =>
    publicGet<PageDto>(
      `/site/pages/${encodeURIComponent(slug)}${langQuery(lang)}`,
      tenantSlug,
    ),
  // 公开表单定义读
  getPublicForm: (slug: string, tenantSlug?: string) =>
    publicGet<FormDto>(`/site/forms/${encodeURIComponent(slug)}`, tenantSlug),
  // 公开表单提交 (匿名 + X-Tenant-Slug; mirror createQuote)
  // clientIp:无 JS 原生表单走 web 服务端代理,不带它的话 API 看到的是 web 服务器的 IP,
  // 于是全平台所有租户的无 JS 提交共用同一个限流桶(20/min)—— 一个人刷满,其他人的询盘全被拒。
  submitForm: (slug: string, dto: SubmitFormDto, tenantSlug?: string, clientIp?: string) =>
    publicRequest<FormSubmissionDto>(`/site/forms/${encodeURIComponent(slug)}/submit`, {
      method: "POST",
      body: dto,
      tenantSlug,
      clientIp,
    }),

  createQuote: (dto: CreateQuoteDto, tenantSlug?: string) =>
    publicRequest<QuoteDto>("/site/quotes", {
      method: "POST",
      body: dto,
      tenantSlug,
    }),

  // ---- AI (EDITOR+, Bearer + X-Tenant-Slug; 402 -> InsufficientCreditsError) ----
  aiContent: (dto: AiGenerateContentDto) =>
    request<AiGenerateResult>("/admin/ai/content", { method: "POST", body: dto }),
  aiSeo: (dto: AiSeoMetaDto) =>
    request<AiSeoMetaResult>("/admin/ai/seo", { method: "POST", body: dto }),
  aiTopics: (dto: AiTopicDto) =>
    request<AiTopicResult>("/admin/ai/topics", { method: "POST", body: dto }),
  aiProductOptimize: (dto: AiProductOptimizeDto) =>
    request<AiProductOptimizeResult>("/admin/ai/product-optimize", { method: "POST", body: dto }),
  aiTranslate: (dto: AiTranslateDto) =>
    request<AiTranslateResult>("/admin/ai/translate", { method: "POST", body: dto }),
  aiGenerateSite: (dto: AiGenerateSiteDto) =>
    request<AiGenerateSiteResult>("/admin/ai/generate-site", { method: "POST", body: dto }),
  // 向导式整站生成 (ADMIN+, Bearer + X-Tenant-Slug; 402 -> InsufficientCreditsError)。
  siteBrief: (dto: AiSiteBriefRequestDto) =>
    request<AiSiteBriefDto>("/admin/ai/generate-site/brief", { method: "POST", body: dto }),
  siteProposals: (dto: AiSiteProposalsRequestDto) =>
    request<AiSiteProposalsDto>("/admin/ai/generate-site/proposals", { method: "POST", body: dto }),
  siteApply: (dto: AiSiteApplyRequestDto) =>
    request<AiGenerateSiteResult>("/admin/ai/generate-site/apply", { method: "POST", body: dto }),
  aiImage: (dto: AiImageDto) =>
    request<AiImageResult>("/admin/ai/image", { method: "POST", body: dto }),
  aiRestyle: (dto: AiRestyleBlocksDto) =>
    request<AiRestyleResult>("/admin/ai/design/restyle", { method: "POST", body: dto }),
  aiComposeField: (dto: AiComposeFieldDto) =>
    request<AiComposeFieldResult>("/admin/ai/design/field", { method: "POST", body: dto }),
  // 公开访客聊天: 无 Authorization, 仅 X-Tenant-Slug (mirror createQuote/publicGet)。
  aiChat: (dto: AiChatDto, tenantSlug?: string) =>
    publicRequest<AiChatResult>("/site/ai-chat", {
      method: "POST",
      body: dto,
      tenantSlug,
    }),
  aiBalance: () => request<AiBalanceDto>("/admin/ai/balance"),
  aiUsage: () => request<AiUsageDto[]>("/admin/ai/usage"),
  // 租户自助用量看板 (EDITOR+, Bearer + X-Tenant-Slug)
  getAiUsageSummary: () => request<AiUsageSummaryDto>("/admin/ai/usage-summary"),

  // ---- AI Agent 执行层 (ADMIN+, Bearer + X-Tenant-Slug) ----
  // tools: 可用工具目录; plan: 自然语言 -> 结构化计划 (消耗 agent 额度, 402 -> 友好提示);
  // execute: 用户确认后的动作集, 服务端二次校验后逐条执行 (不另扣额度)。
  agentTools: () => request<AgentToolDef[]>("/admin/ai/agent/tools"),
  agentPlan: (dto: AgentPlanRequestDto) =>
    request<AgentPlanDto>("/admin/ai/agent/plan", { method: "POST", body: dto }),
  agentExecute: (dto: AgentExecuteRequestDto) =>
    request<AgentExecuteResultDto>("/admin/ai/agent/execute", { method: "POST", body: dto }),

  // ---- 计量产品化 (EDITOR+/ADMIN+, Bearer + X-Tenant-Slug) ----
  getAiPricing: () => request<AiPricingDto>("/admin/ai/pricing"),
  createTopupRequest: (dto: CreateTopupRequestDto) =>
    request<TopupRequestDto>("/admin/ai/topup-requests", { method: "POST", body: dto }),
  listTopupRequests: () =>
    request<TopupRequestDto[]>("/admin/ai/topup-requests"),

  // ---- 平台充值申请审批 (SUPER_ADMIN/SALES/BILLING; platform token, no slug) ----
  platformListTopupRequests: (status?: TopupStatus) =>
    request<TopupRequestDto[]>(
      `/platform/topup-requests${status ? `?status=${status}` : ""}`,
      { platform: true },
    ),
  reviewTopupRequest: (id: string, dto: ReviewTopupDto) =>
    request<TopupRequestDto>(`/platform/topup-requests/${id}/review`, {
      method: "POST",
      body: dto,
      platform: true,
    }),

  // ---- 引导注册 / 开通申请 ----
  createSignupApplication: (dto: CreateSignupApplicationDto) =>
    anonymousPost<SignupApplicationReceipt>("/public/signup-applications", dto),
  listSignupApplications: (status?: SignupApplicationStatus) =>
    request<SignupApplicationDto[]>(
      `/platform/signup-applications${status ? `?status=${status}` : ""}`,
      { platform: true },
    ),
  getSignupApplication: (id: string) =>
    request<SignupApplicationDto>(`/platform/signup-applications/${id}`, { platform: true }),
  updateSignupApplication: (id: string, dto: UpdateSignupApplicationDto) =>
    request<SignupApplicationDto>(`/platform/signup-applications/${id}`, {
      method: "PATCH",
      body: dto,
      platform: true,
    }),
  activateSignupApplication: (id: string, dto: ActivateSignupApplicationDto) =>
    request<SignupApplicationDto>(`/platform/signup-applications/${id}/activate`, {
      method: "POST",
      body: dto,
      platform: true,
    }),

  // ---- AI 充值 (platform token, no tenant scope) ----
  grantAiCredits: (tenantId: string, amount: number) =>
    request<AiBalanceDto>(`/platform/tenants/${tenantId}/ai-credits`, {
      method: "POST",
      body: { amount },
      platform: true,
    }),

  // ---- 平台用量/收入报表 (SUPER_ADMIN / BILLING; platform token, no slug) ----
  getPlatformAiReport: () =>
    request<PlatformAiReportDto>("/platform/ai-report", { platform: true }),

  // ---- 平台 API 配置 (SUPER_ADMIN; platform token, no slug) ----
  getAiConfig: () =>
    request<AppConfigDto>("/platform/ai-config", { platform: true }),
  updateAiConfig: (dto: UpdateAppConfigDto) =>
    request<AppConfigDto>("/platform/ai-config", {
      method: "POST",
      body: dto,
      platform: true,
    }),
  testAiProvider: (dto: TestProviderDto) =>
    request<TestProviderResult>("/platform/ai-config/test", {
      method: "POST",
      body: dto,
      platform: true,
    }),

  // ---- B2B 后台: 客户分组 (ADMIN+, Bearer 租户 token + X-Tenant-Slug) ----
  listCustomerGroups: () =>
    request<CustomerGroupDto[]>("/admin/customer-groups"),
  createCustomerGroup: (dto: UpsertCustomerGroupDto) =>
    request<CustomerGroupDto>("/admin/customer-groups", { method: "POST", body: dto }),
  updateCustomerGroup: (id: string, dto: UpsertCustomerGroupDto) =>
    request<CustomerGroupDto>(`/admin/customer-groups/${id}`, { method: "PATCH", body: dto }),
  deleteCustomerGroup: (id: string) =>
    requestVoid(`/admin/customer-groups/${id}`, { method: "DELETE" }),

  // ---- B2B 后台: 买家账号 (ADMIN+; 后台创建) ----
  listCustomers: () => request<CustomerDto[]>("/admin/customers"),
  createCustomer: (dto: CreateCustomerDto) =>
    request<CustomerDto>("/admin/customers", { method: "POST", body: dto }),
  updateCustomer: (id: string, dto: UpdateCustomerDto) =>
    request<CustomerDto>(`/admin/customers/${id}`, { method: "PATCH", body: dto }),
  eraseCustomer: (id: string) =>
    requestVoid(`/admin/customers/${id}`, { method: "DELETE" }),

  // ---- 合规: 数据导出 (OWNER) ----
  exportTenantData: () =>
    request<Record<string, unknown>>("/admin/compliance/export"),

  // ---- B2B 后台: 分组×变体 阶梯价 (ADMIN+) ----
  getVariantPriceTiers: (groupId: string, variantId: string) =>
    request<VariantPriceTiersDto>(
      `/admin/price-tiers?groupId=${encodeURIComponent(groupId)}&variantId=${encodeURIComponent(variantId)}`,
    ),
  setVariantPriceTiers: (dto: SetVariantPriceTiersDto) =>
    request<VariantPriceTiersDto>("/admin/price-tiers", { method: "PUT", body: dto }),
  getEffectivePrice: (variantId: string, qty: number, groupId: string) =>
    request<EffectivePriceDto>(
      `/admin/price-tiers/effective?variantId=${encodeURIComponent(variantId)}&qty=${qty}&groupId=${encodeURIComponent(groupId)}`,
    ),

  // ---- B2B 买家门户 (storefront; customer token + X-Tenant-Slug) ----
  customerLogin: (dto: CustomerLoginDto) =>
    customerRequest<CustomerSessionDto>("/site/customer/login", {
      method: "POST",
      body: dto,
      auth: false,
    }),
  customerMe: () =>
    customerRequest<CustomerSessionDto["customer"]>("/site/customer/me"),
  portalProducts: () =>
    customerRequest<PortalProductPriceDto[]>("/site/customer/products"),
  portalQuotes: () => customerRequest<PortalQuoteDto[]>("/site/customer/quotes"),
  portalQuote: (id: string) =>
    customerRequest<PortalQuoteDto>(`/site/customer/quotes/${encodeURIComponent(id)}`),
  createPortalQuote: (dto: CreatePortalQuoteDto) =>
    customerRequest<PortalQuoteDto>("/site/customer/quotes", { method: "POST", body: dto }),
  reorderPortalQuote: (id: string) =>
    customerRequest<PortalQuoteDto>(
      `/site/customer/quotes/${encodeURIComponent(id)}/reorder`,
      { method: "POST" },
    ),

  // ---- 增长: Search Console ----
  getInsightsStatus: () => request<GscConnectionDto>("/admin/insights/status"),
  connectInsights: () =>
    request<GscConnectionDto>("/admin/insights/connect", { method: "POST" }),
  getInsightsOverview: (params) =>
    request<GscOverviewDto>(`/admin/insights/overview${insightsQs(params)}`),
  listInsightQueries: (params) =>
    request<GscRowList<GscQueryRow>>(`/admin/insights/queries${insightsQs(params)}`),
  listInsightPages: (params) =>
    request<GscRowList<GscPageRow>>(`/admin/insights/pages${insightsQs(params)}`),
  listInsightOpportunities: (params) =>
    request<GscOpportunityRow[]>(`/admin/insights/opportunities${insightsQs(params)}`),

  // ---- 平台: GSC 账号池 ----
  listGscAccounts: () => request<GscAccountDto[]>("/platform/gsc-accounts"),
  createGscAccount: (dto: UpsertGscAccountDto) =>
    request<GscAccountDto>("/platform/gsc-accounts", { method: "POST", body: dto }),
  deleteGscAccount: (id: string) =>
    requestVoid(`/platform/gsc-accounts/${encodeURIComponent(id)}`, { method: "DELETE" }),

  // ---- 增长: 内容自动化 ----
  getContentAutomation: () => request<ContentAutomationDto>("/admin/content-automation"),
  updateContentAutomation: (dto: UpdateContentAutomationDto) =>
    request<ContentAutomationDto>("/admin/content-automation", { method: "PATCH", body: dto }),
  listTopics: (params) =>
    request<TopicListDto>(`/admin/content-automation/topics${insightsQs(params)}`),
  getTopic: (id: string) =>
    request<TopicReviewDto>(`/admin/content-automation/topics/${encodeURIComponent(id)}`),
  planTopics: (limit?: number) =>
    request<PlanTopicsResultDto>("/admin/content-automation/plan", {
      method: "POST",
      body: { limit },
    }),
  rejectTopic: (id: string) =>
    request<TopicCandidateDto>(
      `/admin/content-automation/topics/${encodeURIComponent(id)}/reject`,
      { method: "POST" },
    ),
  approveTopic: (id: string) =>
    request<TopicCandidateDto>(
      `/admin/content-automation/topics/${encodeURIComponent(id)}/approve`,
      { method: "POST" },
    ),

  // ---- 增长: 监测与提醒 ----
  getMonitor: () => request<GrowthMonitorDto>("/admin/monitor"),
  updateMonitor: (dto: UpdateGrowthMonitorDto) =>
    request<GrowthMonitorDto>("/admin/monitor", { method: "PATCH", body: dto }),
  listAlerts: (params) =>
    request<GrowthAlertListDto>(`/admin/monitor/alerts${insightsQs(params)}`),
  acknowledgeAlert: (id: string) =>
    request<GrowthAlertDto>(
      `/admin/monitor/alerts/${encodeURIComponent(id)}/acknowledge`,
      { method: "POST" },
    ),

  // ---- 增长: AI 引擎收录 ----
  getAeoOverview: () => request<AeoOverviewDto>("/admin/aeo"),
  getAeoConfig: () => request<AeoConfigDto>("/admin/aeo/config"),
  updateAeoConfig: (dto: UpdateAeoConfigDto) =>
    request<AeoConfigDto>("/admin/aeo/config", { method: "PATCH", body: dto }),
  listAeoQuestions: () => request<AeoQuestionDto[]>("/admin/aeo/questions"),
  addAeoQuestion: (text: string) =>
    request<AeoQuestionDto>("/admin/aeo/questions", { method: "POST", body: { text } }),
  deleteAeoQuestion: (id: string) =>
    requestVoid(`/admin/aeo/questions/${encodeURIComponent(id)}`, { method: "DELETE" }),
  suggestAeoQuestions: () =>
    request<SuggestAeoQuestionsResultDto>("/admin/aeo/questions/suggest", { method: "POST" }),
  runAeoProbe: () => request<{ queued: number }>("/admin/aeo/run", { method: "POST" }),

  // ---- 增长: 自动托管 ----
  getAutopilot: () => request<AutopilotStatusDto>("/admin/autopilot"),
  updateAutopilot: (dto: UpdateAutopilotDto) =>
    request<AutopilotStatusDto>("/admin/autopilot", { method: "PATCH", body: dto }),

  // ---- 增长: 周报 ----
  getGrowthDigest: () => request<GrowthDigestDto>("/admin/growth/digest"),
};
