import type { ApiClient, PublicListQuery } from "./client.types";
import { NotFoundError, InsufficientCreditsError } from "./real";
import { getUser } from "./session";
import type {
  AuthResult,
  MfaStatusDto,
  MfaSetupResult,
  MfaEnableResult,
  AuditEventDto,
  LeadOwnerRef,
  PortfolioItemDto,
  PublicPortfolioListItem,
  PublicPortfolioDetail,
  UpsertPortfolioItemDto,
  SetPortfolioStatusDto,
  PortfolioListQuery,
  PortfolioIndustryStat,
  LeadSource,
  LeadStage,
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
  TenantOwnerInfo,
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
  BrandDto,
  UpsertBrandDto,
  CategoryDto,
  UpsertCategoryDto,
  QuoteDto,
  QuotePricingDto,
  OrderDto,
  OrderStatus,
  PostDto,
  UpsertPostDto,
  SetPostStatusDto,
  PostListQuery,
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
  CreateQuoteDto,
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
  AiSiteProposal,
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
  FeatureUsageStat,
  AppConfigDto,
  UpdateAppConfigDto,
  TestProviderDto,
  TestProviderResult,
  AiProviderKeyStatus,
  AiPricingDto,
  AiFeatureRate,
  AiFeature,
  CreateTopupRequestDto,
  TopupRequestDto,
  TopupStatus,
  ReviewTopupDto,
  AgentToolDef,
  AgentActionDto,
  AgentPlanRequestDto,
  AgentPlanDto,
  AgentExecuteRequestDto,
  AgentActionResult,
  AgentExecuteResultDto,
  CustomerGroupDto,
  UpsertCustomerGroupDto,
  CustomerDto,
  CreateCustomerDto,
  UpdateCustomerDto,
  PriceTier,
  VariantPriceTiersDto,
  SetVariantPriceTiersDto,
  EffectivePriceDto,
  CustomerLoginDto,
  CustomerSessionDto,
  PortalProductPriceDto,
  PortalVariantPriceDto,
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
  TopicStatus,
  FactRefDto,
  GrowthAlertDto,
  GrowthAlertListQuery,
  GrowthAlertListDto,
  GrowthMonitorDto,
  UpdateGrowthMonitorDto,
  AeoEngine,
  AeoQuestionDto,
  AeoObservationDto,
  AeoOverviewDto,
  AeoConfigDto,
  UpdateAeoConfigDto,
  SuggestAeoQuestionsResultDto,
  AutopilotStatusDto,
  AutopilotStepDto,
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
import { LEAD_STAGES } from "./types";
import {
  getCustomerToken,
  getCustomer,
  setCustomerSession,
} from "./session";

// In-memory mock backend. Seed data mirrors the Commander seed spec so the UI
// behaves identically once NEXT_PUBLIC_USE_MOCK=0 points at backend A.
// State persists for the lifetime of the tab (module singleton).

const SEED_EMAIL = "owner@demo.com";
const SEED_PASSWORD = "demo1234";
const SEED_SLUG = "demo";

// Platform super-admin. Login returns an EMPTY memberships array -> the app
// routes this user to /platform.
//
// The password here is a mock-only placeholder and must NEVER mirror the real
// root .env PLATFORM_ADMIN_PASSWORD: this file is checked in, so mirroring it
// puts the live super-admin credential in the repo (and in every clone's git
// history) — which is exactly the leak the credential rotation is meant to end.
// Mock mode never talks to the API, so nothing outside this file needs to match.
const PLATFORM_EMAIL = "jan19870622@gmail.com";
const PLATFORM_PASSWORD = "mock-platform-admin";

const templates: TemplateDto[] = [
  {
    id: "tpl_b2b_classic",
    key: "b2b-classic",
    name: "B2B Classic",
    category: "b2b",
    isPublished: true,
    previewUrl: undefined,
    schemaJson: {
      colors: [
        { key: "primary", label: "Primary", default: "#2A4FDD" },
        { key: "bg", label: "Background", default: "#0F172A" },
      ],
      fonts: [{ key: "sans", label: "Body font", options: ["Inter", "Geist", "System"] }],
      radius: [{ key: "card", label: "Card radius", default: 14 }],
    },
  },
  {
    id: "tpl_shop_modern",
    key: "shop-modern",
    name: "Shop Modern",
    category: "shop",
    isPublished: true,
    previewUrl: undefined,
    schemaJson: {
      colors: [
        { key: "primary", label: "Primary", default: "#2A4FDD" },
        { key: "bg", label: "Background", default: "#0F172A" },
      ],
      fonts: [{ key: "sans", label: "Body font", options: ["Inter", "Geist", "System"] }],
      radius: [{ key: "card", label: "Card radius", default: 18 }],
    },
  },
];

const SEED_THEMES: ThemeConfigDto[] = [
  {
    id: "theme_cobalt_slate",
    name: "Cobalt on Dark Slate",
    templateKey: "b2b-classic",
    tokens: { primary: "#2A4FDD", bg: "#0F172A" },
    version: 1,
    isDefault: true,
  },
  {
    id: "theme_emerald_slate",
    name: "Emerald on Dark Slate",
    templateKey: "b2b-classic",
    tokens: { primary: "#10B981", bg: "#0F172A" },
    version: 1,
    isDefault: false,
  },
  {
    id: "theme_rose_light",
    name: "Rose on Porcelain",
    templateKey: "shop-modern",
    tokens: { primary: "#E11D48", bg: "#FAFAF9" },
    version: 1,
    isDefault: false,
  },
];

const SEED_SITE: SiteDto = {
  id: "site_demo",
  name: "Demo Co.",
  primaryDomain: undefined,
  templateId: "tpl_b2b_classic",
  activeThemeId: "theme_cobalt_slate",
  defaultLocale: "zh",
  locales: ["zh"],
};

// Persist the mutable mock state in localStorage so admin changes survive a hard
// navigation to /site (the real backend persists in the DB; this keeps the mock
// demo faithful). Cleared by clearSession on logout is NOT needed — keep it simple.
const STORE_KEY = "sb.mock.state";

function loadState(): { site: SiteDto; themes: ThemeConfigDto[] } {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through to seed */
    }
  }
  return { site: { ...SEED_SITE }, themes: SEED_THEMES.map((t) => ({ ...t })) };
}

function saveState() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORE_KEY, JSON.stringify({ site, themes }));
}

const loaded = loadState();
let themes: ThemeConfigDto[] = loaded.themes;
let site: SiteDto = loaded.site;

const delay = (ms = 220) => new Promise((r) => setTimeout(r, ms));

function templateKeyOf(templateId: string): { key: string; category: TemplateDto["category"] } {
  const t = templates.find((x) => x.id === templateId) ?? templates[0];
  return { key: t.key, category: t.category };
}

function activeTokens(): Record<string, string | number> {
  const theme = themes.find((t) => t.id === site.activeThemeId) ?? themes.find((t) => t.isDefault);
  return theme?.tokens ?? { primary: "#2A4FDD", bg: "#0F172A" };
}

// ---------------------------------------------------------------------------
// Business data mock (products / posts / quotes / orders / media / seo).
// Kept in its own localStorage key so it never collides with site/theme state.
// ---------------------------------------------------------------------------
const BIZ_KEY = "sb.mock.biz";
const rid = (p: string) => p + "_" + Math.random().toString(36).slice(2, 9);
const now = () => new Date().toISOString();

interface BizState {
  categories: CategoryDto[];
  brands: BrandDto[];
  products: ProductDto[];
  postCategories: PostCategoryDto[];
  tags: TagDto[];
  posts: PostDto[];
  quotes: QuoteDto[];
  orders: OrderDto[];
  media: MediaAssetDto[];
  seo: Record<string, SeoMetaDto>; // key = `${target}:${targetId}`
  pages: PageDto[];
  forms: FormDto[];
  submissions: FormSubmissionDto[];
  customTemplates: CustomTemplateDto[];
}

function seedBiz(): BizState {
  const catApparel: CategoryDto = { id: "cat_apparel", name: "服装", slug: "apparel" };
  const catAccessory: CategoryDto = { id: "cat_accessory", name: "配饰", slug: "accessory" };
  const pcGuide: PostCategoryDto = { id: "pc_guide", name: "采购指南", slug: "guides" };
  const pcNews: PostCategoryDto = { id: "pc_news", name: "行业资讯", slug: "news" };
  const tagOem: TagDto = { id: "tag_oem", name: "OEM", slug: "oem" };
  const tagMoq: TagDto = { id: "tag_moq", name: "小批量", slug: "low-moq" };

  const prodHoodie: ProductDto = {
    id: "prod_hoodie",
    title: "重磅纯棉连帽卫衣",
    slug: "heavyweight-hoodie",
    description: "380gsm 重磅纯棉，支持 LOGO 定制刺绣。",
    status: "PUBLISHED",
    type: "CUSTOM",
    categoryId: "cat_apparel",
    moq: 100,
    leadTime: "25-30 天",
    publishedAt: now(),
    images: [
      "/showcase/seed-hoodie-black.webp",
      "/showcase/seed-hoodie-navy.webp",
    ],
    // 后端 attrs 已支持 Unicode 文本(防原型污染/XSS 仍生效),中文属性值可直接用。
    variants: [
      { id: "v_hoodie_blk_m", sku: "HD-BLK-M", attrs: { 颜色: "黑", 尺码: "M" }, basePrice: "12.50" },
      { id: "v_hoodie_blk_l", sku: "HD-BLK-L", attrs: { 颜色: "黑", 尺码: "L" }, basePrice: "12.80" },
    ],
  };
  const prodTote: ProductDto = {
    id: "prod_tote",
    title: "帆布托特包",
    slug: "canvas-tote",
    description: "12oz 加厚帆布，丝印定制。",
    status: "DRAFT",
    type: "IN_STOCK",
    categoryId: "cat_accessory",
    moq: 200,
    leadTime: "15-20 天",
    images: ["/showcase/seed-canvas-tote.webp"],
    variants: [
      { id: "v_tote_nat", sku: "TT-NAT", attrs: { color: "natural" }, basePrice: "3.20" },
    ],
  };

  const postSourcing: PostDto = {
    id: "post_sourcing",
    title: "如何向中国工厂下小批量 OEM 订单",
    slug: "low-moq-oem-china",
    excerpt: "从打样到大货，一份给海外买家的实用清单。",
    coverImage: "/showcase/seed-oem-guide.webp",
    content: "# 小批量 OEM 指南\n\n选择支持低 MOQ 的工厂是关键……",
    status: "PUBLISHED",
    categoryIds: ["pc_guide"],
    tagIds: ["tag_oem", "tag_moq"],
    publishedAt: now(),
  };
  const postTrends: PostDto = {
    id: "post_trends",
    title: "2026 春夏面料趋势",
    slug: "2026-ss-fabric-trends",
    excerpt: "可持续与功能性面料持续走强。",
    content: "# 面料趋势\n\n再生聚酯纤维需求增长……",
    status: "DRAFT",
    categoryIds: ["pc_news"],
    tagIds: [],
  };

  const quotePending: QuoteDto = {
    id: "quote_acme",
    buyerName: "Acme Imports",
    buyerEmail: "buyer@acme.com",
    incoterm: "FOB",
    currency: "USD",
    status: "PENDING",
    items: [{ productId: "prod_hoodie", qty: 500, unitPrice: "0" }],
    createdAt: now(),
  };
  const quoteQuoted: QuoteDto = {
    id: "quote_globex",
    buyerName: "Globex Retail",
    buyerEmail: "po@globex.com",
    incoterm: "CIF",
    currency: "USD",
    status: "QUOTED",
    total: "6650.00",
    items: [{ productId: "prod_hoodie", qty: 500, unitPrice: "13.30" }],
    createdAt: now(),
  };

  const pageAbout: PageDto = {
    id: "page_about",
    title: "关于我们",
    slug: "about",
    content:
      "# 关于我们\n\n我们是一家专注外贸 OEM 的工厂，支持小批量定制。\n\n- 15 年生产经验\n- 支持 LOGO 定制\n- 全球发货",
    renderMode: "blocks",
    status: "PUBLISHED",
    publishedAt: now(),
  };
  const pageContact: PageDto = {
    id: "page_contact",
    title: "联系方式",
    slug: "contact",
    renderMode: "blocks",
    content: "# 联系方式\n\n邮箱：hello@demo.com\n\n欢迎留言询价。",
    status: "DRAFT",
  };

  const formContact: FormDto = {
    id: "form_contact",
    name: "联系表单",
    slug: "contact",
    fields: [
      { key: "name", label: "姓名", type: "text", required: true },
      { key: "email", label: "邮箱", type: "email", required: true },
      { key: "phone", label: "电话", type: "tel" },
      { key: "topic", label: "咨询类型", type: "select", options: ["产品定制", "批发报价", "其他"] },
      { key: "message", label: "留言", type: "textarea", required: true },
    ],
  };

  const submissionSeed: FormSubmissionDto = {
    id: "sub_seed",
    formId: "form_contact",
    data: { name: "李先生", email: "li@acme.com", topic: "批发报价", message: "想了解卫衣批发价" },
    createdAt: now(),
  };

  return {
    categories: [catApparel, catAccessory],
    brands: [
      { id: "brand_acme", name: "Acme", slug: "acme", description: "示例品牌" },
    ],
    products: [prodHoodie, prodTote],
    postCategories: [pcGuide, pcNews],
    tags: [tagOem, tagMoq],
    posts: [postSourcing, postTrends],
    quotes: [quotePending, quoteQuoted],
    orders: [],
    media: [
      {
        id: "media_logo",
        url: "/showcase/seed-oem-guide.webp",
        mimeType: "image/webp",
        width: 1536,
        height: 1024,
        alt: "示例产品图",
        size: 24800,
      },
    ],
    seo: {},
    pages: [pageAbout, pageContact],
    forms: [formContact],
    submissions: [submissionSeed],
    customTemplates: [],
  };
}

function loadBiz(): BizState {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(BIZ_KEY);
      // 合并 seed 默认: 老的持久化状态可能缺少后加的 pages/forms/submissions。
      if (raw) return { ...seedBiz(), ...JSON.parse(raw) };
    } catch {
      /* fall through to seed */
    }
  }
  return seedBiz();
}

let biz: BizState = loadBiz();

function saveBiz() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(BIZ_KEY, JSON.stringify(biz));
}

// ---------------------------------------------------------------------------
// Platform super-admin mock state: tenants list (incl. one SUSPENDED) so the
// /platform back-office is fully playable offline. Templates publish state is
// shared with the `templates` array above (mutated by setTemplatePublish).
// ---------------------------------------------------------------------------
const PLATFORM_KEY = "sb.mock.platform";

function seedTenants(): TenantListItem[] {
  return [
    {
      id: "tenant_demo",
      slug: "demo",
      name: "Demo Co.",
      status: "ACTIVE",
      plan: "pro",
      createdAt: new Date(Date.now() - 86400000 * 30).toISOString(),
      memberCount: 3,
      siteCount: 1,
    },
    {
      id: "tenant_acme",
      slug: "acme",
      name: "Acme Industrial",
      status: "TRIAL",
      plan: "free",
      createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
      memberCount: 1,
      siteCount: 1,
    },
    {
      id: "tenant_oldco",
      slug: "oldco",
      name: "OldCo (停用)",
      status: "SUSPENDED",
      plan: "lite",
      createdAt: new Date(Date.now() - 86400000 * 120).toISOString(),
      memberCount: 2,
      siteCount: 0,
    },
  ];
}

function loadTenants(): TenantListItem[] {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(PLATFORM_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through to seed */
    }
  }
  return seedTenants();
}

let tenants: TenantListItem[] = loadTenants();

function saveTenants() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(PLATFORM_KEY, JSON.stringify(tenants));
}

// 租户明细的额外字段(联系资料 + OWNER 账号),与 list 分开存,按 id 索引。
// list 只承载 TenantListItem 形状;详情/编辑读写这里。
const TENANT_EXTRA_KEY = "sb.mock.tenantExtra";

interface TenantExtra {
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  aiCredits: number;
  owners: TenantOwnerInfo[];
}

function seedTenantExtra(): Record<string, TenantExtra> {
  return {
    tenant_demo: {
      contactName: "张三",
      contactPhone: "13800138000",
      contactEmail: "ops@demo.com",
      aiCredits: 1200,
      owners: [
        { email: "owner@demo.com", name: "Demo Owner", role: "OWNER" },
        { email: "admin@demo.com", name: "Demo Admin", role: "ADMIN" },
      ],
    },
    tenant_acme: {
      contactName: "李四",
      contactPhone: "13900139000",
      contactEmail: "contact@acme.com",
      aiCredits: 50,
      owners: [{ email: "owner@acme.com", name: "Acme Owner", role: "OWNER" }],
    },
    tenant_oldco: {
      contactName: undefined,
      contactPhone: undefined,
      contactEmail: undefined,
      aiCredits: 0,
      owners: [{ email: "owner@oldco.com", role: "OWNER" }],
    },
  };
}

function loadTenantExtra(): Record<string, TenantExtra> {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(TENANT_EXTRA_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through to seed */
    }
  }
  return seedTenantExtra();
}

let tenantExtra: Record<string, TenantExtra> = loadTenantExtra();

function saveTenantExtra() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TENANT_EXTRA_KEY, JSON.stringify(tenantExtra));
}

// ---------------------------------------------------------------------------
// Platform staff accounts (SUPER_ADMIN manages these). Seeded with the root
// super-admin + one example SALES so /platform/staff is playable offline and
// a SALES login can be exercised against the mock.
// ---------------------------------------------------------------------------
const STAFF_KEY = "sb.mock.staff";

// Demo SALES credentials (mock-only). The real API has its own accounts.
const SALES_EMAIL = "sales@demo.com";
const SALES_PASSWORD = "salespass99";

function seedStaff(): PlatformAdminDto[] {
  return [
    {
      id: "padmin_root",
      email: PLATFORM_EMAIL,
      name: "Platform Admin",
      role: "SUPER_ADMIN",
      createdAt: new Date(Date.now() - 86400000 * 90).toISOString(),
    },
    {
      id: "padmin_sales",
      email: SALES_EMAIL,
      name: "示例销售",
      role: "SALES",
      createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
    },
  ];
}

function loadStaff(): PlatformAdminDto[] {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(STAFF_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through to seed */
    }
  }
  return seedStaff();
}

let staff: PlatformAdminDto[] = loadStaff();
let resellers: ResellerDto[] = [];
const mockPlans: PlanDefinitionDto[] = [
  { key: "free", name: "Free", currency: "USD", monthlyPriceCents: 0, entitlements: { members: 1, customDomains: 0, products: 25, pages: 10, forms: 1, publicAi: false } },
  { key: "starter", name: "Starter", currency: "USD", monthlyPriceCents: 280, entitlements: { members: 3, customDomains: 1, products: 200, pages: 30, forms: 5, publicAi: false } },
  { key: "pro", name: "Pro", currency: "USD", monthlyPriceCents: 562, entitlements: { members: 10, customDomains: 3, products: 1000, pages: 100, forms: 20, publicAi: true } },
  { key: "enterprise", name: "Enterprise", currency: "USD", monthlyPriceCents: 1407, entitlements: { members: -1, customDomains: -1, products: -1, pages: -1, forms: -1, publicAi: true } },
];
const mockSubscriptionState = new Map<string, { status: SubscriptionDto["status"]; version: number }>();

function mockSubscription(tenant: TenantListItem): SubscriptionDto {
  const plan = mockPlans.find((item) => item.key === tenant.plan) ?? mockPlans[0];
  const state = mockSubscriptionState.get(tenant.id) ?? { status: "ACTIVE" as const, version: 1 };
  return {
    id: `sub-${tenant.id}`,
    tenantId: tenant.id,
    planKey: plan.key,
    status: state.status,
    entitlements: { ...plan.entitlements },
    usage: { members: tenant.memberCount, customDomains: 0, products: 0, pages: 0, forms: 0 },
    overLimit: tenant.memberCount > plan.entitlements.members && plan.entitlements.members >= 0 ? ["members"] : [],
    currentPeriodStart: tenant.createdAt,
    cancelAtPeriodEnd: false,
    version: state.version,
    updatedAt: now(),
  };
}

function saveStaff() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STAFF_KEY, JSON.stringify(staff));
}

// Platform-account password overrides keyed by lowercased email. Empty by default
// (logins fall back to the PLATFORM_PASSWORD/SALES_PASSWORD constants); a staff
// reset or a self-change writes here so the new password takes effect in the mock.
const PLATFORM_PW_KEY = "sb.mock.platformpw";

function loadPlatformPw(): Record<string, string> {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(PLATFORM_PW_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through */
    }
  }
  return {};
}

let platformPw: Record<string, string> = loadPlatformPw();

function savePlatformPw() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(PLATFORM_PW_KEY, JSON.stringify(platformPw));
}

// Current logged-in principal, read from the session store (mock has no server).
function currentSessionEmail(): string | null {
  return getUser()?.email ?? null;
}
function currentSessionUserId(): string | null {
  return getUser()?.id ?? null;
}

// ---------------------------------------------------------------------------
// Tenant members (OWNER manages these). Seeded for the `demo` tenant so
// /admin/members is playable offline. Passwords live in a parallel map so the
// mock can model "invite with initial password -> that member can log in" and
// password resets, without leaking creds into MemberDto.
// ---------------------------------------------------------------------------
const MEMBERS_KEY = "sb.mock.members";

function seedMembers(): MemberDto[] {
  return [
    { membershipId: "mem_owner", userId: "user_owner", email: SEED_EMAIL, name: "Demo Owner", role: "OWNER" },
    { membershipId: "mem_editor", userId: "user_editor", email: "editor@demo.com", name: "示例编辑", role: "EDITOR" },
    { membershipId: "mem_viewer", userId: "user_viewer", email: "viewer@demo.com", name: "示例访客", role: "VIEWER" },
  ];
}

function loadMembers(): MemberDto[] {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(MEMBERS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through to seed */
    }
  }
  return seedMembers();
}

let members: MemberDto[] = loadMembers();

function saveMembers() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MEMBERS_KEY, JSON.stringify(members));
}

// membershipId -> password. Seeded so the seed OWNER keeps demo1234. Invites add
// an entry; resets overwrite it. Self-change-password mutates by email below.
const MEMBER_PW_KEY = "sb.mock.memberpw";

function seedMemberPw(): Record<string, string> {
  return { mem_owner: SEED_PASSWORD, mem_editor: "editor1234", mem_viewer: "viewer1234" };
}

function loadMemberPw(): Record<string, string> {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(MEMBER_PW_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through */
    }
  }
  return seedMemberPw();
}

let memberPw: Record<string, string> = loadMemberPw();

function saveMemberPw() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MEMBER_PW_KEY, JSON.stringify(memberPw));
}

// ---------------------------------------------------------------------------
// Custom domains (ADMIN+ manages these). Seeded with one ACTIVE domain so
// /admin/domains is playable offline. addDomain returns PENDING + an example
// cnameTarget; refreshDomain flips PENDING->ACTIVE on the SECOND refresh so the
// demo can show the full provisioning flow (and ssl pending_validation->active).
// ---------------------------------------------------------------------------
const DOMAINS_KEY = "sb.mock.domains";

// Mock CF fallback origin clients CNAME to. Real backend returns the tenant's
// actual CF custom-hostname target.
const MOCK_CNAME_TARGET = "ssl.example.com";

// Cheap FQDN check mirroring the page-level guard; the real backend validates too.
function isFqdn(host: string): boolean {
  return /^(?=.{1,253}$)(?!-)([a-z0-9-]{1,63})(\.[a-z0-9-]{1,63})+$/i.test(host) && !host.endsWith("-");
}

function seedDomains(): DomainDto[] {
  return [
    {
      id: "dom_seed",
      hostname: "shop.demo.com",
      status: "ACTIVE",
      // 已生效的域名不再需要客户做任何事。
      certReady: true,
      records: [],
      isApex: false,
      cnameTarget: MOCK_CNAME_TARGET,
      sslStatus: "active",
      createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    },
  ];
}

function loadDomains(): DomainDto[] {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(DOMAINS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through to seed */
    }
  }
  return seedDomains();
}

let domains: DomainDto[] = loadDomains();

function saveDomains() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(DOMAINS_KEY, JSON.stringify(domains));
}

// Rough mock pricing: total = Σ(qty * unitPrice) + flat freight estimate per order.
function computeQuoteTotal(items: { qty: number; unitPrice: string }[], incoterm: string): string {
  const goods = items.reduce((sum, it) => sum + it.qty * Number(it.unitPrice || "0"), 0);
  // CIF/DDP carry extra freight+insurance vs FOB — keep it simple but visible.
  const surcharge = incoterm === "CIF" ? 0.06 : incoterm === "DDP" ? 0.12 : 0;
  return (goods * (1 + surcharge)).toFixed(2);
}

// ---------------------------------------------------------------------------
// B2B 采购门户 mock (Phase4-④): 客户分组 + 买家账号 + 分组×变体阶梯价 + 门户报价。
// 阶梯解析镜像后端: qty -> 取 minQty<=qty 中最大 minQty 那档价;无匹配回退 basePrice。
// MOQ = 该 (group,variant) 最小 minQty(无阶梯则用 product.moq / 1)。
// 买家会话用独立 customer token (setCustomerSession),与租户/平台 token 互不串。
// ---------------------------------------------------------------------------
const B2B_KEY = "sb.mock.b2b";

// 阶梯价 key: `${groupId}:${variantId}` -> 升序阶梯。
interface B2BState {
  groups: CustomerGroupDto[];
  customers: CustomerDto[];
  customerPw: Record<string, string>;   // customerId -> password
  tiers: Record<string, PriceTier[]>;   // `${groupId}:${variantId}` -> tiers (升序)
  quotes: PortalQuoteDto[];             // 门户报价/订单
  quoteOwner: Record<string, string>;   // quoteId -> customerId (本买家隔离)
}

const tierKey = (groupId: string, variantId: string) => `${groupId}:${variantId}`;

function seedB2B(): B2BState {
  const gWholesale: CustomerGroupDto = {
    id: "grp_wholesale",
    name: "批发客户",
    slug: "wholesale",
    note: "走量批发，享阶梯折扣",
    customerCount: 1,
  };
  const gVip: CustomerGroupDto = {
    id: "grp_vip",
    name: "VIP 大客户",
    slug: "vip",
    note: "长期合作，最优价",
    customerCount: 0,
  };
  const custAcme: CustomerDto = {
    id: "cust_acme",
    email: "buyer@acme.com",
    name: "Acme 采购部",
    groupId: "grp_wholesale",
    groupName: "批发客户",
    status: "ACTIVE",
    createdAt: now(),
  };
  // 阶梯价: 批发组对 hoodie 两个变体设阶梯 (basePrice 12.50 / 12.80)。
  const tiers: Record<string, PriceTier[]> = {
    [tierKey("grp_wholesale", "v_hoodie_blk_m")]: [
      { minQty: 100, price: "11.80" },
      { minQty: 500, price: "11.20" },
      { minQty: 1000, price: "10.50" },
    ],
    [tierKey("grp_wholesale", "v_hoodie_blk_l")]: [
      { minQty: 100, price: "12.00" },
      { minQty: 500, price: "11.40" },
    ],
  };
  return {
    groups: [gWholesale, gVip],
    customers: [custAcme],
    customerPw: { cust_acme: "buyer1234" },
    tiers,
    quotes: [],
    quoteOwner: {},
  };
}

function loadB2B(): B2BState {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(B2B_KEY);
      if (raw) return { ...seedB2B(), ...JSON.parse(raw) };
    } catch {
      /* fall through to seed */
    }
  }
  return seedB2B();
}

let b2b: B2BState = loadB2B();

function saveB2B() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(B2B_KEY, JSON.stringify(b2b));
}

// 维护 group.customerCount(每次买家增删改组后调一次)。
function recountGroups() {
  for (const g of b2b.groups) {
    g.customerCount = b2b.customers.filter((c) => c.groupId === g.id).length;
  }
}

// slug 校验: ^[a-z0-9-]{1,80}$。
function assertGroupSlug(slug: string) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) {
    throw new Error("slug 只能含小写字母/数字/连字符，1-80 位");
  }
}

// 找变体所属产品(用于 basePrice/moq 回退)。
function findVariant(variantId: string): { product: ProductDto; variant: ProductVariantDtoLike } | null {
  for (const p of biz.products) {
    const v = p.variants.find((x) => x.id === variantId);
    if (v) return { product: p, variant: v };
  }
  return null;
}
type ProductVariantDtoLike = ProductDto["variants"][number];

// 阶梯解析: 升序阶梯里取 minQty<=qty 的最大 minQty 那档;无匹配 -> basePrice。
function resolveTierPrice(
  tiers: PriceTier[],
  qty: number,
  basePrice: string,
): { unitPrice: string; tierApplied?: PriceTier } {
  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty);
  let chosen: PriceTier | undefined;
  for (const t of sorted) {
    if (t.minQty <= qty) chosen = t;
  }
  return chosen ? { unitPrice: chosen.price, tierApplied: chosen } : { unitPrice: basePrice };
}

// MOQ = 该 (group,variant) 阶梯最小 minQty;无阶梯则 product.moq / 1。
function moqFor(tiers: PriceTier[], productMoq?: number): number {
  if (tiers.length) return Math.min(...tiers.map((t) => t.minQty));
  return productMoq && productMoq > 0 ? productMoq : 1;
}

// 当前登录买家(读独立 customer 会话);未登录 -> null。
function currentCustomer(): CustomerDto | null {
  if (!getCustomerToken()) return null;
  const stored = getCustomer();
  if (!stored) return null;
  return b2b.customers.find((c) => c.id === stored.id) ?? null;
}

function requireCustomer(): CustomerDto {
  const c = currentCustomer();
  if (!c) throw new Error("请先登录买家门户");
  if (c.status !== "ACTIVE") throw new Error("账号已停用，请联系供应商");
  return c;
}

// ---------------------------------------------------------------------------
// AI mock: a per-tenant credit balance + a small usage log. The tenant-scoped
// AI calls deduct a fixed cost and throw InsufficientCreditsError (mirrors 402)
// when the balance can't cover the call — so the 402 UX is playable offline.
// Platform grantAiCredits adds to the SAME store so the充值 flow shows the
// balance climb. Set the seed to 5 so a couple of calls drains it quickly.
// ---------------------------------------------------------------------------
const AI_KEY = "sb.mock.ai";
const AI_CALL_COST = 2; // credits per AI call in the mock
const AI_LOW_CREDITS = 20; // 低额度告警阈值 (mock 镜像后端 lowCredits 语义)

interface AiState {
  credits: number; // current tenant balance
  usage: AiUsageDto[]; // newest-first, capped at 50
}

function loadAi(): AiState {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(AI_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through */
    }
  }
  return { credits: 5, usage: [] };
}

let ai: AiState = loadAi();

function saveAi() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(AI_KEY, JSON.stringify(ai));
}

// Deduct cost + record a usage row, or throw 402 if the balance is too low.
function aiCharge(feature: string): void {
  if (ai.credits < AI_CALL_COST) {
    throw new InsufficientCreditsError("AI 额度不足");
  }
  ai.credits -= AI_CALL_COST;
  const row: AiUsageDto = {
    id: rid("aiu"),
    feature,
    model: "mock-gemini",
    tokensIn: 120 + Math.floor(Math.random() * 200),
    tokensOut: 200 + Math.floor(Math.random() * 400),
    creditsConsumed: AI_CALL_COST,
    createdAt: now(),
  };
  ai.usage = [row, ...ai.usage].slice(0, 50);
  saveAi();
}

// ---------------------------------------------------------------------------
// Platform AI config mock (SUPER_ADMIN). Mirrors the real backend's DB>env model:
//   - DB keys live in `dbKeys` (plaintext, mock-only); presence => source 'db'.
//   - `envKeys` simulates keys configured via root .env (read-only); they show as
//     source 'env' UNTIL a DB key overrides. Seeded: gemini has an env key
//     (masked ...GsF4) to match the real local backend.
//   - GET returns ONLY masks (末4位); the real API never returns plaintext.
//   - update semantics: 省略=不动; 非空=写 DB; 空串=清除 DB key(回退 env)。
//     creditsPer1kTokens=0 清除回退默认。
// ---------------------------------------------------------------------------
const AICFG_KEY = "sb.mock.aiconfig";
type ProviderId = "claude" | "openai" | "gemini";
const DEFAULT_CREDITS_PER_1K = 1; // backend fallback when DB value is cleared

interface AiCfgState {
  defaultProvider: ProviderId;
  dbKeys: Partial<Record<ProviderId, string>>; // plaintext (mock-only)
  models: Partial<Record<ProviderId, string>>;
  creditsPer1kTokens: number;
}

// env-configured keys (read-only, no override). gemini matches the real backend.
const ENV_KEYS: Partial<Record<ProviderId, string>> = {
  gemini: "AIzaSyA-mock-env-gemini-key-ending-GsF4",
};

function seedAiCfg(): AiCfgState {
  return {
    defaultProvider: "gemini",
    dbKeys: {},
    models: {},
    creditsPer1kTokens: DEFAULT_CREDITS_PER_1K,
  };
}

function loadAiCfg(): AiCfgState {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(AICFG_KEY);
      if (raw) return { ...seedAiCfg(), ...JSON.parse(raw) };
    } catch {
      /* fall through */
    }
  }
  return seedAiCfg();
}

let aicfg: AiCfgState = loadAiCfg();

function saveAiCfg() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(AICFG_KEY, JSON.stringify(aicfg));
}

function mask(key: string): string {
  return "..." + key.slice(-4);
}

function keyStatus(p: ProviderId): AiProviderKeyStatus {
  const db = aicfg.dbKeys[p];
  if (db) return { configured: true, source: "db", masked: mask(db) };
  const env = ENV_KEYS[p];
  if (env) return { configured: true, source: "env", masked: mask(env) };
  return { configured: false, source: "none" };
}

// Resolve the effective key for a test (new key passed in, else stored DB, else env).
function effectiveKey(p: ProviderId, override?: string): string | undefined {
  if (override && override.trim()) return override.trim();
  return aicfg.dbKeys[p] ?? ENV_KEYS[p];
}

// ---------------------------------------------------------------------------
// 计量产品化 mock: 费率透明 (镜像后端 pricing.ts 口径) + 自助充值申请闭环。
//   - 费率: 8 功能各按 token/image 模式估算 estCreditsPerCall, cheap=1/quality=3。
//     token 类公式 = ceil(typicalTokens/1000 * creditsPer1kTokens * multiplier)。
//   - 充值申请: 租户提交 PENDING -> 平台审批; 批准时 grantAiCredits 加余额 (复用 ai 状态)。
// ---------------------------------------------------------------------------
const CREDITS_PER_IMAGE = 20; // 镜像后端 DEFAULT_CREDITS_PER_IMAGE

// 各功能档位 (镜像后端 feature-tier.ts: 长文/整站/优化走 quality, 其余 cheap)。
const TIER_BY_FEATURE: Record<AiFeature, "cheap" | "quality"> = {
  content: "quality",
  seo: "cheap",
  topic: "cheap",
  product_opt: "quality",
  translate: "cheap",
  site_gen: "quality",
  image: "cheap",
  chat: "cheap",
  agent: "quality",
  article: "quality",
};

const FEATURE_LABEL_RATE: Record<AiFeature, string> = {
  content: "内容生成",
  seo: "SEO Meta 生成",
  topic: "文章选题",
  product_opt: "产品页优化",
  translate: "多语言翻译",
  site_gen: "AI 整站生成",
  image: "AI 生图",
  chat: "询价客服",
  agent: "AI 助手",
  article: "自动化文章",
};

// 代表性单次「典型用量」(in+out tokens), 仅用于 estCreditsPerCall 估算展示。
const TYPICAL_TOKENS: Record<Exclude<AiFeature, "image">, number> = {
  content: 1600,
  seo: 500,
  topic: 700,
  product_opt: 1300,
  translate: 900,
  site_gen: 6000,
  chat: 600,
  agent: 1800,
  article: 5000,
};

const MOCK_PACKAGES = [
  { id: "starter", label: "入门包", credits: 5000, refPriceRmb: 99 },
  { id: "pro", label: "专业包", credits: 20000, refPriceRmb: 349 },
  { id: "scale", label: "规模包", credits: 100000, refPriceRmb: 1499 },
];

const ALL_FEATURES: AiFeature[] = [
  "content",
  "seo",
  "topic",
  "product_opt",
  "translate",
  "site_gen",
  "image",
  "chat",
];

function buildPricing(): AiPricingDto {
  const creditsPer1kTokens = aicfg.creditsPer1kTokens;
  const features: AiFeatureRate[] = ALL_FEATURES.map((feature) => {
    const tier = TIER_BY_FEATURE[feature];
    const multiplier = tier === "quality" ? 3 : 1;
    if (feature === "image") {
      return {
        feature,
        label: FEATURE_LABEL_RATE[feature],
        tier,
        multiplier,
        mode: "image",
        estCreditsPerCall: CREDITS_PER_IMAGE,
      };
    }
    const typical = TYPICAL_TOKENS[feature];
    const estCreditsPerCall = Math.max(
      0,
      Math.ceil((typical / 1000) * creditsPer1kTokens * multiplier),
    );
    return {
      feature,
      label: FEATURE_LABEL_RATE[feature],
      tier,
      multiplier,
      mode: "token",
      estCreditsPerCall,
    };
  });
  return {
    creditsPer1kTokens,
    creditsPerImage: CREDITS_PER_IMAGE,
    balance: ai.credits,
    features,
    packages: MOCK_PACKAGES.map((p) => ({ ...p })),
  };
}

// ---------------------------------------------------------------------------
// AI Agent 执行层 mock。真后端用 LLM 把自然语言转成结构化计划; 这里用规则解析
// 几类可演示的指令(打折 / 上下架 / 建促销页), 产出 actions 让前端走「确认 → 执行」
// 的安全闭环。execute 在 mock 内真的改 biz 数据并返回逐条结果。
// ---------------------------------------------------------------------------
const AGENT_TOOLS: AgentToolDef[] = [
  { name: "list_products", label: "查询产品", mutating: false },
  { name: "set_product_price", label: "调整产品价格", mutating: true },
  { name: "set_product_status", label: "上架 / 下架产品", mutating: true },
  { name: "create_page", label: "新建页面", mutating: true },
];

// 把价格字符串按折扣率换算(8折 = ×0.8), 保留两位小数。
function applyDiscount(price: string, rate: number): string {
  const v = Number(price || "0");
  if (!Number.isFinite(v)) return price;
  return (v * rate).toFixed(2);
}

// 从指令里抽折扣率: 「打8折」「8折」「打八折」-> 0.8; 「打85折」-> 0.85。无 -> null。
function parseDiscountRate(msg: string): number | null {
  const cnNum: Record<string, string> = {
    零: "0", 一: "1", 二: "2", 两: "2", 三: "3", 四: "4",
    五: "5", 六: "6", 七: "7", 八: "8", 九: "9",
  };
  const normalized = msg.replace(/[零一二两三四五六七八九]/g, (c) => cnNum[c] ?? c);
  const m = normalized.match(/打？\s*(\d{1,2})\s*折/);
  if (!m) return null;
  const digits = m[1];
  // 「85折」=0.85; 「8折」=0.8。
  const rate = digits.length >= 2 ? Number(digits) / 100 : Number(digits) / 10;
  return rate > 0 && rate < 1 ? rate : null;
}

// 指令命中哪些产品: 含「夏季/夏天/summer」按季节关键词在 title/description 里匹配;
// 含「所有/全部/all」或没有限定词时取全部产品(只对可调价的非空变体产品)。
function pickProductsForAgent(msg: string): ProductDto[] {
  const lower = msg.toLowerCase();
  const seasonHit = /(夏季|夏天|summer)/i.test(msg);
  const all = biz.products.filter((p) => p.variants.length > 0);
  if (seasonHit) {
    const matched = all.filter(
      (p) =>
        /(夏|summer|短袖|t恤|tee|帆布|tote|卫衣|hoodie)/i.test(p.title) ||
        /(夏|summer)/i.test(p.description ?? ""),
    );
    // 季节匹配为空时, 退回全部, 避免演示无动作。
    return matched.length > 0 ? matched : all;
  }
  if (/所有|全部|all/i.test(lower)) return all;
  return all;
}

function buildAgentPlan(message: string): AgentPlanDto {
  const msg = message.trim();
  if (!msg) {
    return {
      summary: "",
      actions: [],
      clarification: "请描述你想让 AI 执行的后台操作，例如「把所有夏季产品打8折并建一个促销页」。",
    };
  }

  const rate = parseDiscountRate(msg);
  const wantPromoPage = /(促销页|活动页|促销|活动|落地页|landing)/i.test(msg);
  const wantPublish = /(上架|发布|publish)/i.test(msg) && !/(下架|unpublish)/i.test(msg);
  const wantUnpublish = /(下架|unpublish)/i.test(msg);

  const actions: AgentActionDto[] = [];

  // 1) 打折 -> 每个命中产品的每个变体一条 set_product_price。
  // 折扣标签按中文惯例: 0.8 -> 「8折」, 0.85 -> 「8.5折」。
  const discountLabel = rate != null ? `${Number((rate * 10).toFixed(1))}折` : "";
  if (rate != null) {
    const products = pickProductsForAgent(msg);
    for (const p of products) {
      for (const v of p.variants) {
        const next = applyDiscount(v.basePrice, rate);
        actions.push({
          tool: "set_product_price",
          args: { productId: p.id, variantId: v.id, sku: v.sku, price: next },
          label: `「${p.title}」${v.sku} 价格 ${v.basePrice} → ${next}（${discountLabel}）`,
          mutating: true,
        });
      }
    }
  }

  // 2) 上/下架。
  if (wantPublish || wantUnpublish) {
    const products = pickProductsForAgent(msg);
    const status = wantPublish ? "PUBLISHED" : "DRAFT";
    const verb = wantPublish ? "上架" : "下架";
    for (const p of products) {
      actions.push({
        tool: "set_product_status",
        args: { productId: p.id, status },
        label: `${verb}「${p.title}」`,
        mutating: true,
      });
    }
  }

  // 3) 建促销页。
  if (wantPromoPage) {
    const stamp = Math.random().toString(36).slice(2, 6);
    actions.push({
      tool: "create_page",
      args: {
        title: "限时促销",
        slug: `promo-${stamp}`,
        content:
          "# 限时促销\n\n本次活动精选商品享专属折扣，数量有限，先到先得。\n\n- 多款产品参与\n- 支持小批量定制\n- 活动期内下单享优惠价",
      },
      label: `新建促销页「限时促销」（/promo-${stamp}）`,
      mutating: true,
    });
  }

  if (actions.length === 0) {
    return {
      summary: "",
      actions: [],
      clarification:
        "没太理解这条指令。试试更具体的说法，例如「把所有夏季产品打8折」「下架帆布托特包」或「建一个促销页」。",
    };
  }

  const mutCount = actions.filter((a) => a.mutating).length;
  const parts: string[] = [];
  if (rate != null) parts.push(`将 ${actions.filter((a) => a.tool === "set_product_price").length} 个变体调价（${discountLabel}）`);
  if (wantPublish) parts.push("上架相关产品");
  if (wantUnpublish) parts.push("下架相关产品");
  if (wantPromoPage) parts.push("新建一个促销页");

  return {
    summary: `根据指令将执行：${parts.join("、")}。共 ${actions.length} 个动作（${mutCount} 个写操作），确认后执行。`,
    actions,
  };
}

// execute 阶段: 逐条把动作落到 mock 数据上(不另扣额度), 返回成功/失败 + ref。
function runMockAgentAction(a: AgentActionDto): AgentActionResult {
  try {
    switch (a.tool) {
      case "set_product_price": {
        const productId = String(a.args.productId ?? "");
        const variantId = a.args.variantId != null ? String(a.args.variantId) : undefined;
        const price = String(a.args.price ?? "");
        const product = biz.products.find((p) => p.id === productId);
        if (!product) return { tool: a.tool, label: a.label, ok: false, message: "产品不存在" };
        let hit = false;
        product.variants = product.variants.map((v) => {
          if (variantId ? v.id === variantId : true) {
            hit = true;
            return { ...v, basePrice: price };
          }
          return v;
        });
        if (!hit) return { tool: a.tool, label: a.label, ok: false, message: "未找到目标变体" };
        return { tool: a.tool, label: a.label, ok: true, message: `已更新价格为 ${price}`, ref: product.id };
      }
      case "set_product_status": {
        const productId = String(a.args.productId ?? "");
        const status = String(a.args.status ?? "DRAFT") as ProductDto["status"];
        const product = biz.products.find((p) => p.id === productId);
        if (!product) return { tool: a.tool, label: a.label, ok: false, message: "产品不存在" };
        product.status = status;
        product.publishedAt = status === "PUBLISHED" ? now() : product.publishedAt;
        return {
          tool: a.tool,
          label: a.label,
          ok: true,
          message: status === "PUBLISHED" ? "已上架" : "已下架",
          ref: product.id,
        };
      }
      case "create_page": {
        const title = String(a.args.title ?? "未命名页面");
        const slug = String(a.args.slug ?? `page-${Math.random().toString(36).slice(2, 6)}`);
        const content = String(a.args.content ?? "");
        if (biz.pages.some((p) => p.slug === slug)) {
          return { tool: a.tool, label: a.label, ok: false, message: `slug「${slug}」已存在` };
        }
        const created: PageDto = { id: rid("page"), title, slug, content, renderMode: "blocks", status: "DRAFT" };
        biz.pages = [created, ...biz.pages];
        return { tool: a.tool, label: a.label, ok: true, message: "已创建草稿页面", ref: created.id };
      }
      default:
        return { tool: a.tool, label: a.label, ok: false, message: `不支持的工具「${a.tool}」` };
    }
  } catch (e) {
    return { tool: a.tool, label: a.label, ok: false, message: e instanceof Error ? e.message : "执行失败" };
  }
}

// 充值申请闭环 mock 状态。租户提交进 PENDING; 平台审批改状态 + (批准时) 加余额。
const TOPUP_KEY = "sb.mock.topups";

function seedTopups(): TopupRequestDto[] {
  return [
    {
      id: "topup_seed",
      tenantId: "tenant_demo",
      tenantSlug: SEED_SLUG,
      tenantName: "Demo Co.",
      amount: 5000,
      packageId: "starter",
      note: "示例: 上线前先充一个入门包。联系 wx: demo-buyer",
      status: "PENDING",
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
  ];
}

function loadTopups(): TopupRequestDto[] {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(TOPUP_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through */
    }
  }
  return seedTopups();
}

let topups: TopupRequestDto[] = loadTopups();

function saveTopups() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOPUP_KEY, JSON.stringify(topups));
}

// 开通申请 mock 状态。公开提交进 PENDING; 平台标记联系 / 拒绝 / 开通(建租户回写 ACTIVATED)。
const SIGNUP_KEY = "sb.mock.signups";

function seedSignups(): SignupApplicationDto[] {
  return [
    {
      id: "app_seed",
      companyName: "东莞精工五金",
      industry: "hardware",
      businessDesc: "做不锈钢紧固件和 CNC 加工件，主要出口欧洲。",
      contactName: "陈工",
      email: "chen@jinggong-example.com",
      phone: "13800138000",
      wechat: "jinggong-chen",
      planIntent: "pro",
      status: "PENDING",
      note: null,
      tenantId: null,
      tenantSlug: null,
      reseller: null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: new Date(Date.now() - 3600000).toISOString(),
    },
  ];
}

function loadSignups(): SignupApplicationDto[] {
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(SIGNUP_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      /* fall through */
    }
  }
  return seedSignups();
}

let signups: SignupApplicationDto[] = loadSignups();

function saveSignups() {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(SIGNUP_KEY, JSON.stringify(signups));
}


// ---------------------------------------------------------------------------
// CRM 线索(节点 7.2)。Demo 用内存态:刷新即回到种子数据,不落 localStorage ——
// 线索含买家 PII,演示模式不做本地持久化。漏斗算法与后端同口径(见 crm.contract)。
// ---------------------------------------------------------------------------
const LEAD_OWNER: LeadOwnerRef = { userId: "u_owner", email: "owner@demo.com", name: "Demo Owner" };

function seedLeads(): LeadDetailDto[] {
  const day = 86_400_000;
  const t = (d: number) => new Date(Date.now() - d * day).toISOString();
  const base = (
    id: string,
    stage: LeadStage,
    source: LeadSource,
    name: string,
    email: string,
    extra: Partial<LeadDetailDto> = {},
  ): LeadDetailDto => ({
    id,
    source,
    buyerName: name,
    buyerEmail: email,
    stage,
    currency: "USD",
    createdAt: t(12),
    stageChangedAt: t(2),
    lastActivityAt: t(2),
    activities: [
      { id: rid("act"), type: "CREATED", toStage: "NEW", body: "来自演示数据", createdAt: t(12) },
    ],
    ...extra,
  });
  return [
    base("lead_1", "WON", "QUOTE", "李外贸", "li@buyer-demo.com", {
      buyerCompany: "Pacific Trading Co.",
      owner: LEAD_OWNER,
      value: 12800,
      closedAt: t(1),
      activities: [
        { id: rid("act"), type: "CREATED", toStage: "NEW", body: "来自询价单", createdAt: t(12) },
        { id: rid("act"), type: "STAGE_CHANGE", fromStage: "NEW", toStage: "QUOTED", body: "询价单状态变为 QUOTED", actor: LEAD_OWNER, createdAt: t(5) },
        { id: rid("act"), type: "STAGE_CHANGE", fromStage: "QUOTED", toStage: "WON", body: "询价单状态变为 ACCEPTED", actor: LEAD_OWNER, createdAt: t(1) },
      ],
    }),
    base("lead_2", "QUOTED", "QUOTE", "陈采购", "chen@buyer-demo.com", {
      buyerCompany: "Nordic Import AB",
      owner: LEAD_OWNER,
      value: 6400,
    }),
    base("lead_3", "CONTACTED", "FORM", "王工", "wang@buyer-demo.com", {
      buyerCompany: "华东机械",
      buyerPhone: "+86 138 0000 0000",
    }),
    base("lead_4", "NEW", "FORM", "Maria Santos", "maria@buyer-demo.com", {
      buyerCompany: "Santos Distribuidora",
    }),
    base("lead_5", "LOST", "MANUAL", "展会名片", "expo@buyer-demo.com", {
      lostReason: "预算不足",
      closedAt: t(3),
    }),
  ];
}

let leads: LeadDetailDto[] = seedLeads();

// 阶梯:LOST 不在其上(与后端 crm.service 同口径)。
const LEAD_LADDER: LeadStage[] = ["NEW", "CONTACTED", "QUALIFIED", "QUOTED", "WON"];

function leadReached(lead: LeadDetailDto, target: LeadStage): boolean {
  if (lead.stage === target) return true;
  if (lead.activities.some((a) => a.toStage === target)) return true;
  const ci = LEAD_LADDER.indexOf(lead.stage);
  const ti = LEAD_LADDER.indexOf(target);
  return ci >= 0 && ti >= 0 && ci >= ti;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

function stripLead(lead: LeadDetailDto): LeadDto {
  const { activities: _activities, ...rest } = lead;
  return { ...rest };
}


// ---------------------------------------------------------------------------
// 案例 / 工程业绩(portfolio)。演示态内存;portfolioPublished 模拟后端的发布快照:
// 发布时冻结一份,之后改工作副本不影响前台,重新发布才替换。
// ---------------------------------------------------------------------------
function seedPortfolio(): PortfolioItemDto[] {
  const ts = now();
  return [
    {
      id: "pf_1",
      title: "东南亚市政污水处理线交付",
      slug: "wastewater-sea",
      summary: "为某市政集团交付日处理 15 万吨的全流程处理线。",
      client: "某市政集团",
      industry: "环保工程",
      location: "越南",
      year: 2024,
      scale: "日处理 15 万吨",
      content: "## 项目背景\n\n客户原有产线处理能力不足…",
      status: "PUBLISHED",
      sortOrder: 10,
      publishedAt: ts,
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: "pf_2",
      title: "钢结构厂房整体承建",
      slug: "steel-workshop",
      summary: "12 个月完成 4.2 万平方米厂房建设与设备安装。",
      client: "华东制造集团",
      industry: "建筑工程",
      location: "中国 江苏",
      year: 2023,
      scale: "4.2 万 m²",
      content: "## 交付范围\n\n设计、施工、设备安装一体化…",
      status: "PUBLISHED",
      sortOrder: 5,
      publishedAt: ts,
      createdAt: ts,
      updatedAt: ts,
    },
  ];
}

let portfolioItems: PortfolioItemDto[] = seedPortfolio();
const portfolioPublished = new Map<string, PortfolioItemDto>(
  portfolioItems.filter((i) => i.status === "PUBLISHED").map((i) => [i.id, { ...i }]),
);


// ---------------------------------------------------------------------------
// 增长模块 mock:Search Console 接入与报表
//
// 数据是**确定性**的(按 query+日期做种),不是随机数——UI 开发时刷新页面数字不跳,
// 排序、对比、机会词筛选这些逻辑才有稳定的东西可验。
// 概览的合计由明细行汇总而来,不另外编一套数,免得 UI 拿着自相矛盾的数据调样式。
// ---------------------------------------------------------------------------
const GSC_TERMS = [
  "silicone hose manufacturer",
  "custom silicone tubing",
  "food grade silicone tube",
  "medical silicone hose supplier",
  "silicone hose factory china",
  "high temperature silicone hose",
  "reinforced silicone tubing",
  "platinum cured silicone tube",
  "silicone hose oem",
  "silicone tubing wholesale",
  "extruded silicone profile",
  "silicone hose price",
];
const GSC_PAGES = [
  "/site/products/silicone-hose",
  "/site/products/medical-tubing",
  "/site/about",
  "/site/blog/how-to-choose-silicone-hose",
  "/site/contact",
];

let gscConn: GscConnectionDto = { status: "NOT_CONNECTED" };
let gscAccounts: GscAccountDto[] = [
  {
    id: "gsc-acc-1",
    email: "search-pool-01@platform.example",
    status: "ACTIVE",
    propertyCount: 137,
    maxProperties: 950,
    createdAt: new Date(Date.UTC(2026, 4, 12)).toISOString(),
  },
];

// 稳定的伪随机:同样的输入永远得到同样的输出。
function gscSeed(...parts: (string | number)[]): number {
  let h = 2166136261;
  const str = parts.join("|");
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function gscDays(from?: string, to?: string): string[] {
  // GSC 数据有 2–3 天回填延迟,默认窗口也照这个口径退 3 天,别让 UI 显示"今天没数据"。
  const end = to ? new Date(`${to}T00:00:00Z`) : new Date(Date.now() - 3 * 86_400_000);
  const start = from
    ? new Date(`${from}T00:00:00Z`)
    : new Date(end.getTime() - 27 * 86_400_000);
  const out: string[] = [];
  for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

interface GscCell {
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  position: number;
}

function gscCells(from?: string, to?: string): GscCell[] {
  if (gscConn.status !== "ACTIVE") return [];
  const cells: GscCell[] = [];
  for (const date of gscDays(from, to)) {
    for (const query of GSC_TERMS) {
      const page = GSC_PAGES[Math.floor(gscSeed(query, "page") * GSC_PAGES.length)];
      const impressions = Math.round(6 + gscSeed(query, date, "imp") * 180);
      const position = Number((2 + gscSeed(query, date, "pos") * 24).toFixed(1));
      // 排名越靠后点击越少,和真实 CTR 曲线同向,机会词那一屏才说得通。
      const ctr = Math.max(0.002, 0.34 * Math.exp(-position / 5));
      cells.push({
        query,
        page,
        clicks: Math.round(impressions * ctr),
        impressions,
        position,
      });
    }
  }
  return cells;
}

// 按 key 汇总;排名用**展示量加权平均**,与后端 SQL 口径一致(不是算术平均)。
function gscRollup<T extends { clicks: number; impressions: number; ctr: number; position: number }>(
  cells: GscCell[],
  keyOf: (c: GscCell) => string,
  build: (key: string, agg: { clicks: number; impressions: number; ctr: number; position: number }) => T,
): T[] {
  const acc = new Map<string, { clicks: number; impressions: number; posWeighted: number }>();
  for (const c of cells) {
    const k = keyOf(c);
    const cur = acc.get(k) ?? { clicks: 0, impressions: 0, posWeighted: 0 };
    cur.clicks += c.clicks;
    cur.impressions += c.impressions;
    cur.posWeighted += c.position * c.impressions;
    acc.set(k, cur);
  }
  return [...acc.entries()].map(([k, a]) =>
    build(k, {
      clicks: a.clicks,
      impressions: a.impressions,
      ctr: a.impressions ? a.clicks / a.impressions : 0,
      position: a.impressions ? Number((a.posWeighted / a.impressions).toFixed(1)) : 0,
    }),
  );
}

type GscMetric = "clicks" | "impressions" | "position" | "ctr";

function gscSort<T extends Record<GscMetric, number>>(rows: T[], sort?: GscMetric): T[] {
  const key: GscMetric = sort ?? "clicks";
  // 排名是越小越好,升序;其余指标降序。
  const asc = key === "position";
  return [...rows].sort((a, b) => (asc ? a[key] - b[key] : b[key] - a[key]));
}

function gscPaginate<T>(rows: T[], page = 1, pageSize = 25): GscRowList<T> {
  const ps = Math.min(Math.max(1, pageSize), 200);
  const p = Math.max(1, page);
  const start = (p - 1) * ps;
  return { items: rows.slice(start, start + ps), total: rows.length, page: p, pageSize: ps };
}


// ---------------------------------------------------------------------------
// 增长第二期 mock:内容自动化
//
// 核心是把"事实核验"这件事在前端也演出来:草稿带 [[fN]] 引用标记、带事实清单、
// 带未核验断言明细。UI 的重头戏是审阅页要能让老板一眼看出"这句话出自哪里",
// 所以 mock 必须给出**内部自洽**的数据 —— 引用的 id 真实存在、数字对得上,
// 否则调样式时看到的永远是错误态。
// ---------------------------------------------------------------------------
const MOCK_FACTS: FactRefDto[] = [
  { id: "f1", kind: "spec", text: "产品「重磅卫衣」的克重为 320gsm。", source: { type: "product", id: "p-1", field: "specs.克重" } },
  { id: "f2", kind: "trade", text: "产品「重磅卫衣」的最小起订量为 500。", source: { type: "product", id: "p-1", field: "moq" } },
  { id: "f3", kind: "trade", text: "产品「重磅卫衣」的交期为 25 天。", source: { type: "product", id: "p-1", field: "leadTime" } },
  { id: "f4", kind: "spec", text: "产品「重磅卫衣」的成分为 80% 棉 20% 涤。", source: { type: "product", id: "p-1", field: "specs.成分" } },
  { id: "f5", kind: "portfolio", text: "本公司交付过案例「北美连锁品牌春季订单」(行业 服装，2025 年交付)。", source: { type: "portfolio", id: "c-1", field: "title" } },
];

let mockAutomation: ContentAutomationDto = {
  enabled: false,
  mode: "APPROVAL",
  postsPerWeek: 1,
  lang: "en",
  minImpressions: 50,
  minFactCoverage: 90,
};

// 两条示例选题:一条完全达标,一条有未核验断言 —— 覆盖 UI 的两种主要形态。
let mockTopics: TopicReviewDto[] = [
  {
    id: "topic-1",
    status: "NEEDS_REVIEW",
    sourceQuery: "custom hoodie manufacturer moq",
    sourceImpressions: 420,
    sourcePosition: 11.3,
    title: "起订量 500 件起：定制卫衣的采购条件说明",
    angle: "采购条件透明化，直接回答询盘里最常问的问题",
    score: 88,
    postId: "post-auto-1",
    factCoverage: 100,
    unverified: [],
    createdAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    annotatedBody:
      "## 起订量 500 件起：定制卫衣的采购条件说明\n\n" +
      "采购方在询盘时最常问的就是起订量和交期。下面按我们实际能提供的条件逐条说明。\n\n" +
      "我们的重磅卫衣克重为 320gsm[[f1]]，属于秋冬主力克重区间。\n\n" +
      "最小起订量为 500 件[[f2]]，低于这个数量我们无法安排单独开版。\n\n" +
      "确认版型后的交期为 25 天[[f3]]，旺季会提前告知顺延情况。\n\n" +
      "如需完整规格书或打样，请通过站内询价表单联系我们。",
    factsUsed: MOCK_FACTS,
  },
  {
    id: "topic-2",
    status: "NEEDS_REVIEW",
    sourceQuery: "hoodie factory capacity",
    sourceImpressions: 260,
    sourcePosition: 14.8,
    title: "产能与交付能力说明",
    angle: "回答大单客户对产能的疑虑",
    score: 74,
    postId: "post-auto-2",
    factCoverage: 67,
    unverified: [
      {
        sentence: "此外，我们的工厂年产能达到 200 万件，交付从未延误。",
        reason: "UNCITED_CLAIM",
        detail: "200",
      },
    ],
    createdAt: new Date(Date.now() - 86_400_000).toISOString(),
    annotatedBody:
      "## 产能与交付能力说明\n\n" +
      "我们的重磅卫衣克重为 320gsm[[f1]]，常年备有面料。\n\n" +
      "最小起订量为 500 件[[f2]]。\n\n" +
      "此外，我们的工厂年产能达到 200 万件，交付从未延误。",
    factsUsed: MOCK_FACTS,
  },
];


// ---------------------------------------------------------------------------
// 增长第三期 mock:监测与提醒
//
// 示例数据刻意做成"有轻有重、有已解决"的混合态:UI 的重点是让老板一眼分出
// 哪条要马上处理、哪条只是看一眼,所以调样式时必须同时看得到三种状态。
// 每条 body 都是人话 + 下一步动作,不是干巴巴的百分比 —— 这是产品要求而非文案偏好。
// ---------------------------------------------------------------------------
let mockMonitor: GrowthMonitorDto = {
  enabled: true,
  monthlyClickTarget: 1200,
};

let mockAlerts: GrowthAlertDto[] = [
  {
    id: "alert-1",
    kind: "KEYWORD_LOST",
    severity: "CRITICAL",
    status: "OPEN",
    title: "「silicone hose factory」完全搜不到了",
    body:
      "上一周这个词还给你带来 320 次曝光，最近 7 天一次都没有了。" +
      "这种情况通常是对应页面被删了、网址改了，或者被搜索引擎取消收录。建议先确认那个页面还在不在。",
    metrics: { query: "silicone hose factory", previousImpressions: 320 },
    occurrences: 2,
    firstSeenAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
    lastSeenAt: new Date(Date.now() - 3600_000).toISOString(),
  },
  {
    id: "alert-2",
    kind: "TRAFFIC_DROP",
    severity: "WARNING",
    status: "OPEN",
    title: "进站访问量在下降",
    body:
      "最近 7 天从搜索进来的人比上一周少了 34%（218 次 → 144 次）。" +
      "可以先看看是哪些词的排名掉了，针对性补一篇内容。",
    metrics: { currentClicks: 144, previousClicks: 218, dropPercent: 34 },
    occurrences: 1,
    firstSeenAt: new Date(Date.now() - 86_400_000).toISOString(),
    lastSeenAt: new Date(Date.now() - 3600_000).toISOString(),
  },
  {
    id: "alert-3",
    kind: "KEYWORD_DROP",
    severity: "WARNING",
    status: "ACKNOWLEDGED",
    title: "「custom silicone tubing」排名掉了",
    body:
      "这个词的平均位置从第 14.2 位掉到第 21.6 位。建议看看对应页面的内容是不是该更新了。",
    metrics: { query: "custom silicone tubing", position: 21.6, previousPosition: 14.2 },
    occurrences: 5,
    firstSeenAt: new Date(Date.now() - 6 * 86_400_000).toISOString(),
    lastSeenAt: new Date(Date.now() - 3600_000).toISOString(),
  },
  {
    id: "alert-4",
    kind: "PAGE_LOST",
    severity: "CRITICAL",
    status: "RESOLVED",
    title: "有个页面突然没流量了",
    body:
      "/site/products/medical-tubing 上一周还带来 26 次访问，最近 7 天完全没有了。" +
      "请确认这个页面还能正常打开、网址没有改过。",
    metrics: { page: "/site/products/medical-tubing", previousClicks: 26 },
    occurrences: 3,
    firstSeenAt: new Date(Date.now() - 12 * 86_400_000).toISOString(),
    lastSeenAt: new Date(Date.now() - 5 * 86_400_000).toISOString(),
    resolvedAt: new Date(Date.now() - 4 * 86_400_000).toISOString(),
  },
];


// ---------------------------------------------------------------------------
// 增长第四期 mock:AI 引擎收录
//
// 示例数据必须如实体现引擎差异,否则调 UI 时看不到真正要解决的问题:
//   · Claude 的每一条都不是 CITED —— 它不返回 URL,永远只能到"被提到";
//   · 三种结论(引用/提到/没出现)都要有样本,红黄绿三态才都能看到;
//   · 竞品栏要有数据 —— 那是这一页对老板最有说服力的一栏。
// 同样**不提供任何跨引擎合计**:mock 也不能带头造一个"AI 收录率"出来。
// ---------------------------------------------------------------------------
const AEO_ENGINES: AeoEngine[] = ["PERPLEXITY", "OPENAI", "CLAUDE"];

let mockAeoConfig: AeoConfigDto = {
  enabled: true,
  engines: AEO_ENGINES,
  brandTerms: ["Acme Hose"],
  lastRunAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
};

const aeoObs = (
  engine: AeoEngine,
  outcome: AeoObservationDto["outcome"],
  extra: Partial<AeoObservationDto> = {},
): AeoObservationDto => ({
  engine,
  outcome,
  competitors: ["beta-rubber.com", "gamma-silicone.de"],
  snippet: "这类需求常见的供应商包括……",
  checkedAt: new Date(Date.now() - 2 * 86_400_000).toISOString(),
  ...extra,
});

let mockAeoQuestions: AeoQuestionDto[] = [
  {
    id: "aeoq-1",
    text: "Who are reliable silicone hose manufacturers in China?",
    sourceQuery: "silicone hose manufacturer",
    enabled: true,
    createdAt: new Date(Date.now() - 9 * 86_400_000).toISOString(),
    latest: [
      aeoObs("PERPLEXITY", "CITED", {
        citedUrl: "https://acme-hose.com/products/silicone",
        competitors: ["beta-rubber.com"],
        snippet: "几家常见供应商包括 Acme Hose（acme-hose.com）与 Beta Rubber……",
      }),
      aeoObs("OPENAI", "MENTIONED", {
        competitors: ["beta-rubber.com", "gamma-silicone.de"],
        snippet: "可以考虑 Acme Hose，也可以对比 Beta Rubber……",
      }),
      // Claude 不给链接:这里只可能是 MENTIONED 或 ABSENT。
      aeoObs("CLAUDE", "MENTIONED", {
        competitors: ["beta-rubber.com"],
        snippet: "Acme Hose 是一家专注硅胶管的制造商……",
      }),
    ],
  },
  {
    id: "aeoq-2",
    text: "What is a typical MOQ for custom silicone tubing?",
    sourceQuery: "custom silicone tubing moq",
    enabled: true,
    createdAt: new Date(Date.now() - 7 * 86_400_000).toISOString(),
    latest: [
      aeoObs("PERPLEXITY", "ABSENT"),
      aeoObs("OPENAI", "ABSENT"),
      aeoObs("CLAUDE", "ABSENT"),
    ],
  },
  {
    id: "aeoq-3",
    text: "Which suppliers offer food grade silicone tubing with certification?",
    sourceQuery: "food grade silicone tube",
    enabled: true,
    createdAt: new Date(Date.now() - 5 * 86_400_000).toISOString(),
    latest: [
      aeoObs("PERPLEXITY", "MENTIONED", { competitors: ["gamma-silicone.de"] }),
      // 探测失败要与"没出现"区分:UI 得能把它显示成灰色的"这次没测成",
      // 而不是红色的坏消息。
      aeoObs("OPENAI", "ERROR", {
        competitors: [],
        snippet: undefined,
        errorMessage: "HTTP 429: rate limited",
      }),
      aeoObs("CLAUDE", "ABSENT"),
    ],
  },
];


// ---------------------------------------------------------------------------
// 自动托管 mock
//
// 演示数据刻意做成"三件已经替你做了、一件在等你决定"的混合态:
// UI 要传达的核心感觉是"它一直在替我干活",而不是一排待办清单。
// AI 收录那一步永远是 MANUAL —— 它会花钱,产品上就不该替客户做主。
// ---------------------------------------------------------------------------
let mockAutopilotEnabled = true;

function mockAutopilotSteps(): AutopilotStepDto[] {
  const ago = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
  return [
    {
      key: "SEARCH_DATA",
      title: "接上了 Google 搜索数据",
      state: "DONE",
      detail: "现在能看到客户都搜什么词找到你。",
      doneAt: ago(12),
    },
    {
      key: "WRITING",
      title: "开始自动写文章",
      state: "DONE",
      detail: "写好后会等你过目再发。",
      doneAt: ago(9),
    },
    {
      key: "UNATTENDED",
      title: "转为自动发布",
      state: "WAITING",
      detail: "你批准一篇之后，我们就自动接手，以后不用再点。",
    },
    {
      key: "AI_VISIBILITY",
      title: "看看 AI 里搜不搜得到你",
      state: "MANUAL",
      detail:
        "要去问 Perplexity、ChatGPT 这些 AI 助手，每次都会产生费用，所以由你自己决定开不开。",
      actionHref: "/admin/aeo",
      actionLabel: "去看看",
    },
  ];
}

export const mockClient: ApiClient = {
  async login(dto: LoginDto): Promise<AuthResult> {
    await delay();
    // Platform super-admin -> carries platformRole -> app routes to /platform.
    const superPw = platformPw[PLATFORM_EMAIL.toLowerCase()] ?? PLATFORM_PASSWORD;
    if (dto.email === PLATFORM_EMAIL && dto.password === superPw) {
      return {
        token: "mock.jwt.platform." + btoa(dto.email),
        user: { id: "padmin_root", email: PLATFORM_EMAIL, name: "Platform Admin" },
        memberships: [],
        platformRole: "SUPER_ADMIN",
      };
    }
    // Example SALES staff -> platformRole=SALES -> /platform with tenants-only nav.
    const salesPw = platformPw[SALES_EMAIL.toLowerCase()] ?? SALES_PASSWORD;
    if (dto.email === SALES_EMAIL && dto.password === salesPw) {
      return {
        token: "mock.jwt.platform." + btoa(dto.email),
        user: { id: "padmin_sales", email: SALES_EMAIL, name: "示例销售" },
        memberships: [],
        platformRole: "SALES",
      };
    }
    // Tenant members: match against the live member roster + password map so
    // invited members / resets / self-changes all work end-to-end in the mock.
    const member = members.find((m) => m.email.toLowerCase() === dto.email.trim().toLowerCase());
    if (!member || memberPw[member.membershipId] !== dto.password) {
      throw new Error("邮箱或密码错误");
    }
    return {
      token: "mock.jwt." + btoa(member.email),
      user: { id: member.userId, email: member.email, name: member.name },
      memberships: [{ tenantId: "tenant_demo", slug: SEED_SLUG, role: member.role }],
    };
  },

  async verifyMfa(): Promise<AuthResult> {
    await delay();
    return {
      token: "mock.jwt.platform.mfa",
      user: { id: "padmin_root", email: PLATFORM_EMAIL, name: "Platform Admin" },
      memberships: [],
      platformRole: "SUPER_ADMIN",
    };
  },
  async getMfaStatus(): Promise<MfaStatusDto> { await delay(); return { enabled: false }; },
  async setupMfa(): Promise<MfaSetupResult> {
    await delay();
    return { secret: "JBSWY3DPEHPK3PXP", otpauthUri: "otpauth://totp/Site%20Builder:demo" };
  },
  async enableMfa(): Promise<MfaEnableResult> {
    await delay();
    return { enabled: true, recoveryCodes: ["DEMO-0000-0001", "DEMO-0000-0002"] };
  },
  async disableMfa(): Promise<MfaStatusDto> { await delay(); return { enabled: false }; },

  // ---- platform super-admin ----
  async listTenants(): Promise<TenantListItem[]> {
    await delay(140);
    return tenants.map((t) => ({ ...t }));
  },

  async getTenantDetail(id: string): Promise<TenantDetailDto> {
    await delay(140);
    const t = tenants.find((x) => x.id === id);
    if (!t) throw new NotFoundError("租户不存在");
    const extra = tenantExtra[id];
    return {
      id: t.id,
      slug: t.slug,
      name: t.name,
      status: t.status,
      plan: t.plan,
      createdAt: t.createdAt,
      contactName: extra?.contactName,
      contactPhone: extra?.contactPhone,
      contactEmail: extra?.contactEmail,
      aiCredits: extra?.aiCredits ?? 0,
      memberCount: t.memberCount,
      siteCount: t.siteCount,
      owners: extra?.owners ? extra.owners.map((o) => ({ ...o })) : [],
    };
  },

  async createTenant(dto: CreateTenantDto): Promise<TenantListItem> {
    await delay(200);
    if (tenants.some((t) => t.slug === dto.slug)) throw new Error("slug 已被占用");
    const id = rid("tenant");
    const created: TenantListItem = {
      id,
      slug: dto.slug,
      name: dto.name,
      status: "ACTIVE",
      plan: dto.plan ?? "free",
      createdAt: now(),
      memberCount: 1, // the owner membership created server-side
      siteCount: 0,
    };
    tenants = [created, ...tenants];
    saveTenants();
    tenantExtra[id] = {
      contactName: dto.contactName,
      contactPhone: dto.contactPhone,
      contactEmail: dto.contactEmail,
      aiCredits: 0,
      owners: [{ email: dto.ownerEmail, role: "OWNER" }],
    };
    saveTenantExtra();
    return { ...created };
  },

  async updateTenantStatus(id: string, status: TenantStatus): Promise<TenantListItem> {
    await delay(160);
    let updated: TenantListItem | undefined;
    tenants = tenants.map((t) => {
      if (t.id !== id) return t;
      updated = { ...t, status };
      return updated;
    });
    if (!updated) throw new Error("租户不存在");
    saveTenants();
    return { ...updated };
  },

  async updateTenant(id: string, dto: UpdateTenantDto): Promise<TenantDetailDto> {
    await delay(180);
    const t = tenants.find((x) => x.id === id);
    if (!t) throw new NotFoundError("租户不存在");
    // 回写 list 形状里的 name/plan。
    tenants = tenants.map((x) =>
      x.id === id
        ? { ...x, name: dto.name ?? x.name, plan: dto.plan ?? x.plan }
        : x,
    );
    saveTenants();
    // 回写联系资料 (仅写传入的字段; undefined 视为不动)。
    const prev = tenantExtra[id] ?? { aiCredits: 0, owners: [] };
    tenantExtra[id] = {
      ...prev,
      contactName: dto.contactName !== undefined ? dto.contactName : prev.contactName,
      contactPhone: dto.contactPhone !== undefined ? dto.contactPhone : prev.contactPhone,
      contactEmail: dto.contactEmail !== undefined ? dto.contactEmail : prev.contactEmail,
    };
    saveTenantExtra();
    return this.getTenantDetail(id);
  },

  async listPlatformTemplates(): Promise<TemplateDto[]> {
    await delay(140);
    // platform sees ALL templates incl. unpublished ones.
    return templates.map((t) => ({ ...t }));
  },

  async setTemplatePublish(id: string, isPublished: boolean): Promise<TemplateDto> {
    await delay(160);
    const idx = templates.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error("模板不存在");
    templates[idx] = { ...templates[idx], isPublished };
    return { ...templates[idx] };
  },

  // ---- platform staff accounts (SUPER_ADMIN only) ----
  async listPlatformAdmins(): Promise<PlatformAdminDto[]> {
    await delay(140);
    return staff.map((s) => ({ ...s }));
  },

  async createPlatformAdmin(dto: CreatePlatformAdminDto): Promise<PlatformAdminDto> {
    await delay(200);
    // mirror backend validation: 400 password<10, 409 email taken
    if (!dto.password || dto.password.length < 10) throw new Error("密码至少 10 位");
    if (staff.some((s) => s.email.toLowerCase() === dto.email.trim().toLowerCase())) {
      throw new Error("邮箱已存在");
    }
    const created: PlatformAdminDto = {
      id: rid("padmin"),
      email: dto.email.trim(),
      name: dto.name?.trim() || undefined,
      role: dto.role,
      createdAt: now(),
    };
    staff = [created, ...staff];
    saveStaff();
    return { ...created };
  },

  // ---- account lifecycle: platform (SUPER_ADMIN) ----
  async resetTenantOwnerPassword(id: string, dto: ResetTenantOwnerPasswordDto): Promise<void> {
    await delay(180);
    if (!dto.newPassword || dto.newPassword.length < 10) throw new Error("密码至少 10 位");
    const tenant = tenants.find((t) => t.id === id);
    if (!tenant) throw new NotFoundError("租户不存在");
    // Mock owner check: only the demo tenant's seeded OWNER email is valid here.
    const ownerEmail = tenant.slug === SEED_SLUG ? SEED_EMAIL : `owner@${tenant.slug}.com`;
    if (dto.ownerEmail.trim().toLowerCase() !== ownerEmail.toLowerCase()) {
      throw new NotFoundError("该邮箱不是此租户的 OWNER");
    }
    // For the demo tenant, reflect the new password so the OWNER can log in with it.
    if (tenant.slug === SEED_SLUG) {
      const owner = members.find((m) => m.role === "OWNER");
      if (owner) {
        memberPw[owner.membershipId] = dto.newPassword;
        saveMemberPw();
      }
    }
  },

  async deleteTenant(id: string): Promise<void> {
    await delay(200);
    const tenant = tenants.find((t) => t.id === id);
    if (!tenant) throw new NotFoundError("租户不存在");
    tenants = tenants.filter((t) => t.id !== id);
    saveTenants();
  },

  async resetPlatformAdminPassword(id: string, dto: ResetPlatformAdminPasswordDto): Promise<void> {
    await delay(180);
    if (!dto.newPassword || dto.newPassword.length < 10) throw new Error("密码至少 10 位");
    const admin = staff.find((s) => s.id === id);
    if (!admin) throw new NotFoundError("员工不存在");
    platformPw[admin.email.toLowerCase()] = dto.newPassword;
    savePlatformPw();
  },

  async deletePlatformAdmin(id: string): Promise<void> {
    await delay(180);
    const admin = staff.find((s) => s.id === id);
    if (!admin) throw new NotFoundError("员工不存在");
    // mirror backend: cannot delete yourself or the last super-admin.
    if (id === currentSessionUserId()) throw new Error("不能删除自己");
    const supers = staff.filter((s) => s.role === "SUPER_ADMIN");
    if (admin.role === "SUPER_ADMIN" && supers.length <= 1) {
      throw new Error("不能删除最后一个超级管理员");
    }
    staff = staff.filter((s) => s.id !== id);
    saveStaff();
  },

  // ---- reseller ownership boundary ----
  async listResellers(): Promise<ResellerDto[]> {
    await delay(120);
    return resellers.map((reseller) => ({ ...reseller }));
  },

  async createReseller(dto: CreateResellerDto): Promise<ResellerDto> {
    await delay(180);
    if (resellers.some((reseller) => reseller.slug === dto.slug)) {
      throw new Error("Reseller slug is already in use");
    }
    const created: ResellerDto = {
      id: rid("reseller"),
      slug: dto.slug,
      name: dto.name,
      status: "ACTIVE",
      createdAt: now(),
      memberCount: 1,
      workspaceCount: 0,
    };
    resellers = [created, ...resellers];
    return { ...created };
  },

  async updateResellerStatus(id: string, status: ResellerStatus): Promise<ResellerDto> {
    await delay(140);
    const index = resellers.findIndex((reseller) => reseller.id === id);
    if (index < 0) throw new NotFoundError("Reseller not found");
    resellers[index] = { ...resellers[index], status };
    return { ...resellers[index] };
  },

  async deleteReseller(id: string): Promise<void> {
    await delay(140);
    const reseller = resellers.find((item) => item.id === id);
    if (!reseller) throw new NotFoundError("Reseller not found");
    if (reseller.workspaceCount > 0) throw new Error("Reseller still owns workspaces");
    resellers = resellers.filter((item) => item.id !== id);
  },

  async listResellerWorkspaces(): Promise<TenantListItem[]> {
    await delay(120);
    return tenants.map((tenant) => ({ ...tenant }));
  },

  async getResellerWorkspace(id: string): Promise<TenantDetailDto> {
    return this.getTenantDetail(id);
  },

  async createResellerWorkspace(dto: CreateTenantDto): Promise<TenantListItem> {
    return this.createTenant(dto);
  },

  async getSubscription(): Promise<SubscriptionDto> {
    await delay(100);
    return mockSubscription(tenants[0]);
  },

  async listPlans(): Promise<PlanDefinitionDto[]> {
    await delay(80);
    return mockPlans.map((plan) => ({ ...plan, entitlements: { ...plan.entitlements } }));
  },

  async listPlatformSubscriptions(): Promise<PlatformSubscriptionDto[]> {
    await delay(100);
    return tenants.map((tenant) => ({
      ...mockSubscription(tenant),
      tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name },
    }));
  },
  async listAdminAuditEvents(): Promise<AuditEventDto[]> { await delay(); return []; },
  async listPlatformAuditEvents(): Promise<AuditEventDto[]> { await delay(); return []; },
  async listResellerAuditEvents(): Promise<AuditEventDto[]> { await delay(); return []; },
  async listPlatformJobs(): Promise<BackgroundJobDto[]> { await delay(); return []; },
  async retryPlatformJob(): Promise<BackgroundJobDto> { throw new Error("任务不存在"); },
  async listContentRevisions(): Promise<ContentRevisionDto[]> { await delay(); return []; },
  async diffContentRevisions(_type: RevisionEntityType, _id: string, from: number, to: number): Promise<ContentRevisionDiffDto> {
    await delay(); return { from, to, changedFields: [], before: {}, after: {} };
  },
  async restoreContentRevision(_type: RevisionEntityType, _id: string, version: number) {
    await delay(); return { version: version + 1, restoredFromVersion: version };
  },


  // ---- 案例 / 工程业绩(演示态:内存,行为对齐真实后端的发布快照语义)----
  async listPortfolio(query?: PortfolioListQuery) {
    await delay(160);
    let rows = portfolioItems.filter((i) =>
      query?.deleted ? !!i.deletedAt : !i.deletedAt,
    );
    if (query?.status) rows = rows.filter((i) => i.status === query.status);
    if (query?.industry) rows = rows.filter((i) => i.industry === query.industry);
    if (query?.q) {
      const kw = query.q.trim().toLowerCase();
      rows = rows.filter((i) =>
        [i.title, i.client ?? "", i.industry ?? "", i.slug].some((v) =>
          v.toLowerCase().includes(kw),
        ),
      );
    }
    rows = [...rows].sort((a, b) => b.sortOrder - a.sortOrder);
    const page = Math.max(1, query?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query?.pageSize ?? 20));
    return {
      items: rows.slice((page - 1) * pageSize, page * pageSize).map((i) => ({ ...i })),
      total: rows.length,
      page,
      pageSize,
    };
  },

  async getPortfolioItem(id: string): Promise<PortfolioItemDto> {
    await delay(120);
    const found = portfolioItems.find((i) => i.id === id);
    if (!found) throw new NotFoundError("案例不存在");
    return { ...found };
  },

  async createPortfolioItem(dto: UpsertPortfolioItemDto): Promise<PortfolioItemDto> {
    await delay(180);
    if (portfolioItems.some((i) => i.slug === dto.slug)) {
      throw new Error("slug 已被占用");
    }
    const ts = now();
    const item: PortfolioItemDto = {
      id: rid("pf"),
      title: dto.title,
      slug: dto.slug,
      summary: dto.summary,
      client: dto.client,
      industry: dto.industry,
      location: dto.location,
      year: dto.year,
      scale: dto.scale,
      coverImage: dto.coverImage,
      images: dto.images ?? [],
      content: dto.content ?? "",
      status: "DRAFT",
      sortOrder: dto.sortOrder ?? 0,
      createdAt: ts,
      updatedAt: ts,
    };
    portfolioItems = [item, ...portfolioItems];
    return { ...item };
  },

  async updatePortfolioItem(id: string, dto: UpsertPortfolioItemDto): Promise<PortfolioItemDto> {
    await delay(180);
    const item = portfolioItems.find((i) => i.id === id);
    if (!item) throw new NotFoundError("案例不存在");
    if (dto.slug !== item.slug && portfolioItems.some((i) => i.slug === dto.slug)) {
      throw new Error("slug 已被占用");
    }
    // 与后端同口径:只覆盖显式传了的字段。
    if (dto.title !== undefined) item.title = dto.title;
    if (dto.slug !== undefined) item.slug = dto.slug;
    if (dto.summary !== undefined) item.summary = dto.summary || undefined;
    if (dto.client !== undefined) item.client = dto.client || undefined;
    if (dto.industry !== undefined) item.industry = dto.industry || undefined;
    if (dto.location !== undefined) item.location = dto.location || undefined;
    if (dto.year !== undefined) item.year = dto.year;
    if (dto.scale !== undefined) item.scale = dto.scale || undefined;
    if (dto.coverImage !== undefined) item.coverImage = dto.coverImage || undefined;
    if (dto.images !== undefined) item.images = dto.images;
    if (dto.content !== undefined) item.content = dto.content;
    if (dto.sortOrder !== undefined) item.sortOrder = dto.sortOrder;
    item.updatedAt = now();
    return { ...item };
  },

  async setPortfolioStatus(id: string, dto: SetPortfolioStatusDto): Promise<PortfolioItemDto> {
    await delay(160);
    const item = portfolioItems.find((i) => i.id === id);
    if (!item) throw new NotFoundError("案例不存在");
    item.status = dto.status;
    if (dto.status === "PUBLISHED") {
      item.publishedAt = now();
      // 演示态也冻结快照:发布后改标题,前台仍显示发布时的内容。
      portfolioPublished.set(item.id, { ...item });
    } else if (dto.status === "SCHEDULED") {
      item.publishedAt = dto.publishAt ?? now();
    } else {
      item.publishedAt = undefined;
      portfolioPublished.delete(item.id);
    }
    item.updatedAt = now();
    return { ...item };
  },

  async deletePortfolioItem(id: string) {
    await delay(150);
    const item = portfolioItems.find((i) => i.id === id);
    if (!item) throw new NotFoundError("案例不存在");
    item.deletedAt = now();
    return { deleted: true as const };
  },

  async restorePortfolioItem(id: string): Promise<PortfolioItemDto> {
    await delay(150);
    const item = portfolioItems.find((i) => i.id === id);
    if (!item) throw new NotFoundError("案例不存在");
    item.deletedAt = undefined;
    return { ...item };
  },

  async getPublicPortfolio(_tenantSlug?: string, query: any = {}) {
    await delay(140);
    let rows = [...portfolioPublished.values()].filter((i) => {
      const live = portfolioItems.find((x) => x.id === i.id);
      return live && !live.deletedAt && live.status === "PUBLISHED";
    });
    if (query.industry) rows = rows.filter((i) => i.industry === query.industry);
    rows.sort((a, b) => b.sortOrder - a.sortOrder);
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const items = rows.slice((page - 1) * pageSize, page * pageSize).map((i) => {
      const { content: _c, translations: _t, deletedAt: _d, seoMetaId: _s, ...rest } = i;
      return rest as PublicPortfolioListItem;
    });
    return { items, total: rows.length, page, pageSize };
  },

  async getPublicPortfolioItem(slug: string): Promise<PublicPortfolioDetail> {
    await delay(140);
    const snap = [...portfolioPublished.values()].find((i) => i.slug === slug);
    if (!snap) throw new NotFoundError("案例不存在");
    const live = portfolioItems.find((x) => x.id === snap.id);
    if (!live || live.deletedAt || live.status !== "PUBLISHED") {
      throw new NotFoundError("案例不存在");
    }
    return { ...snap };
  },

  async getPublicPortfolioIndustries(): Promise<PortfolioIndustryStat[]> {
    await delay(120);
    const acc = new Map<string, number>();
    for (const i of portfolioPublished.values()) {
      const live = portfolioItems.find((x) => x.id === i.id);
      if (!live || live.deletedAt || live.status !== "PUBLISHED") continue;
      if (!i.industry) continue;
      acc.set(i.industry, (acc.get(i.industry) ?? 0) + 1);
    }
    return [...acc.entries()]
      .map(([industry, count]) => ({ industry, count }))
      .sort((a, b) => b.count - a.count);
  },
  // ---- CRM 线索(演示态:过滤/分页/流水/漏斗均按真实口径算)----
  async listLeads(query?: LeadListQuery): Promise<LeadListResult> {
    await delay(160);
    let rows = [...leads];
    if (query?.stage) rows = rows.filter((l) => l.stage === query.stage);
    if (query?.source) rows = rows.filter((l) => l.source === query.source);
    if (query?.ownerUserId) {
      rows =
        query.ownerUserId === "unassigned"
          ? rows.filter((l) => !l.owner)
          : rows.filter((l) => l.owner?.userId === query.ownerUserId);
    }
    if (query?.q) {
      const q = query.q.trim().toLowerCase();
      rows = rows.filter((l) =>
        [l.buyerName, l.buyerEmail, l.buyerCompany ?? ""].some((v) =>
          v.toLowerCase().includes(q),
        ),
      );
    }
    rows.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt));
    const total = rows.length;
    const offset = Math.max(query?.offset ?? 0, 0);
    const limit = Math.min(Math.max(query?.limit ?? 50, 1), 200);
    return { items: rows.slice(offset, offset + limit).map(stripLead), total };
  },

  async getLead(id: string): Promise<LeadDetailDto> {
    await delay(140);
    const lead = leads.find((l) => l.id === id);
    if (!lead) throw new NotFoundError("线索不存在");
    return structuredClone(lead);
  },

  async createLead(dto: CreateLeadDto): Promise<LeadDto> {
    await delay(180);
    const ts = now();
    const lead: LeadDetailDto = {
      id: rid("lead"),
      source: "MANUAL",
      buyerName: dto.buyerName,
      buyerEmail: dto.buyerEmail,
      buyerCompany: dto.buyerCompany,
      buyerPhone: dto.buyerPhone,
      stage: "NEW",
      owner: dto.ownerUserId ? LEAD_OWNER : undefined,
      value: dto.value,
      currency: dto.currency ?? "USD",
      createdAt: ts,
      stageChangedAt: ts,
      lastActivityAt: ts,
      activities: [
        {
          id: rid("act"),
          type: "CREATED",
          toStage: "NEW",
          body: dto.note ?? "手工建单",
          actor: LEAD_OWNER,
          createdAt: ts,
        },
      ],
    };
    leads = [lead, ...leads];
    return stripLead(lead);
  },

  async updateLead(id: string, dto: UpdateLeadDto): Promise<LeadDetailDto> {
    await delay(180);
    const lead = leads.find((l) => l.id === id);
    if (!lead) throw new NotFoundError("线索不存在");
    const ts = now();

    if (dto.stage && dto.stage !== lead.stage) {
      lead.activities.unshift({
        id: rid("act"),
        type: "STAGE_CHANGE",
        fromStage: lead.stage,
        toStage: dto.stage,
        actor: LEAD_OWNER,
        createdAt: ts,
      });
      lead.stage = dto.stage;
      lead.stageChangedAt = ts;
      lead.closedAt = dto.stage === "WON" || dto.stage === "LOST" ? ts : undefined;
    }
    if (dto.ownerUserId !== undefined) {
      const next = dto.ownerUserId ? LEAD_OWNER : undefined;
      if (next?.userId !== lead.owner?.userId) {
        lead.activities.unshift({
          id: rid("act"),
          type: "OWNER_CHANGE",
          body: next ? "负责人变更为 " + next.email : "取消负责人分配",
          actor: LEAD_OWNER,
          createdAt: ts,
        });
        lead.owner = next;
      }
    }
    if (dto.value !== undefined) lead.value = dto.value ?? undefined;
    if (dto.currency !== undefined) lead.currency = dto.currency;
    if (dto.buyerCompany !== undefined) lead.buyerCompany = dto.buyerCompany;
    if (dto.buyerPhone !== undefined) lead.buyerPhone = dto.buyerPhone;
    if (dto.lostReason !== undefined) lead.lostReason = dto.lostReason;
    if (dto.note) {
      lead.activities.unshift({
        id: rid("act"),
        type: "NOTE",
        body: dto.note,
        actor: LEAD_OWNER,
        createdAt: ts,
      });
    }
    lead.lastActivityAt = ts;
    return structuredClone(lead);
  },

  async addLeadNote(id: string, dto: AddLeadNoteDto): Promise<LeadDetailDto> {
    await delay(160);
    const lead = leads.find((l) => l.id === id);
    if (!lead) throw new NotFoundError("线索不存在");
    const ts = now();
    lead.activities.unshift({
      id: rid("act"),
      type: "NOTE",
      body: dto.body,
      actor: LEAD_OWNER,
      createdAt: ts,
    });
    lead.lastActivityAt = ts;
    return structuredClone(lead);
  },

  async getLeadFunnel(from?: string, to?: string): Promise<LeadFunnelReport> {
    await delay(200);
    const toDate = to ? new Date(to) : new Date();
    const fromDate = from
      ? new Date(from)
      : new Date(toDate.getTime() - 90 * 86_400_000);
    const rows = leads.filter((l) => {
      const t = new Date(l.createdAt).getTime();
      return t >= fromDate.getTime() && t < toDate.getTime();
    });

    const total = rows.length;
    const won = rows.filter((l) => l.stage === "WON").length;
    const lost = rows.filter((l) => l.stage === "LOST").length;
    const stages = LEAD_STAGES.map((stage) => {
      const reached = rows.filter((l) => leadReached(l, stage)).length;
      return {
        stage,
        current: rows.filter((l) => l.stage === stage).length,
        reached,
        reachedRate: total ? round4(reached / total) : 0,
      };
    });

    const group = (
      keyOf: (l: LeadDetailDto) => string,
      labelOf: (k: string) => string,
    ) => {
      const acc = new Map<string, { total: number; won: number }>();
      for (const l of rows) {
        const key = keyOf(l);
        const cur = acc.get(key) ?? { total: 0, won: 0 };
        cur.total += 1;
        if (l.stage === "WON") cur.won += 1;
        acc.set(key, cur);
      }
      return [...acc.entries()]
        .map(([key, v]) => ({
          key,
          label: labelOf(key),
          total: v.total,
          won: v.won,
          winRate: v.total ? round4(v.won / v.total) : 0,
        }))
        .sort((a, b) => b.total - a.total);
    };

    const closed = rows.filter((l) => l.closedAt);
    return {
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
      total,
      won,
      lost,
      open: total - won - lost,
      winRate: total ? round4(won / total) : 0,
      wonValue: rows
        .filter((l) => l.stage === "WON")
        .reduce((acc, l) => acc + (l.value ?? 0), 0),
      avgHoursToClose: closed.length
        ? round4(
            closed.reduce(
              (acc, l) =>
                acc +
                (new Date(l.closedAt!).getTime() -
                  new Date(l.createdAt).getTime()) /
                  3_600_000,
              0,
            ) / closed.length,
          )
        : undefined,
      stages,
      bySource: group(
        (l) => l.source,
        (k) => k,
      ),
      byOwner: group(
        (l) => l.owner?.userId ?? "unassigned",
        (k) => (k === "unassigned" ? "未分配" : LEAD_OWNER.name ?? LEAD_OWNER.email),
      ),
    };
  },

  async getPlatformSubscription(tenantId: string): Promise<SubscriptionDto> {
    const tenant = tenants.find((item) => item.id === tenantId);
    if (!tenant) throw new NotFoundError("Workspace not found");
    return mockSubscription(tenant);
  },

  async updatePlatformSubscription(
    tenantId: string,
    dto: UpdateSubscriptionDto,
  ): Promise<SubscriptionDto> {
    const index = tenants.findIndex((item) => item.id === tenantId);
    if (index < 0) throw new NotFoundError("Workspace not found");
    if (dto.planKey) tenants[index] = { ...tenants[index], plan: dto.planKey };
    const state = mockSubscriptionState.get(tenantId) ?? { status: "ACTIVE" as const, version: 1 };
    mockSubscriptionState.set(tenantId, {
      status: dto.status ?? state.status,
      version: state.version + 1,
    });
    return mockSubscription(tenants[index]);
  },

  // ---- tenant member management (OWNER) ----
  async listMembers(): Promise<MemberDto[]> {
    await delay(140);
    return members.map((m) => ({ ...m }));
  },

  async inviteMember(dto: InviteMemberDto): Promise<MemberDto> {
    await delay(200);
    const email = dto.email.trim().toLowerCase();
    const existing = members.find((m) => m.email.toLowerCase() === email);
    if (existing) throw new Error("该邮箱已是成员"); // mirror backend 409
    // New user MUST carry an initial password (>=10), else backend 400.
    if (!dto.initialPassword || dto.initialPassword.length < 10) {
      throw new Error("新用户需设置初始密码（至少 10 位）");
    }
    const created: MemberDto = {
      membershipId: rid("mem"),
      userId: rid("user"),
      email: dto.email.trim(),
      role: dto.role,
    };
    members = [...members, created];
    memberPw[created.membershipId] = dto.initialPassword;
    saveMembers();
    saveMemberPw();
    return { ...created };
  },

  async updateMemberRole(dto: UpdateMemberRoleDto): Promise<MemberDto> {
    await delay(160);
    let updated: MemberDto | undefined;
    members = members.map((m) => {
      if (m.membershipId !== dto.membershipId) return m;
      updated = { ...m, role: dto.role };
      return updated;
    });
    if (!updated) throw new NotFoundError("成员不存在");
    saveMembers();
    return { ...updated };
  },

  async resetMemberPassword(dto: ResetMemberPasswordDto): Promise<void> {
    await delay(180);
    if (!dto.newPassword || dto.newPassword.length < 10) throw new Error("密码至少 10 位");
    const member = members.find((m) => m.membershipId === dto.membershipId);
    if (!member) throw new NotFoundError("成员不存在");
    memberPw[dto.membershipId] = dto.newPassword;
    saveMemberPw();
  },

  async removeMember(membershipId: string): Promise<void> {
    await delay(180);
    const member = members.find((m) => m.membershipId === membershipId);
    if (!member) throw new NotFoundError("成员不存在");
    // mirror backend: cannot remove the last OWNER.
    if (member.role === "OWNER" && members.filter((m) => m.role === "OWNER").length <= 1) {
      throw new Error("不能移除最后一个 OWNER");
    }
    members = members.filter((m) => m.membershipId !== membershipId);
    delete memberPw[membershipId];
    saveMembers();
    saveMemberPw();
  },

  // ---- self-service: change own password ----
  async changePassword(dto: ChangePasswordDto): Promise<void> {
    await delay(200);
    if (!dto.newPassword || dto.newPassword.length < 10) throw new Error("新密码至少 10 位");
    const email = (currentSessionEmail() ?? "").toLowerCase();
    if (!email) throw new Error("未登录");

    // Platform principal? Validate against the override-or-constant password.
    if (email === PLATFORM_EMAIL.toLowerCase() || email === SALES_EMAIL.toLowerCase()) {
      const fallback = email === PLATFORM_EMAIL.toLowerCase() ? PLATFORM_PASSWORD : SALES_PASSWORD;
      const current = platformPw[email] ?? fallback;
      if (dto.oldPassword !== current) throw new Error("旧密码不正确"); // mirror 401
      platformPw[email] = dto.newPassword;
      savePlatformPw();
      return;
    }

    // Tenant member: validate + rotate in the member password map.
    const member = members.find((m) => m.email.toLowerCase() === email);
    if (!member) throw new Error("未登录");
    if (memberPw[member.membershipId] !== dto.oldPassword) throw new Error("旧密码不正确");
    memberPw[member.membershipId] = dto.newPassword;
    saveMemberPw();
  },

  // ---- custom domains (ADMIN+) ----
  async listDomains(): Promise<DomainDto[]> {
    await delay(140);
    return domains.map((d) => ({ ...d }));
  },

  async addDomain(dto: CreateDomainDto): Promise<DomainDto> {
    await delay(200);
    const hostname = dto.hostname.trim().toLowerCase();
    if (!isFqdn(hostname)) throw new Error("请输入合法的域名（如 www.acme.com）"); // mirror 400
    if (domains.some((d) => d.hostname.toLowerCase() === hostname)) {
      throw new Error("该域名已被占用"); // mirror 409
    }
    const created: DomainDto = {
      id: rid("dom"),
      hostname,
      status: "PENDING",
      // 第一步只给 TXT:加了不影响客户现有网站和邮箱。
      // CNAME 要等证书签好(READY)才下发 —— 提前给就退化成会中断的老流程了。
      certReady: false,
      // 根域(acme.com)不能用普通 CNAME,前端要给不同指引 ——
      // mock 也得如实反映,否则调 UI 时看不到那一支。
      isApex: !hostname.startsWith("www.") && hostname.split(".").length === 2,
      wwwAlternative:
        !hostname.startsWith("www.") && hostname.split(".").length === 2
          ? `www.${hostname}`
          : undefined,
      records: [
        {
          purpose: "OWNERSHIP",
          type: "TXT",
          name: `_cf-custom-hostname.${hostname}`,
          value: "mock-ownership-token",
          hint: "证明这个域名是你的。加这条不会影响你现在的网站和邮箱。",
        },
        {
          purpose: "CERT",
          type: "TXT",
          name: `_acme-challenge.${hostname}`,
          value: "mock-dcv-token",
          hint: "用来申请 HTTPS 证书。同样不影响现有网站和邮箱。",
        },
      ],
      cnameTarget: MOCK_CNAME_TARGET,
      sslStatus: "pending_validation",
      createdAt: now(),
    };
    domains = [created, ...domains];
    saveDomains();
    return { ...created };
  },

  async refreshDomain(id: string): Promise<DomainDto> {
    await delay(220);
    let updated: DomainDto | undefined;
    domains = domains.map((d) => {
      if (d.id !== id) return d;
      // Simulate CF provisioning: a PENDING domain becomes ACTIVE on refresh so
      // the demo shows the full flow. ACTIVE/ERROR are returned unchanged.
      updated =
        d.status === "PENDING"
          ? { ...d, status: "ACTIVE", sslStatus: "active" }
          : { ...d };
      return updated;
    });
    if (!updated) throw new NotFoundError("域名不存在");
    saveDomains();
    return { ...updated };
  },

  async deleteDomain(id: string): Promise<void> {
    await delay(180);
    const domain = domains.find((d) => d.id === id);
    if (!domain) throw new NotFoundError("域名不存在");
    domains = domains.filter((d) => d.id !== id);
    saveDomains();
  },

  async getSite(): Promise<SiteDto> {
    await delay(120);
    return { ...site };
  },

  async updateSite(dto: UpdateSiteDto): Promise<SiteDto> {
    await delay(160);
    site = { ...site, ...dto };
    saveState();
    return { ...site };
  },

  // ---- 行业模板 v2(mock:真后端落地;mock 给可演示数据 + 设 site.modules) ----
  async enrichBlueprint() {
    await delay(120);
    // mock 里当作"跑过但没改动":真实行为受额度和模型输出影响,
    // 假装成功会让前端在 mock 下显示一条与线上不符的成功提示。
    return { copyLocalized: false, heroImaged: false };
  },
  async listBlueprints() {
    await delay(80);
    const heroPrev = (h: string, s: string): BlockNode[] => [
      { id: rid("blk"), type: "hero", variant: "split", props: { heading: h, subheading: s } },
      { id: rid("blk"), type: "features", variant: "grid-3", props: { heading: "Highlights", items: [{ title: "A", desc: "" }, { title: "B", desc: "" }, { title: "C", desc: "" }] } },
    ];
    return [
      { key: "b2b-classic", label: "B2B 定制现货展示", fit: "外贸 / 制造 / 批发，有产品目录与询价流程", modules: ["products", "quote", "priceTier", "customerGroup", "blog", "portfolio", "pages", "forms"] as ModuleId[], defaultSkin: "pro-blue" as SkinId, preview: heroPrev("Custom & In-Stock Manufacturing", "Low MOQ, OEM/ODM, fast lead times.") },
      { key: "blog-editorial", label: "博客 · 作品集", fit: "博客 / 内容 / 媒体 / 作品集，以文章和案例为主", modules: ["blog", "portfolio", "pages", "forms"] as ModuleId[], defaultSkin: "mono-ink" as SkinId, preview: heroPrev("Words & Work", "Essays, notes, and selected projects.") },
      { key: "corp-clean", label: "企业官网", fit: "咨询 / 服务 / 机构官网，重品牌介绍不重产品目录", modules: ["pages", "blog", "forms"] as ModuleId[], defaultSkin: "corp-calm" as SkinId, preview: heroPrev("Reliable Solutions for Growing Businesses", "Consulting, delivery, and support.") },
    ];
  },
  async listSkins() {
    await delay(80);
    const mk = (id: SkinId, label: string, primary: string, bg: string, navLayout: string, heroLayout: string, cardLayout: string, variantFamily: Record<string, string>) =>
      ({ id, label, tokens: { primary, bg }, layout: { navLayout, heroLayout, cardLayout }, variantFamily });
    return [
      mk("pro-blue", "专业蓝(B2B)", "#2563EB", "#F8FAFC", "split", "split", "bordered", { hero: "split", features: "stat-row" }),
      mk("mono-ink", "极简黑白(博客)", "#111111", "#FFFFFF", "center", "minimal", "sharp", { hero: "minimal", features: "list-rows" }),
      mk("corp-calm", "沉稳企业(官网)", "#0F766E", "#F7F9F9", "left", "centered", "soft", { hero: "centered", features: "grid-3" }),
      mk("warm-trust", "暖色亲和", "#C2410C", "#FFFBF5", "center", "card", "soft", { hero: "card", features: "grid-2" }),
      mk("tech-dark", "科技深色", "#6366F1", "#0B0B0F", "center", "fullbleed", "bordered", { hero: "fullbleed", features: "grid-3" }),
      mk("bold-studio", "大胆现代", "#DB2777", "#FFFFFF", "split", "fullbleed", "soft", { hero: "fullbleed", features: "stat-row" }),
    ];
  },
  async applyBlueprint(key: string) {
    await delay(300);
    const bps = await this.listBlueprints();
    const bp = bps.find((b) => b.key === key) ?? bps[0];
    site = { ...site, modules: bp.modules };
    saveState();
    return { applied: bp.key, skin: bp.defaultSkin, pagesCreated: 0, modules: bp.modules };
  },
  async applySkin(skinId: string) {
    await delay(200);
    return { skin: skinId, themeId: "theme_" + Math.random().toString(36).slice(2, 8) };
  },

  async getThemes(): Promise<ThemeConfigDto[]> {
    await delay(120);
    return themes.map((t) => ({ ...t }));
  },

  async createTheme(dto: UpsertThemeConfigDto): Promise<ThemeConfigDto> {
    await delay(160);
    const created: ThemeConfigDto = {
      id: "theme_" + Math.random().toString(36).slice(2, 8),
      name: dto.name,
      templateKey: dto.templateKey,
      tokens: dto.tokens,
      assets: dto.assets,
      version: 1,
      isDefault: !!dto.setDefault,
    };
    if (dto.setDefault) themes = themes.map((t) => ({ ...t, isDefault: false }));
    themes = [...themes, created];
    saveState();
    return { ...created };
  },

  async updateTheme(id: string, dto: Partial<UpsertThemeConfigDto>): Promise<ThemeConfigDto> {
    await delay(160);
    themes = themes.map((t) =>
      t.id === id
        ? { ...t, ...dto, tokens: dto.tokens ?? t.tokens, version: t.version + 1 }
        : dto.setDefault
          ? { ...t, isDefault: false }
          : t,
    );
    const updated = themes.find((t) => t.id === id);
    if (!updated) throw new Error("主题不存在");
    saveState();
    return { ...updated };
  },

  // 租户「选模板」: 镜像真实 GET /admin/templates —— 只暴露已上架(isPublished)模板。
  async getTemplates(): Promise<TemplateDto[]> {
    await delay(120);
    return templates.filter((t) => t.isPublished).map((t) => ({ ...t }));
  },

  async getRuntimeConfig(): Promise<SiteRuntimeConfig> {
    await delay(120);
    return {
      site: { ...site },
      template: templateKeyOf(site.templateId),
      theme: { tokens: activeTokens(), assets: {} },
    };
  },

  // ---- products ----
  async getProducts(): Promise<ProductDto[]> {
    await delay(120);
    return biz.products.filter((p) => !p.deletedAt).map((p) => ({ ...p }));
  },

  async listProducts(query: ProductListQuery = {}): Promise<PublicList<ProductDto>> {
    await delay(120);
    const deleted = query.deleted === true;
    let items = biz.products.filter((p) => (deleted ? !!p.deletedAt : !p.deletedAt));
    if (query.status) items = items.filter((p) => p.status === query.status);
    if (query.type) items = items.filter((p) => p.type === query.type);
    if (query.categoryId) items = items.filter((p) => p.categoryId === query.categoryId);
    if (query.brandId) items = items.filter((p) => p.brandId === query.brandId);
    if (query.q) {
      const s = query.q.toLowerCase();
      items = items.filter((p) => p.title.toLowerCase().includes(s) || p.slug.toLowerCase().includes(s));
    }
    if (query.sort === "title") {
      items = [...items].sort((a, b) => a.title.localeCompare(b.title));
      if (query.dir === "desc") items.reverse();
    }
    const total = items.length;
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const slice = items.slice((page - 1) * pageSize, page * pageSize).map((p) => ({ ...p }));
    return { items: slice, total, page, pageSize };
  },

  async createProduct(dto: UpsertProductDto): Promise<ProductDto> {
    await delay(160);
    if (biz.products.some((p) => p.slug === dto.slug)) throw new Error("slug 已存在");
    const created: ProductDto = {
      id: rid("prod"),
      ...dto,
      type: dto.type ?? "IN_STOCK",
      status: "DRAFT",
      variants: dto.variants.map((v) => ({ ...v, id: v.id ?? rid("v") })),
    };
    biz.products = [created, ...biz.products];
    saveBiz();
    return { ...created };
  },

  async updateProduct(id: string, dto: UpsertProductDto): Promise<ProductDto> {
    await delay(160);
    let updated: ProductDto | undefined;
    biz.products = biz.products.map((p) => {
      if (p.id !== id) return p;
      updated = {
        ...p,
        ...dto,
        variants: dto.variants.map((v) => ({ ...v, id: v.id ?? rid("v") })),
      };
      return updated;
    });
    if (!updated) throw new Error("产品不存在");
    saveBiz();
    return { ...updated };
  },

  async setProductStatus(id: string, dto: SetProductStatusDto): Promise<ProductDto> {
    await delay(140);
    if (dto.status === "SCHEDULED" && !dto.publishAt) throw new Error("定时发布需填 publishAt");
    let updated: ProductDto | undefined;
    biz.products = biz.products.map((p) => {
      if (p.id !== id) return p;
      updated = {
        ...p,
        status: dto.status,
        publishedAt: dto.status === "PUBLISHED" ? now() : dto.status === "SCHEDULED" ? dto.publishAt : p.publishedAt,
      };
      return updated;
    });
    if (!updated) throw new Error("产品不存在");
    saveBiz();
    return { ...updated };
  },

  // 产品多语言译文 (覆盖式;仅合并该语言传入的字段)
  async setProductTranslations(id: string, dto: SetTranslationsDto): Promise<ProductDto> {
    await delay(160);
    let updated: ProductDto | undefined;
    biz.products = biz.products.map((p) => {
      if (p.id !== id) return p;
      const translations = { ...(p.translations ?? {}) };
      translations[dto.locale] = { ...(translations[dto.locale] ?? {}), ...dto.fields };
      updated = { ...p, translations };
      return updated;
    });
    if (!updated) throw new NotFoundError("产品不存在");
    saveBiz();
    return { ...updated };
  },

  async deleteProduct(id: string): Promise<{ id: string }> {
    await delay(120);
    biz.products = biz.products.map((p) => (p.id === id ? { ...p, deletedAt: now() } : p));
    saveBiz();
    return { id };
  },
  async restoreProduct(id: string): Promise<ProductDto> {
    await delay(120);
    let updated: ProductDto | undefined;
    biz.products = biz.products.map((p) => {
      if (p.id !== id) return p;
      updated = { ...p, deletedAt: undefined };
      return updated;
    });
    if (!updated) throw new NotFoundError("产品不存在");
    saveBiz();
    return { ...updated };
  },
  async purgeProduct(id: string): Promise<{ id: string }> {
    await delay(120);
    biz.products = biz.products.filter((p) => p.id !== id);
    saveBiz();
    return { id };
  },

  // ---- categories ----
  async getCategories(): Promise<CategoryDto[]> {
    await delay(100);
    return biz.categories.map((c) => ({ ...c }));
  },

  async createCategory(dto: UpsertCategoryDto): Promise<CategoryDto> {
    await delay(140);
    if (biz.categories.some((c) => c.slug === dto.slug)) throw new Error("分类 slug 已存在");
    const created: CategoryDto = { id: rid("cat"), ...dto };
    biz.categories = [...biz.categories, created];
    saveBiz();
    return { ...created };
  },
  async updateCategory(id: string, dto: UpsertCategoryDto): Promise<CategoryDto> {
    await delay(140);
    let updated: CategoryDto | undefined;
    biz.categories = biz.categories.map((c) => {
      if (c.id !== id) return c;
      updated = { ...c, ...dto };
      return updated;
    });
    if (!updated) throw new NotFoundError("分类不存在");
    saveBiz();
    return { ...updated };
  },
  async deleteCategory(id: string): Promise<{ id: string }> {
    await delay(120);
    biz.categories = biz.categories.filter((c) => c.id !== id);
    biz.products = biz.products.map((p) => (p.categoryId === id ? { ...p, categoryId: undefined } : p));
    saveBiz();
    return { id };
  },

  // ---- brands ----
  async getBrands(): Promise<BrandDto[]> {
    await delay(100);
    return biz.brands.map((b) => ({ ...b }));
  },
  async createBrand(dto: UpsertBrandDto): Promise<BrandDto> {
    await delay(140);
    if (biz.brands.some((b) => b.slug === dto.slug)) throw new Error("品牌 slug 已存在");
    const created: BrandDto = { id: rid("brand"), ...dto };
    biz.brands = [...biz.brands, created];
    saveBiz();
    return { ...created };
  },
  async updateBrand(id: string, dto: UpsertBrandDto): Promise<BrandDto> {
    await delay(140);
    let updated: BrandDto | undefined;
    biz.brands = biz.brands.map((b) => {
      if (b.id !== id) return b;
      updated = { ...b, ...dto };
      return updated;
    });
    if (!updated) throw new NotFoundError("品牌不存在");
    saveBiz();
    return { ...updated };
  },
  async deleteBrand(id: string): Promise<{ id: string }> {
    await delay(120);
    biz.brands = biz.brands.filter((b) => b.id !== id);
    biz.products = biz.products.map((p) => (p.brandId === id ? { ...p, brandId: undefined } : p));
    saveBiz();
    return { id };
  },

  // ---- quotes / orders ----
  async getQuotes(): Promise<QuoteDto[]> {
    await delay(120);
    return biz.quotes.map((q) => ({ ...q }));
  },

  async priceQuote(id: string, dto: QuotePricingDto): Promise<QuoteDto> {
    await delay(180);
    let updated: QuoteDto | undefined;
    biz.quotes = biz.quotes.map((q) => {
      if (q.id !== id) return q;
      const items = q.items.map((it) => {
        const priced = dto.items.find((d) => d.productId === it.productId);
        return { ...it, unitPrice: priced?.unitPrice ?? it.unitPrice };
      });
      updated = {
        ...q,
        items,
        status: "QUOTED",
        total: computeQuoteTotal(items, q.incoterm),
      };
      return updated;
    });
    if (!updated) throw new Error("询价不存在");
    saveBiz();
    return { ...updated };
  },

  async quoteToOrder(id: string): Promise<OrderDto> {
    await delay(180);
    const quote = biz.quotes.find((q) => q.id === id);
    if (!quote) throw new Error("询价不存在");
    if (quote.status !== "QUOTED") throw new Error("仅已报价的询价可转订单");
    const order: OrderDto = {
      id: rid("order"),
      quoteId: quote.id,
      status: "DRAFT",
      total: quote.total ?? computeQuoteTotal(quote.items, quote.incoterm),
      createdAt: now(),
    };
    biz.orders = [order, ...biz.orders];
    biz.quotes = biz.quotes.map((q) => (q.id === id ? { ...q, status: "ACCEPTED" } : q));
    saveBiz();
    return { ...order };
  },

  async getOrders(): Promise<OrderDto[]> {
    await delay(120);
    return biz.orders.map((o) => ({ ...o }));
  },

  async updateOrderStatus(id: string, status: OrderStatus): Promise<OrderDto> {
    await delay(140);
    let updated: OrderDto | undefined;
    biz.orders = biz.orders.map((o) => {
      if (o.id !== id) return o;
      updated = { ...o, status };
      return updated;
    });
    if (!updated) throw new Error("订单不存在");
    saveBiz();
    return { ...updated };
  },

  // ---- posts ----
  async getPosts(): Promise<PostDto[]> {
    await delay(120);
    return biz.posts.filter((p) => !p.deletedAt).map((p) => ({ ...p }));
  },

  async listPosts(query: PostListQuery = {}): Promise<PublicList<PostDto>> {
    await delay(120);
    const deleted = query.deleted === true;
    let items = biz.posts.filter((p) => (deleted ? !!p.deletedAt : !p.deletedAt));
    if (query.status) items = items.filter((p) => p.status === query.status);
    if (query.categoryId) items = items.filter((p) => p.categoryIds.includes(query.categoryId!));
    if (query.q) {
      const s = query.q.toLowerCase();
      items = items.filter((p) => p.title.toLowerCase().includes(s) || p.slug.toLowerCase().includes(s));
    }
    if (query.sort === "title") {
      items = [...items].sort((a, b) => a.title.localeCompare(b.title));
      if (query.dir === "desc") items.reverse();
    }
    const total = items.length;
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
    const slice = items.slice((page - 1) * pageSize, page * pageSize).map((p) => ({ ...p }));
    return { items: slice, total, page, pageSize };
  },

  async createPost(dto: UpsertPostDto): Promise<PostDto> {
    await delay(160);
    if (biz.posts.some((p) => p.slug === dto.slug)) throw new Error("slug 已存在");
    const created: PostDto = {
      id: rid("post"),
      ...dto,
      status: "DRAFT",
      categoryIds: dto.categoryIds ?? [],
      tagIds: dto.tagIds ?? [],
    };
    biz.posts = [created, ...biz.posts];
    saveBiz();
    return { ...created };
  },

  async updatePost(id: string, dto: UpsertPostDto): Promise<PostDto> {
    await delay(160);
    let updated: PostDto | undefined;
    biz.posts = biz.posts.map((p) => {
      if (p.id !== id) return p;
      updated = {
        ...p,
        ...dto,
        categoryIds: dto.categoryIds ?? p.categoryIds,
        tagIds: dto.tagIds ?? p.tagIds,
      };
      return updated;
    });
    if (!updated) throw new Error("文章不存在");
    saveBiz();
    return { ...updated };
  },

  async setPostStatus(id: string, dto: SetPostStatusDto): Promise<PostDto> {
    await delay(140);
    if (dto.status === "SCHEDULED" && !dto.publishAt) throw new Error("定时发布需填 publishAt");
    let updated: PostDto | undefined;
    biz.posts = biz.posts.map((p) => {
      if (p.id !== id) return p;
      updated = {
        ...p,
        status: dto.status,
        publishedAt: dto.status === "PUBLISHED" ? now() : dto.status === "SCHEDULED" ? dto.publishAt : p.publishedAt,
      };
      return updated;
    });
    if (!updated) throw new Error("文章不存在");
    saveBiz();
    return { ...updated };
  },

  // 文章多语言译文 (覆盖式;仅合并该语言传入的字段)
  async setPostTranslations(id: string, dto: SetTranslationsDto): Promise<PostDto> {
    await delay(160);
    let updated: PostDto | undefined;
    biz.posts = biz.posts.map((p) => {
      if (p.id !== id) return p;
      const translations = { ...(p.translations ?? {}) };
      translations[dto.locale] = { ...(translations[dto.locale] ?? {}), ...dto.fields };
      updated = { ...p, translations };
      return updated;
    });
    if (!updated) throw new NotFoundError("文章不存在");
    saveBiz();
    return { ...updated };
  },

  async deletePost(id: string): Promise<{ id: string }> {
    await delay(120);
    biz.posts = biz.posts.map((p) => (p.id === id ? { ...p, deletedAt: now() } : p));
    saveBiz();
    return { id };
  },
  async restorePost(id: string): Promise<PostDto> {
    await delay(120);
    let updated: PostDto | undefined;
    biz.posts = biz.posts.map((p) => {
      if (p.id !== id) return p;
      updated = { ...p, deletedAt: undefined };
      return updated;
    });
    if (!updated) throw new NotFoundError("文章不存在");
    saveBiz();
    return { ...updated };
  },
  async purgePost(id: string): Promise<{ id: string }> {
    await delay(120);
    biz.posts = biz.posts.filter((p) => p.id !== id);
    saveBiz();
    return { id };
  },

  // ---- post taxonomy ----
  async getPostCategories(): Promise<PostCategoryDto[]> {
    await delay(100);
    return biz.postCategories.map((c) => ({ ...c }));
  },

  async createPostCategory(dto: { name: string; slug: string }): Promise<PostCategoryDto> {
    await delay(140);
    if (biz.postCategories.some((c) => c.slug === dto.slug)) throw new Error("分类 slug 已存在");
    const created: PostCategoryDto = { id: rid("pc"), ...dto };
    biz.postCategories = [...biz.postCategories, created];
    saveBiz();
    return { ...created };
  },
  async updatePostCategory(id: string, dto: { name: string; slug: string }): Promise<PostCategoryDto> {
    await delay(140);
    let updated: PostCategoryDto | undefined;
    biz.postCategories = biz.postCategories.map((c) => {
      if (c.id !== id) return c;
      updated = { ...c, ...dto };
      return updated;
    });
    if (!updated) throw new NotFoundError("分类不存在");
    saveBiz();
    return { ...updated };
  },
  async deletePostCategory(id: string): Promise<{ id: string }> {
    await delay(120);
    biz.postCategories = biz.postCategories.filter((c) => c.id !== id);
    biz.posts = biz.posts.map((p) => ({ ...p, categoryIds: p.categoryIds.filter((c) => c !== id) }));
    saveBiz();
    return { id };
  },

  async getTags(): Promise<TagDto[]> {
    await delay(100);
    return biz.tags.map((t) => ({ ...t }));
  },

  async createTag(dto: { name: string; slug: string }): Promise<TagDto> {
    await delay(140);
    if (biz.tags.some((t) => t.slug === dto.slug)) throw new Error("标签 slug 已存在");
    const created: TagDto = { id: rid("tag"), ...dto };
    biz.tags = [...biz.tags, created];
    saveBiz();
    return { ...created };
  },

  // ---- unified SEO ----
  async attachSeo(dto: AttachSeoDto): Promise<SeoMetaDto> {
    await delay(160);
    const key = `${dto.target}:${dto.targetId}`;
    const saved: SeoMetaDto = { ...dto.seo, id: biz.seo[key]?.id ?? rid("seo") };
    biz.seo[key] = saved;
    // reflect the link back on the entity so the panel can prefill next time
    if (dto.target === "product") {
      biz.products = biz.products.map((p) =>
        p.id === dto.targetId ? { ...p, seoMetaId: saved.id } : p,
      );
    } else {
      biz.posts = biz.posts.map((p) =>
        p.id === dto.targetId ? { ...p, seoMetaId: saved.id } : p,
      );
    }
    saveBiz();
    return { ...saved };
  },

  // ---- pages (content.contract) ----
  async getPages(): Promise<PageDto[]> {
    await delay(120);
    return biz.pages.map((p) => ({ ...p }));
  },

  async getPage(id: string): Promise<PageDto> {
    await delay(100);
    const p = biz.pages.find((x) => x.id === id);
    if (!p) throw new NotFoundError("页面不存在");
    return { ...p };
  },

  async createPage(dto: UpsertPageDto): Promise<PageDto> {
    await delay(160);
    if (biz.pages.some((p) => p.slug === dto.slug)) throw new Error("slug 已存在");
    const created: PageDto = { id: rid("page"), ...dto, renderMode: dto.renderMode ?? "blocks", status: "DRAFT" };
    biz.pages = [created, ...biz.pages];
    saveBiz();
    return { ...created };
  },

  async updatePage(id: string, dto: UpsertPageDto): Promise<PageDto> {
    await delay(160);
    let updated: PageDto | undefined;
    biz.pages = biz.pages.map((p) => {
      if (p.id !== id) return p;
      updated = { ...p, ...dto };
      return updated;
    });
    if (!updated) throw new NotFoundError("页面不存在");
    saveBiz();
    return { ...updated };
  },

  async setPageStatus(id: string, dto: SetPageStatusDto): Promise<PageDto> {
    await delay(140);
    if (dto.status === "SCHEDULED" && !dto.publishAt) throw new Error("定时发布需填 publishAt");
    let updated: PageDto | undefined;
    biz.pages = biz.pages.map((p) => {
      if (p.id !== id) return p;
      updated = {
        ...p,
        status: dto.status,
        publishedAt: dto.status === "PUBLISHED" ? now() : dto.status === "SCHEDULED" ? dto.publishAt : p.publishedAt,
      };
      return updated;
    });
    if (!updated) throw new NotFoundError("页面不存在");
    saveBiz();
    return { ...updated };
  },

  // 页面多语言译文 (覆盖式; 仅合并该语言传入的字段)
  async setPageTranslations(id: string, dto: SetTranslationsDto): Promise<PageDto> {
    await delay(160);
    let updated: PageDto | undefined;
    biz.pages = biz.pages.map((p) => {
      if (p.id !== id) return p;
      const translations = { ...(p.translations ?? {}) };
      translations[dto.locale] = { ...(translations[dto.locale] ?? {}), ...dto.fields };
      updated = { ...p, translations };
      return updated;
    });
    if (!updated) throw new NotFoundError("页面不存在");
    saveBiz();
    return { ...updated };
  },

  // ---- 可复用自定义模板 · 平台库 (SUPER_ADMIN) ----
  async getPlatformCustomTemplates(): Promise<CustomTemplateDto[]> {
    await delay(120);
    return biz.customTemplates.map((t) => ({ ...t }));
  },

  async getPlatformCustomTemplate(id: string): Promise<CustomTemplateDto> {
    await delay(100);
    const t = biz.customTemplates.find((x) => x.id === id);
    if (!t) throw new NotFoundError("模板不存在");
    return { ...t };
  },

  async createPlatformCustomTemplate(dto: UpsertCustomTemplateDto): Promise<CustomTemplateDto> {
    await delay(160);
    if (biz.customTemplates.some((t) => t.key === dto.key)) throw new Error("key 已存在(全局唯一)");
    const created: CustomTemplateDto = {
      id: rid("ctpl"),
      key: dto.key,
      name: dto.name,
      customHtml: dto.customHtml,
      customCss: dto.customCss,
      isPublished: false,
      updatedAt: now(),
    };
    biz.customTemplates = [created, ...biz.customTemplates];
    saveBiz();
    return { ...created };
  },

  async updatePlatformCustomTemplate(id: string, dto: UpsertCustomTemplateDto): Promise<CustomTemplateDto> {
    await delay(160);
    if (biz.customTemplates.some((t) => t.key === dto.key && t.id !== id)) throw new Error("key 已存在(全局唯一)");
    let updated: CustomTemplateDto | undefined;
    biz.customTemplates = biz.customTemplates.map((t) => {
      if (t.id !== id) return t;
      updated = { ...t, key: dto.key, name: dto.name, customHtml: dto.customHtml, customCss: dto.customCss, updatedAt: now() };
      return updated;
    });
    if (!updated) throw new NotFoundError("模板不存在");
    saveBiz();
    return { ...updated };
  },

  async setPlatformCustomTemplatePublish(id: string, dto: SetCustomTemplatePublishDto): Promise<CustomTemplateDto> {
    await delay(120);
    let updated: CustomTemplateDto | undefined;
    biz.customTemplates = biz.customTemplates.map((t) => {
      if (t.id !== id) return t;
      updated = { ...t, isPublished: dto.isPublished, updatedAt: now() };
      return updated;
    });
    if (!updated) throw new NotFoundError("模板不存在");
    saveBiz();
    return { ...updated };
  },

  async deletePlatformCustomTemplate(id: string): Promise<void> {
    await delay(120);
    const before = biz.customTemplates.length;
    biz.customTemplates = biz.customTemplates.filter((t) => t.id !== id);
    if (biz.customTemplates.length === before) throw new NotFoundError("模板不存在");
    // onDelete SetNull:解绑引用页(回退内联)。
    biz.pages = biz.pages.map((p) =>
      p.customTemplateId === id ? { ...p, customTemplateId: null } : p,
    );
    saveBiz();
  },

  // ---- 租户 picker (ADMIN+): 仅已发布 ----
  async getCustomTemplates(): Promise<PublishedCustomTemplateItem[]> {
    await delay(100);
    return biz.customTemplates
      .filter((t) => t.isPublished)
      .map((t) => ({ id: t.id, key: t.key, name: t.name, updatedAt: t.updatedAt }));
  },

  // ---- forms (content.contract) ----
  async getForms(): Promise<FormDto[]> {
    await delay(120);
    return biz.forms.map((f) => ({ ...f }));
  },

  async getForm(id: string): Promise<FormDto> {
    await delay(100);
    const f = biz.forms.find((x) => x.id === id);
    if (!f) throw new NotFoundError("表单不存在");
    return { ...f };
  },

  async createForm(dto: UpsertFormDto): Promise<FormDto> {
    await delay(160);
    if (biz.forms.some((f) => f.slug === dto.slug)) throw new Error("slug 已存在");
    const created: FormDto = { id: rid("form"), name: dto.name, slug: dto.slug, fields: dto.fields };
    biz.forms = [created, ...biz.forms];
    saveBiz();
    return { ...created };
  },

  async updateForm(id: string, dto: UpsertFormDto): Promise<FormDto> {
    await delay(160);
    let updated: FormDto | undefined;
    biz.forms = biz.forms.map((f) => {
      if (f.id !== id) return f;
      updated = { ...f, name: dto.name, slug: dto.slug, fields: dto.fields };
      return updated;
    });
    if (!updated) throw new NotFoundError("表单不存在");
    saveBiz();
    return { ...updated };
  },

  async getFormSubmissions(id: string): Promise<FormSubmissionDto[]> {
    await delay(140);
    if (!biz.forms.some((f) => f.id === id)) throw new NotFoundError("表单不存在");
    return biz.submissions
      .filter((s) => s.formId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((s) => ({ ...s }));
  },

  // ---- media ----
  async getMedia(): Promise<MediaAssetDto[]> {
    await delay(120);
    return biz.media.map((m) => ({ ...m }));
  },

  async uploadMedia(file: File, alt?: string): Promise<MediaAssetDto> {
    await delay(260);
    // In mock we cannot persist a blob URL across reloads, so use a stable
    // app-owned sample while still echoing the real filename/size/mime.
    const created: MediaAssetDto = {
      id: rid("media"),
      url: "/showcase/seed-oem-guide.webp",
      mimeType: file.type || "application/octet-stream",
      alt: alt || file.name,
      size: file.size,
    };
    biz.media = [created, ...biz.media];
    saveBiz();
    return { ...created };
  },

  async updateMedia(id: string, dto: Partial<CreateMediaDto>): Promise<MediaAssetDto> {
    await delay(140);
    let updated: MediaAssetDto | undefined;
    biz.media = biz.media.map((m) => {
      if (m.id !== id) return m;
      updated = { ...m, ...dto };
      return updated;
    });
    if (!updated) throw new Error("媒体不存在");
    saveBiz();
    return { ...updated };
  },

  // ---- public storefront READ (mirrors /site/*: only PUBLISHED, paginated) ----
  async getPublicProducts(q: PublicListQuery & { category?: string } = {}): Promise<PublicList<ProductDto>> {
    await delay(120);
    let items = biz.products.filter((p) => p.status === "PUBLISHED");
    if (q.category) {
      const cat = biz.categories.find((c) => c.slug === q.category);
      items = items.filter((p) => p.categoryId === cat?.id);
    }
    // 命中 translations[lang] 覆盖 title/description(镜像后端公开读叠加)。
    return paginate(
      items.map((p) => overlayTranslations({ ...p }, q.lang, ["title", "description"])),
      q.page,
      q.pageSize,
    );
  },

  async getPublicProduct(slug: string, _tenantSlug?: string, lang?: string): Promise<PublicProductDetail> {
    await delay(120);
    const p = biz.products.find((x) => x.slug === slug && x.status === "PUBLISHED");
    if (!p) throw new NotFoundError("产品不存在或未发布");
    const seo = biz.seo[`product:${p.id}`];
    const localized = overlayTranslations({ ...p }, lang, ["title", "description"]);
    return { ...localized, ...(seo ? { seo } : {}) };
  },

  async getPublicCategories(): Promise<CategoryDto[]> {
    await delay(80);
    return biz.categories.map((c) => ({ ...c }));
  },

  async getPublicPosts(q: PublicListQuery = {}): Promise<PublicList<PublicPostListItem>> {
    await delay(120);
    const items = biz.posts
      .filter((p) => p.status === "PUBLISHED")
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
      // 列表 title/excerpt 可本地化(content 不在列表载荷内)
      .map((p) => overlayTranslations({ ...p }, q.lang, ["title", "excerpt"]))
      // list payload omits content (matches PublicPostListItem)
      .map(({ content: _content, ...rest }) => rest as PublicPostListItem);
    return paginate(items, q.page, q.pageSize);
  },

  async getPublicPost(slug: string, _tenantSlug?: string, lang?: string): Promise<PublicPostDetail> {
    await delay(120);
    const p = biz.posts.find((x) => x.slug === slug && x.status === "PUBLISHED");
    if (!p) throw new NotFoundError("文章不存在或未发布");
    const seo = biz.seo[`post:${p.id}`];
    const localized = overlayTranslations({ ...p }, lang, ["title", "excerpt", "content"]);
    return { ...localized, ...(seo ? { seo } : {}) };
  },

  // 公开页面读 (仅 PUBLISHED; 命中 translations[lang] 覆盖 title/content)
  async getPublicPage(slug: string, _tenantSlug?: string, lang?: string): Promise<PageDto> {
    await delay(120);
    const p = biz.pages.find((x) => x.slug === slug && x.status === "PUBLISHED");
    if (!p) throw new NotFoundError("页面不存在或未发布");
    // 生效解析(镜像后端读路径):custom 页绑定已发布模板 → 用模板内容覆盖内联。
    let eff = { ...p };
    if (p.renderMode === "custom" && p.customTemplateId) {
      const tpl = biz.customTemplates.find((t) => t.id === p.customTemplateId && t.isPublished);
      if (tpl) eff = { ...eff, customHtml: tpl.customHtml, customCss: tpl.customCss };
    }
    return overlayTranslations(eff, lang, ["title", "content"]);
  },

  // 公开表单定义读 (任意已建表单都可对外渲染)
  async getPublicForm(slug: string): Promise<FormDto> {
    await delay(120);
    const f = biz.forms.find((x) => x.slug === slug);
    if (!f) throw new NotFoundError("表单不存在");
    return { ...f };
  },

  // 公开表单提交 (按字段定义做必填校验, 镜像后端)
  async submitForm(slug: string, dto: SubmitFormDto): Promise<FormSubmissionDto> {
    await delay(220);
    const form = biz.forms.find((x) => x.slug === slug);
    if (!form) throw new NotFoundError("表单不存在");
    const data = dto.data ?? {};
    for (const f of form.fields) {
      if (f.required && !(data[f.key] ?? "").trim()) {
        throw new Error(`请填写「${f.label}」`);
      }
      if (f.type === "email" && (data[f.key] ?? "").trim()) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data[f.key].trim())) {
          throw new Error(`「${f.label}」邮箱格式不正确`);
        }
      }
    }
    const created: FormSubmissionDto = {
      id: rid("sub"),
      formId: form.id,
      data: { ...data },
      createdAt: now(),
    };
    biz.submissions = [created, ...biz.submissions];
    saveBiz();
    return { ...created };
  },

  async createQuote(dto: CreateQuoteDto): Promise<QuoteDto> {
    await delay(220);
    if (!dto.buyerName?.trim() || !dto.buyerEmail?.trim()) throw new Error("请填写姓名与邮箱");
    if (!dto.items?.length) throw new Error("请至少选择一个产品数量");
    const created: QuoteDto = {
      id: rid("quote"),
      buyerName: dto.buyerName,
      buyerEmail: dto.buyerEmail,
      incoterm: dto.incoterm,
      currency: dto.currency ?? "USD",
      status: "PENDING",
      items: dto.items.map((it) => ({ ...it, unitPrice: "0" })),
      createdAt: now(),
    };
    biz.quotes = [created, ...biz.quotes];
    saveBiz();
    return { ...created };
  },

  // ---- AI (mock: deducts credits, throws 402 when empty) ----
  async aiContent(dto: AiGenerateContentDto): Promise<AiGenerateResult> {
    await delay(600);
    aiCharge("content");
    const tone = dto.tone ? `（${dto.tone}语气）` : "";
    const kindLabel =
      dto.kind === "article" ? "文章" : dto.kind === "marketing" ? "营销文案" : "产品描述";
    const text = [
      `${kindLabel}${tone}：${dto.brief}`,
      "",
      `这是一段由 AI 生成的示例${kindLabel}。围绕「${dto.brief}」展开，突出核心卖点与价值主张，` +
        "语言流畅、结构清晰，适合直接填入编辑器后再做润色。",
      "",
      "• 要点一：明确目标受众与使用场景。",
      "• 要点二：强调差异化优势与可信证据。",
      "• 要点三：以清晰的行动号召收尾。",
    ].join("\n");
    return { text };
  },

  async aiSeo(dto: AiSeoMetaDto): Promise<AiSeoMetaResult> {
    await delay(500);
    aiCharge("seo");
    const base = dto.title.trim() || "未命名";
    return {
      metaTitle: `${base} | 专业${dto.target === "product" ? "产品" : "内容"}`,
      metaDesc: `了解「${base}」的核心信息。${
        dto.content ? dto.content.replace(/\s+/g, " ").slice(0, 80) : "为搜索引擎优化的示例描述。"
      }`,
      keywords: [base, dto.target === "product" ? "采购" : "指南", "OEM", "批发", "定制"].slice(0, 5),
    };
  },

  async aiTopics(dto: AiTopicDto): Promise<AiTopicResult> {
    await delay(500);
    aiCharge("topic");
    const count = Math.min(Math.max(1, dto.count ?? 5), 10);
    const angles = ["新手入门", "趋势洞察", "实操清单", "成本对比", "案例拆解", "避坑指南"];
    const topics = Array.from({ length: count }, (_, i) => ({
      title: `${dto.industry}行业选题 ${i + 1}：${angles[i % angles.length]}`,
      angle: angles[i % angles.length],
      score: Math.round((95 - i * 5) * 10) / 10,
    }));
    return { topics };
  },

  async aiProductOptimize(dto: AiProductOptimizeDto): Promise<AiProductOptimizeResult> {
    await delay(600);
    aiCharge("product_opt");
    return {
      title: `${dto.title.trim()}｜厂家直供 · 支持定制`,
      description:
        (dto.description?.trim() ? dto.description.trim() + "\n\n" : "") +
        `【AI 优化】围绕「${dto.title.trim()}」补充材质、工艺、MOQ 与交期等买家最关心的信息，提升转化。`,
      suggestions: [
        "标题中加入核心关键词与卖点（如材质/工艺）。",
        "描述补充 MOQ、交期、认证等 B2B 买家关注项。",
        "为变体补全 SKU 与清晰的属性命名。",
      ],
    };
  },

  // ---- 多语言翻译 (mock) ----
  async aiTranslate(dto: AiTranslateDto): Promise<AiTranslateResult> {
    await delay(500);
    aiCharge("translate");
    const text = dto.text.trim();
    if (!text) return { text: "" };
    return { text: `[译→${dto.targetLang}] ${text}` };
  },

  // ---- AI 整站生成 (mock: 真后端会建草稿; mock 这里也插入草稿产品/文章) ----
  async aiGenerateSite(dto: AiGenerateSiteDto): Promise<AiGenerateSiteResult> {
    await delay(1200);
    aiCharge("site_gen");
    const productCount = Math.min(Math.max(0, dto.productCount ?? 3), 8);
    const postCount = Math.min(Math.max(0, dto.postCount ?? 2), 5);
    const base = dto.businessDesc.trim().slice(0, 20) || "示例业务";
    const stamp = Math.random().toString(36).slice(2, 6);
    for (let i = 0; i < productCount; i++) {
      const created: ProductDto = {
        id: rid("prod"),
        title: `${base} 示例产品 ${i + 1}`,
        slug: `ai-prod-${stamp}-${i + 1}`,
        description: `由 AI 根据「${dto.businessDesc.trim()}」生成的示例产品草稿。`,
        status: "DRAFT",
        type: "IN_STOCK",
        categoryId: undefined,
        moq: 100,
        leadTime: "20-25 天",
        variants: [{ id: rid("v"), sku: `AI-${stamp}-${i + 1}`, attrs: {}, basePrice: "9.90" }],
      };
      biz.products = [created, ...biz.products];
    }
    for (let i = 0; i < postCount; i++) {
      const created: PostDto = {
        id: rid("post"),
        title: `${base} 示例文章 ${i + 1}`,
        slug: `ai-post-${stamp}-${i + 1}`,
        excerpt: "AI 生成的示例文章草稿。",
        content: `# ${base}\n\n这是一篇由 AI 根据业务描述生成的示例文章草稿，可直接编辑润色后发布。`,
        status: "DRAFT",
        categoryIds: [],
        tagIds: [],
      };
      biz.posts = [created, ...biz.posts];
    }
    saveBiz();
    return {
      themeId: undefined,
      productsCreated: productCount,
      postsCreated: postCount,
      pagesCreated: 0,
      summary: `已根据业务描述生成 ${productCount} 个产品与 ${postCount} 篇文章草稿，请到产品/文章页查看并完善后发布。`,
    };
  },

  // ---- 向导式整站生成 (mock: 真后端经 LLM; mock 给可演示假数据) ----
  // step1 理解需求: 回业务理解摘要 + 几条澄清问题 + 建议站名 (只读不扣库)。
  async siteBrief(dto: AiSiteBriefRequestDto): Promise<AiSiteBriefDto> {
    await delay(700);
    aiCharge("site_gen");
    const desc = dto.businessDesc.trim();
    const short = desc.slice(0, 24) || "你的业务";
    return {
      brief:
        `根据你的描述，这是一家围绕「${short}」展开的业务。` +
        `核心是把主营产品/服务清晰呈现给目标客户，并通过内容与询价引导转化。` +
        `建议站点以产品展示 + 信任背书 + 询价入口为主线。`,
      questions: [
        "目标客户主要是 B2B 采购商还是 C 端消费者？",
        "希望首页最先突出哪一点：产品力、价格优势、还是定制能力？",
        "是否需要多语言（如中英双语）站点？",
        "有没有期望的品牌色调或风格参考？",
      ],
      suggestedName: short.length > 12 ? short.slice(0, 12) : `${short} 优选`,
    };
  },

  // step2 生成多套风格方案 (只读不扣库): 3 套不同主色/风格/structure。
  async siteProposals(dto: AiSiteProposalsRequestDto): Promise<AiSiteProposalsDto> {
    await delay(900);
    aiCharge("site_gen");
    const count = Math.min(Math.max(2, dto.count ?? 3), 3);
    const short = dto.businessDesc.trim().slice(0, 16) || "品牌";
    const all: AiSiteProposal[] = [
      {
        id: "p1",
        name: "现代极简",
        style: "minimal / 留白 / 无衬线",
        description: "大量留白与克制的色彩，突出产品本身，适合追求质感与专业感的品牌。",
        theme: { primary: "#2A4FDD", bg: "#0F172A" },
        sampleHeadline: `${short}，把简单做到极致`,
        structure: ["首页 Hero", "核心产品", "为什么选我们", "客户案例", "询价表单", "页脚"],
      },
      {
        id: "p2",
        name: "活力商务",
        style: "bold / 高饱和 / 卡片化",
        description: "鲜明主色搭配卡片布局，信息层级清晰，适合主打增长与转化的外贸/批发业务。",
        theme: { primary: "#0EA5E9", bg: "#FFFFFF" },
        sampleHeadline: `${short}，助你的生意快人一步`,
        structure: ["首页 Hero", "产品分类网格", "数据/资质背书", "热门文章", "联系/询价", "页脚"],
      },
      {
        id: "p3",
        name: "沉稳高端",
        style: "elegant / 深色 / 衬线标题",
        description: "深色基调与衬线标题营造高端感，适合定制、精品或注重品牌调性的业务。",
        theme: { primary: "#D4AF37", bg: "#111111" },
        sampleHeadline: `${short}，专为高要求而生`,
        structure: ["首页 Hero", "精选系列", "品牌故事", "工艺/定制", "预约咨询", "页脚"],
      },
    ];
    return { proposals: all.slice(0, count) };
  },

  // step3 选定方案落地 (mock: 真建主题 + 产品/文章草稿并回 result)。
  async siteApply(dto: AiSiteApplyRequestDto): Promise<AiGenerateSiteResult> {
    await delay(1200);
    aiCharge("site_gen");
    const productCount = Math.min(Math.max(0, dto.productCount ?? 3), 8);
    const postCount = Math.min(Math.max(0, dto.postCount ?? 2), 5);
    const base = dto.businessDesc.trim().slice(0, 20) || "示例业务";
    const stamp = Math.random().toString(36).slice(2, 6);

    // 按选定方案建一个主题 (mock: 用 proposal.theme 的主色/背景)。
    const theme: ThemeConfigDto = {
      id: "theme_" + Math.random().toString(36).slice(2, 8),
      name: `${dto.proposal.name}（AI 生成）`,
      templateKey: "b2b-classic",
      tokens: { primary: dto.proposal.theme.primary, bg: dto.proposal.theme.bg },
      version: 1,
      isDefault: false,
    };
    themes = [...themes, theme];
    saveState();

    for (let i = 0; i < productCount; i++) {
      const created: ProductDto = {
        id: rid("prod"),
        title: `${base} 示例产品 ${i + 1}`,
        slug: `ai-prod-${stamp}-${i + 1}`,
        description: `由 AI 按「${dto.proposal.name}」方案生成的示例产品草稿。`,
        status: "DRAFT",
        type: "IN_STOCK",
        categoryId: undefined,
        moq: 100,
        leadTime: "20-25 天",
        variants: [{ id: rid("v"), sku: `AI-${stamp}-${i + 1}`, attrs: {}, basePrice: "9.90" }],
      };
      biz.products = [created, ...biz.products];
    }
    for (let i = 0; i < postCount; i++) {
      const created: PostDto = {
        id: rid("post"),
        title: `${base} 示例文章 ${i + 1}`,
        slug: `ai-post-${stamp}-${i + 1}`,
        excerpt: "AI 生成的示例文章草稿。",
        content: `# ${base}\n\n这是一篇按「${dto.proposal.name}」方案生成的示例文章草稿，可编辑润色后发布。`,
        status: "DRAFT",
        categoryIds: [],
        tagIds: [],
      };
      biz.posts = [created, ...biz.posts];
    }
    saveBiz();
    return {
      themeId: theme.id,
      productsCreated: productCount,
      postsCreated: postCount,
      pagesCreated: 0,
      summary:
        `已按「${dto.proposal.name}」方案创建主题，并生成 ${productCount} 个产品与 ${postCount} 篇文章草稿，` +
        `请到产品/文章页完善后发布，主题已在「站点 & 主题」可启用。`,
    };
  },

  // ---- AI 生图 (mock: 本地示例图 + MediaAsset) ----
  async aiImage(dto: AiImageDto): Promise<AiImageResult> {
    await delay(900);
    aiCharge("image");
    const created: MediaAssetDto = {
      id: rid("media"),
      url: "/showcase/seed-canvas-tote.webp",
      mimeType: "image/webp",
      width: 1200,
      height: 1200,
      alt: dto.prompt.slice(0, 80),
      size: 30000,
    };
    biz.media = [created, ...biz.media];
    saveBiz();
    return { mediaId: created.id, url: created.url };
  },

  // ---- 一键换风格 (mock: 真后端经 LLM 重排+换变体; mock 仅倒序演示「换了风格」, 文案不动) ----
  async aiRestyle(dto: AiRestyleBlocksDto): Promise<AiRestyleResult> {
    await delay(700);
    aiCharge("agent");
    return { blocks: [...dto.blocks].reverse() };
  },

  // ---- 字段级 ✦AI 文案 (mock: 真后端经 LLM; mock 给可演示草稿) ----
  async aiComposeField(dto: AiComposeFieldDto): Promise<AiComposeFieldResult> {
    await delay(500);
    aiCharge("content");
    const base = dto.current?.trim()
      ? `${dto.current.trim()}（AI 润色示例）`
      : `AI 为「${dto.fieldLabel}」生成的示例文案`;
    return { text: base.slice(0, dto.maxLen ?? 200) };
  },

  // ---- 公开访客聊天 (mock: 套话 reply; 额度不足 -> 友好「客服暂不可用」) ----
  async aiChat(dto: AiChatDto): Promise<AiChatResult> {
    await delay(500);
    if (ai.credits < AI_CALL_COST) {
      return { reply: "客服暂不可用，请稍后再试或直接留言询价，我们会尽快回复。" };
    }
    aiCharge("chat");
    return {
      reply: `您好！关于「${dto.message.trim().slice(0, 30)}」，我们支持小批量定制，起订量通常为 100 件起，交期约 20-30 天。需要的话可以留下联系方式，由销售为您报价。`,
    };
  },

  async aiBalance(): Promise<AiBalanceDto> {
    await delay(120);
    return { aiCredits: ai.credits };
  },

  async aiUsage(): Promise<AiUsageDto[]> {
    await delay(140);
    return ai.usage.map((u) => ({ ...u }));
  },

  // 租户自助用量看板: 从本地 usage 日志汇总 byFeature + 近 20 条 + lowCredits。
  async getAiUsageSummary(): Promise<AiUsageSummaryDto> {
    await delay(160);
    const byFeatureMap = new Map<string, FeatureUsageStat>();
    let totalConsumed = 0;
    for (const u of ai.usage) {
      totalConsumed += u.creditsConsumed;
      const cur = byFeatureMap.get(u.feature) ?? { feature: u.feature, credits: 0, calls: 0 };
      cur.credits += u.creditsConsumed;
      cur.calls += 1;
      byFeatureMap.set(u.feature, cur);
    }
    const byFeature = [...byFeatureMap.values()].sort((a, b) => b.credits - a.credits);
    return {
      balance: ai.credits,
      totalConsumed,
      byFeature,
      recent: ai.usage.slice(0, 20).map((u) => ({ ...u })),
      lowCredits: ai.credits < AI_LOW_CREDITS,
    };
  },

  // ---- AI Agent 执行层 (mock: 真后端会用 LLM 产计划; mock 用规则解析常见指令) ----
  async agentTools(): Promise<AgentToolDef[]> {
    await delay(120);
    return AGENT_TOOLS.map((t) => ({ ...t }));
  },

  // plan: 只规划不写。消耗 agent 额度 (额度不足 -> 402 友好提示)。
  // 根据自然语言生成「打折 -> set_product_price + 可选 create_page」类计划;
  // 看不懂的指令返回 clarification 引导补充。
  async agentPlan(dto: AgentPlanRequestDto): Promise<AgentPlanDto> {
    await delay(700);
    aiCharge("agent");
    return buildAgentPlan(dto.message ?? "");
  },

  // execute: 用户确认后的动作集, 逐条真的改 mock 数据并返回结果 (不另扣额度)。
  async agentExecute(dto: AgentExecuteRequestDto): Promise<AgentExecuteResultDto> {
    await delay(600);
    const results: AgentActionResult[] = (dto.actions ?? []).map((a) => runMockAgentAction(a));
    saveBiz();
    return { results };
  },

  // ---- 计量产品化: 费率透明 ----
  async getAiPricing(): Promise<AiPricingDto> {
    await delay(140);
    return buildPricing();
  },

  // ---- 充值申请闭环 (租户层) ----
  async createTopupRequest(dto: CreateTopupRequestDto): Promise<TopupRequestDto> {
    await delay(220);
    if (!Number.isFinite(dto.amount) || dto.amount <= 0) {
      throw new Error("申请额度需为正整数");
    }
    const created: TopupRequestDto = {
      id: rid("topup"),
      tenantId: "tenant_demo",
      tenantSlug: SEED_SLUG,
      tenantName: "Demo Co.",
      amount: Math.floor(dto.amount),
      packageId: dto.packageId,
      note: dto.note?.trim() || undefined,
      status: "PENDING",
      createdAt: now(),
    };
    topups = [created, ...topups];
    saveTopups();
    return { ...created };
  },

  async listTopupRequests(): Promise<TopupRequestDto[]> {
    await delay(140);
    // 租户自己的历史: mock 只有一个租户, 直接全量返回。
    return topups
      .filter((t) => t.tenantId === "tenant_demo")
      .map((t) => ({ ...t }));
  },

  // ---- 充值申请审批 (平台层) ----
  async platformListTopupRequests(status?: TopupStatus): Promise<TopupRequestDto[]> {
    await delay(160);
    return topups
      .filter((t) => !status || t.status === status)
      .map((t) => ({ ...t }));
  },

  async reviewTopupRequest(id: string, dto: ReviewTopupDto): Promise<TopupRequestDto> {
    await delay(220);
    const existing = topups.find((t) => t.id === id);
    if (!existing) throw new NotFoundError("充值申请不存在");
    if (existing.status !== "PENDING") {
      throw new Error("该申请已处理，不能重复审批"); // mirror 409
    }
    if (dto.approve) {
      const actual = dto.amount ?? existing.amount;
      if (!Number.isInteger(actual) || actual <= 0) throw new Error("发放额必须为正整数");
      // 发放: 加到同一 AI 余额, 让租户页刷新看到余额上涨。
      ai.credits += actual;
      saveAi();
    }
    let updated: TopupRequestDto | undefined;
    topups = topups.map((t) => {
      if (t.id !== id) return t;
      updated = {
        ...t,
        // 批准且改了额度时, amount 反映实际发放额 (与后端事务一致)。
        amount: dto.approve ? (dto.amount ?? t.amount) : t.amount,
        status: dto.approve ? "APPROVED" : "REJECTED",
        reviewedAt: now(),
      };
      return updated;
    });
    saveTopups();
    return { ...(updated as TopupRequestDto) };
  },

  // ---- 引导注册 / 开通申请 ----
  async createSignupApplication(dto: CreateSignupApplicationDto): Promise<SignupApplicationReceipt> {
    await delay(260);
    // 蜜罐命中: 静默丢弃, 但照样回一张"已收到"(机器人看不出差别)。
    if (dto.website) return { id: rid("app"), status: "RECEIVED" };
    if (!dto.companyName?.trim() || !dto.contactName?.trim() || !/^\S+@\S+\.\S+$/.test(dto.email ?? "")) {
      throw new Error("请填写公司名、联系人和有效邮箱"); // mirror 400
    }
    const reseller = dto.ref
      ? resellers.find((r) => r.slug === dto.ref && r.status === "ACTIVE")
      : undefined;
    const created: SignupApplicationDto = {
      id: rid("app"),
      companyName: dto.companyName.trim(),
      industry: dto.industry,
      businessDesc: dto.businessDesc?.trim() || null,
      contactName: dto.contactName.trim(),
      email: dto.email.trim().toLowerCase(),
      phone: dto.phone?.trim() || null,
      wechat: dto.wechat?.trim() || null,
      planIntent: dto.planIntent ?? null,
      status: "PENDING",
      note: null,
      tenantId: null,
      tenantSlug: null,
      reseller: reseller ? { id: reseller.id, slug: reseller.slug, name: reseller.name } : null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: now(),
    };
    signups = [created, ...signups];
    saveSignups();
    return { id: created.id, status: "RECEIVED" };
  },

  async listSignupApplications(status?: SignupApplicationStatus): Promise<SignupApplicationDto[]> {
    await delay(160);
    return signups.filter((a) => !status || a.status === status).map((a) => ({ ...a }));
  },

  async getSignupApplication(id: string): Promise<SignupApplicationDto> {
    await delay(120);
    const found = signups.find((a) => a.id === id);
    if (!found) throw new NotFoundError("申请不存在");
    return { ...found };
  },

  async updateSignupApplication(id: string, dto: UpdateSignupApplicationDto): Promise<SignupApplicationDto> {
    await delay(200);
    const existing = signups.find((a) => a.id === id);
    if (!existing) throw new NotFoundError("申请不存在");
    if (existing.status === "ACTIVATED") throw new Error("已开通的申请不能再改状态"); // mirror 409
    let updated: SignupApplicationDto | undefined;
    signups = signups.map((a) => {
      if (a.id !== id) return a;
      updated = {
        ...a,
        status: dto.status ?? a.status,
        note: dto.note !== undefined ? dto.note : a.note,
        reviewedBy: currentSessionUserId(),
        reviewedAt: now(),
      };
      return updated;
    });
    saveSignups();
    return { ...(updated as SignupApplicationDto) };
  },

  async activateSignupApplication(id: string, dto: ActivateSignupApplicationDto): Promise<SignupApplicationDto> {
    await delay(320);
    const existing = signups.find((a) => a.id === id);
    if (!existing) throw new NotFoundError("申请不存在");
    if (existing.status === "ACTIVATED") throw new Error("该申请已开通"); // mirror 409
    if (existing.status === "REJECTED") throw new Error("已拒绝的申请不能开通");
    // ownerEmail 固定取申请邮箱, 与后端一致; 前端不传。
    const tenant = await this.createTenant({
      slug: dto.slug,
      name: dto.name,
      ownerEmail: existing.email,
      ownerPassword: dto.ownerPassword,
      plan: dto.plan ?? "free",
      contactName: dto.contactName,
      contactPhone: dto.contactPhone,
      contactEmail: existing.email,
    });
    let updated: SignupApplicationDto | undefined;
    signups = signups.map((a) => {
      if (a.id !== id) return a;
      updated = {
        ...a,
        status: "ACTIVATED",
        note: dto.note !== undefined ? dto.note : a.note,
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        reviewedBy: currentSessionUserId(),
        reviewedAt: now(),
      };
      return updated;
    });
    saveSignups();
    return { ...(updated as SignupApplicationDto) };
  },

  async grantAiCredits(tenantId: string, amount: number): Promise<AiBalanceDto> {
    await delay(200);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("充值额度需为正整数");
    const add = Math.floor(amount);
    ai.credits += add;
    saveAi();
    // 同步该租户详情里的余额, 让租户详情面板的 AI 余额随充值上涨。
    const extra = tenantExtra[tenantId];
    if (extra) {
      extra.aiCredits += add;
      saveTenantExtra();
    }
    return { aiCredits: ai.credits };
  },

  // 平台用量/收入报表: mock 用本地 usage 汇总消耗, 用 tenants 列表造 topTenants,
  // 发放/成本造合理样例值, 让报表页的卡片/列表/条形全部有数。
  async getPlatformAiReport(): Promise<PlatformAiReportDto> {
    await delay(180);
    const byFeatureMap = new Map<string, FeatureUsageStat>();
    let totalCreditsConsumed = 0;
    for (const u of ai.usage) {
      totalCreditsConsumed += u.creditsConsumed;
      const cur = byFeatureMap.get(u.feature) ?? { feature: u.feature, credits: 0, calls: 0 };
      cur.credits += u.creditsConsumed;
      cur.calls += 1;
      byFeatureMap.set(u.feature, cur);
    }
    const byFeature = [...byFeatureMap.values()].sort((a, b) => b.credits - a.credits);

    // topTenants: 当前租户用真实余额/消耗, 其余租户造样例消耗。
    const topTenants = tenants
      .map((t, i) => ({
        tenantId: t.id,
        slug: t.slug,
        name: t.name,
        consumed: t.slug === SEED_SLUG ? totalCreditsConsumed : Math.max(0, 180 - i * 40),
        balance: t.slug === SEED_SLUG ? ai.credits : Math.max(0, 500 - i * 120),
      }))
      .sort((a, b) => b.consumed - a.consumed);

    const aggregateConsumed = topTenants.reduce((s, t) => s + t.consumed, 0);
    // 发放(收入代理): 取消耗的约 1.6 倍 + 本地余额, 造一个高于消耗的发放量。
    const totalCreditsGranted = Math.round(aggregateConsumed * 1.6) + ai.credits + 1000;

    return {
      totalCreditsConsumed: aggregateConsumed,
      totalCreditsGranted,
      // 估算供应商成本(微美元): 每 credit 约 $0.004 -> 4000 微美元/credit。
      totalCostMicroUsd: aggregateConsumed * 4000,
      byFeature,
      byProvider: [
        { provider: "gemini", credits: Math.round(aggregateConsumed * 0.6), calls: Math.round(ai.usage.length * 0.6) + 12 },
        { provider: "claude", credits: Math.round(aggregateConsumed * 0.3), calls: Math.round(ai.usage.length * 0.3) + 6 },
        { provider: "openai", credits: Math.round(aggregateConsumed * 0.1), calls: Math.round(ai.usage.length * 0.1) + 2 },
      ],
      topTenants,
    };
  },

  // ---- 平台 API 配置 (SUPER_ADMIN; key 只回掩码) ----
  async getAiConfig(): Promise<AppConfigDto> {
    await delay(140);
    return {
      defaultProvider: aicfg.defaultProvider,
      providers: {
        claude: keyStatus("claude"),
        openai: keyStatus("openai"),
        gemini: keyStatus("gemini"),
      },
      claudeModel: aicfg.models.claude,
      openaiModel: aicfg.models.openai,
      geminiModel: aicfg.models.gemini,
      creditsPer1kTokens: aicfg.creditsPer1kTokens,
    };
  },

  async updateAiConfig(dto: UpdateAppConfigDto): Promise<AppConfigDto> {
    await delay(220);
    if (dto.defaultProvider) {
      aicfg.defaultProvider = dto.defaultProvider as ProviderId;
    }
    // key:省略=不动;非空=写 DB;空串=清除 DB key(回退 env)。
    const applyKey = (p: ProviderId, value: string | undefined) => {
      if (value === undefined) return;
      if (value === "") delete aicfg.dbKeys[p];
      else aicfg.dbKeys[p] = value;
    };
    applyKey("claude", dto.claudeApiKey);
    applyKey("openai", dto.openaiApiKey);
    applyKey("gemini", dto.geminiApiKey);
    // model:省略=不动;空串=清除(走默认)。
    const applyModel = (p: ProviderId, value: string | undefined) => {
      if (value === undefined) return;
      if (value.trim() === "") delete aicfg.models[p];
      else aicfg.models[p] = value.trim();
    };
    applyModel("claude", dto.claudeModel);
    applyModel("openai", dto.openaiModel);
    applyModel("gemini", dto.geminiModel);
    if (dto.creditsPer1kTokens !== undefined) {
      // 0 = 清除回退默认。
      aicfg.creditsPer1kTokens =
        dto.creditsPer1kTokens === 0 ? DEFAULT_CREDITS_PER_1K : dto.creditsPer1kTokens;
    }
    saveAiCfg();
    return this.getAiConfig();
  },

  async testAiProvider(dto: TestProviderDto): Promise<TestProviderResult> {
    await delay(420);
    const key = effectiveKey(dto.provider, dto.apiKey);
    if (!key) {
      return { ok: false, error: "未配置该供应商的 API key" };
    }
    // crude validity heuristic so an obviously bad key shows the error UX.
    if (key.trim().length < 12 || key.trim().toLowerCase().includes("invalid")) {
      return { ok: false, error: "无效的 API key（认证失败）" };
    }
    return { ok: true, latencyMs: 90 + Math.floor(Math.random() * 120) };
  },

  // ---- B2B 后台: 客户分组 ----
  async listCustomerGroups(): Promise<CustomerGroupDto[]> {
    await delay(160);
    recountGroups();
    return b2b.groups.map((g) => ({ ...g }));
  },

  async createCustomerGroup(dto: UpsertCustomerGroupDto): Promise<CustomerGroupDto> {
    await delay(200);
    if (!dto.name?.trim()) throw new Error("分组名称必填");
    assertGroupSlug(dto.slug);
    if (b2b.groups.some((g) => g.slug === dto.slug)) throw new Error("该 slug 已被占用");
    const g: CustomerGroupDto = {
      id: rid("grp"),
      name: dto.name.trim(),
      slug: dto.slug,
      note: dto.note?.trim() || undefined,
      customerCount: 0,
    };
    b2b.groups = [...b2b.groups, g];
    saveB2B();
    return { ...g };
  },

  async updateCustomerGroup(id: string, dto: UpsertCustomerGroupDto): Promise<CustomerGroupDto> {
    await delay(200);
    const g = b2b.groups.find((x) => x.id === id);
    if (!g) throw new NotFoundError("分组不存在");
    if (!dto.name?.trim()) throw new Error("分组名称必填");
    assertGroupSlug(dto.slug);
    if (b2b.groups.some((x) => x.slug === dto.slug && x.id !== id)) throw new Error("该 slug 已被占用");
    g.name = dto.name.trim();
    g.slug = dto.slug;
    g.note = dto.note?.trim() || undefined;
    saveB2B();
    return { ...g };
  },

  async deleteCustomerGroup(id: string): Promise<void> {
    await delay(180);
    const g = b2b.groups.find((x) => x.id === id);
    if (!g) throw new NotFoundError("分组不存在");
    // 解除买家与该组的绑定(移出分组),并清掉该组的阶梯价。
    b2b.customers = b2b.customers.map((c) =>
      c.groupId === id ? { ...c, groupId: undefined, groupName: undefined } : c,
    );
    for (const k of Object.keys(b2b.tiers)) {
      if (k.startsWith(`${id}:`)) delete b2b.tiers[k];
    }
    b2b.groups = b2b.groups.filter((x) => x.id !== id);
    recountGroups();
    saveB2B();
  },

  // ---- B2B 后台: 买家账号 ----
  async listCustomers(): Promise<CustomerDto[]> {
    await delay(160);
    return b2b.customers.map((c) => ({ ...c }));
  },

  async createCustomer(dto: CreateCustomerDto): Promise<CustomerDto> {
    await delay(220);
    if (!dto.email?.trim()) throw new Error("邮箱必填");
    if (!dto.password || dto.password.length < 8) throw new Error("密码至少 8 位");
    if (b2b.customers.some((c) => c.email.toLowerCase() === dto.email.trim().toLowerCase())) {
      throw new Error("该邮箱已存在");
    }
    const group = dto.groupId ? b2b.groups.find((g) => g.id === dto.groupId) : undefined;
    const c: CustomerDto = {
      id: rid("cust"),
      email: dto.email.trim(),
      name: dto.name?.trim() || undefined,
      groupId: group?.id,
      groupName: group?.name,
      status: "ACTIVE",
      createdAt: now(),
    };
    b2b.customers = [c, ...b2b.customers];
    b2b.customerPw[c.id] = dto.password;
    recountGroups();
    saveB2B();
    return { ...c };
  },

  async updateCustomer(id: string, dto: UpdateCustomerDto): Promise<CustomerDto> {
    await delay(200);
    const c = b2b.customers.find((x) => x.id === id);
    if (!c) throw new NotFoundError("买家不存在");
    if (dto.name !== undefined) c.name = dto.name.trim() || undefined;
    if (dto.status) c.status = dto.status;
    if (dto.groupId !== undefined) {
      if (dto.groupId === null) {
        c.groupId = undefined;
        c.groupName = undefined;
      } else {
        const g = b2b.groups.find((x) => x.id === dto.groupId);
        if (!g) throw new Error("分组不存在");
        c.groupId = g.id;
        c.groupName = g.name;
      }
    }
    if (dto.password !== undefined) {
      if (dto.password.length < 8) throw new Error("密码至少 8 位");
      b2b.customerPw[c.id] = dto.password;
    }
    recountGroups();
    saveB2B();
    return { ...c };
  },

  async eraseCustomer(id: string): Promise<void> {
    await delay(200);
    const i = b2b.customers.findIndex((x) => x.id === id);
    if (i < 0) throw new NotFoundError("买家不存在");
    b2b.customers.splice(i, 1);
    delete b2b.customerPw[id];
    recountGroups();
    saveB2B();
  },

  async exportTenantData(): Promise<Record<string, unknown>> {
    await delay(200);
    return {
      exportedAt: new Date().toISOString(),
      counts: { customers: b2b.customers.length, groups: b2b.groups.length },
      customers: b2b.customers.map((c) => ({
        id: c.id,
        email: c.email,
        name: c.name,
        status: c.status,
      })),
    };
  },

  // ---- B2B 后台: 分组×变体 阶梯价 ----
  async getVariantPriceTiers(groupId: string, variantId: string): Promise<VariantPriceTiersDto> {
    await delay(150);
    const fv = findVariant(variantId);
    return {
      groupId,
      variantId,
      sku: fv?.variant.sku,
      basePrice: fv?.variant.basePrice,
      tiers: (b2b.tiers[tierKey(groupId, variantId)] ?? []).map((t) => ({ ...t })),
    };
  },

  async setVariantPriceTiers(dto: SetVariantPriceTiersDto): Promise<VariantPriceTiersDto> {
    await delay(220);
    if (!b2b.groups.some((g) => g.id === dto.groupId)) throw new Error("分组不存在");
    const fv = findVariant(dto.variantId);
    if (!fv) throw new NotFoundError("变体不存在");
    // 校验: minQty>=1、price 合法、minQty 唯一。
    const seen = new Set<number>();
    for (const t of dto.tiers) {
      if (!Number.isInteger(t.minQty) || t.minQty < 1) throw new Error("起订量须为 >=1 的整数");
      if (seen.has(t.minQty)) throw new Error(`起订量 ${t.minQty} 重复`);
      seen.add(t.minQty);
      if (!(Number(t.price) > 0)) throw new Error("单价须为正数");
    }
    const sorted = [...dto.tiers].sort((a, b) => a.minQty - b.minQty).map((t) => ({
      minQty: t.minQty,
      price: Number(t.price).toFixed(2),
    }));
    const key = tierKey(dto.groupId, dto.variantId);
    if (sorted.length) b2b.tiers[key] = sorted;
    else delete b2b.tiers[key]; // 空数组 = 清除
    saveB2B();
    return {
      groupId: dto.groupId,
      variantId: dto.variantId,
      sku: fv.variant.sku,
      basePrice: fv.variant.basePrice,
      tiers: sorted,
    };
  },

  async getEffectivePrice(variantId: string, qty: number, groupId: string): Promise<EffectivePriceDto> {
    await delay(120);
    const fv = findVariant(variantId);
    const basePrice = fv?.variant.basePrice ?? "0";
    const tiers = b2b.tiers[tierKey(groupId, variantId)] ?? [];
    const { unitPrice, tierApplied } = resolveTierPrice(tiers, qty, basePrice);
    return { variantId, qty, unitPrice, basePrice, tierApplied };
  },

  // ---- B2B 买家门户 (独立 customer 会话) ----
  async customerLogin(dto: CustomerLoginDto): Promise<CustomerSessionDto> {
    await delay(260);
    const c = b2b.customers.find((x) => x.email.toLowerCase() === dto.email.trim().toLowerCase());
    if (!c || b2b.customerPw[c.id] !== dto.password) throw new Error("邮箱或密码错误");
    if (c.status !== "ACTIVE") throw new Error("账号已停用，请联系供应商");
    const session: CustomerSessionDto = {
      token: `mock.customer.${c.id}.${Math.random().toString(36).slice(2, 9)}`,
      customer: {
        id: c.id,
        email: c.email,
        name: c.name,
        groupId: c.groupId,
        groupName: c.groupName,
      },
    };
    setCustomerSession(session);
    return session;
  },

  async customerMe(): Promise<CustomerSessionDto["customer"]> {
    await delay(120);
    const c = requireCustomer();
    return { id: c.id, email: c.email, name: c.name, groupId: c.groupId, groupName: c.groupName };
  },

  async portalProducts(): Promise<PortalProductPriceDto[]> {
    await delay(220);
    const c = requireCustomer();
    const groupId = c.groupId;
    // 仅 PUBLISHED 产品。每个变体按买家分组算 groupPrice + 阶梯 + MOQ。
    return biz.products
      .filter((p) => p.status === "PUBLISHED")
      .map((p) => {
        const variants: PortalVariantPriceDto[] = p.variants.map((v) => {
          const tiers = groupId ? (b2b.tiers[tierKey(groupId, v.id ?? "")] ?? []) : [];
          const moq = moqFor(tiers, p.moq);
          // groupPrice = qty=moq(最低阶梯起订量)时的有效价。
          const { unitPrice } = resolveTierPrice(tiers, moq, v.basePrice);
          return {
            variantId: v.id ?? "",
            sku: v.sku,
            attrs: v.attrs,
            basePrice: v.basePrice,
            groupPrice: unitPrice,
            tiers: tiers.map((t) => ({ ...t })),
            moq,
          };
        });
        return { productId: p.id, slug: p.slug, title: p.title, variants };
      });
  },

  async portalQuotes(): Promise<PortalQuoteDto[]> {
    await delay(180);
    const c = requireCustomer();
    return b2b.quotes
      .filter((q) => b2b.quoteOwner[q.id] === c.id)
      .map((q) => ({ ...q, items: q.items.map((it) => ({ ...it })) }));
  },

  async portalQuote(id: string): Promise<PortalQuoteDto> {
    await delay(150);
    const c = requireCustomer();
    const q = b2b.quotes.find((x) => x.id === id && b2b.quoteOwner[x.id] === c.id);
    if (!q) throw new NotFoundError("报价不存在");
    return { ...q, items: q.items.map((it) => ({ ...it })) };
  },

  async createPortalQuote(dto: CreatePortalQuoteDto): Promise<PortalQuoteDto> {
    await delay(280);
    const c = requireCustomer();
    if (!dto.items?.length) throw new Error("请至少选择一个产品数量");
    const groupId = c.groupId;
    const items = dto.items.map((line) => {
      const product = biz.products.find((p) => p.id === line.productId);
      if (!product) throw new Error("产品不存在");
      // 变体: 指定则用,否则取首个;按分组阶梯定价 + 校验 MOQ。
      const variant = line.variantId
        ? product.variants.find((v) => v.id === line.variantId)
        : product.variants[0];
      if (!variant) throw new Error(`${product.title} 无可下单变体`);
      const tiers = groupId ? (b2b.tiers[tierKey(groupId, variant.id ?? "")] ?? []) : [];
      const moq = moqFor(tiers, product.moq);
      if (line.qty < moq) throw new Error(`${product.title} 起订量 ${moq},当前 ${line.qty}`);
      const { unitPrice } = resolveTierPrice(tiers, line.qty, variant.basePrice);
      return {
        productId: product.id,
        productTitle: product.title,
        qty: line.qty,
        unitPrice,
      };
    });
    const currency = dto.currency ?? "USD";
    const incoterm = dto.incoterm ?? "FOB";
    const total = computeQuoteTotal(items, incoterm);
    const q: PortalQuoteDto = {
      id: rid("pq"),
      status: "PENDING",
      incoterm,
      currency,
      total,
      createdAt: now(),
      items,
    };
    b2b.quotes = [q, ...b2b.quotes];
    b2b.quoteOwner[q.id] = c.id;
    saveB2B();
    return { ...q, items: q.items.map((it) => ({ ...it })) };
  },

  async reorderPortalQuote(id: string): Promise<PortalQuoteDto> {
    await delay(260);
    const c = requireCustomer();
    const src = b2b.quotes.find((x) => x.id === id && b2b.quoteOwner[x.id] === c.id);
    if (!src) throw new NotFoundError("报价不存在");
    // 复制条目为新报价(沿用原单价快照,镜像后端 reorder 复制语义)。
    const q: PortalQuoteDto = {
      id: rid("pq"),
      status: "PENDING",
      incoterm: src.incoterm,
      currency: src.currency,
      total: src.total,
      createdAt: now(),
      items: src.items.map((it) => ({ ...it })),
    };
    b2b.quotes = [q, ...b2b.quotes];
    b2b.quoteOwner[q.id] = c.id;
    saveB2B();
    return { ...q, items: q.items.map((it) => ({ ...it })) };
  },

  // ---- 增长: Search Console ----
  async getInsightsStatus(): Promise<GscConnectionDto> {
    await delay(160);
    return { ...gscConn };
  },

  async connectInsights(): Promise<GscConnectionDto> {
    await delay(420);
    // 真实链路是「入队 → 后台验证 → ACTIVE」,mock 直接给终态:
    // UI 要能立刻看到接入后的样子,验证中的过渡态另有 status 轮询覆盖。
    const days = gscDays();
    gscConn = {
      status: "ACTIVE",
      siteUrl: "https://demo-factory.example/",
      lastSyncedAt: new Date().toISOString(),
      lastSyncDate: days[days.length - 1],
    };
    return { ...gscConn };
  },

  async getInsightsOverview(params): Promise<GscOverviewDto> {
    await delay(240);
    const days = gscDays(params?.from, params?.to);
    const from = days[0];
    const to = days[days.length - 1];
    const cells = gscCells(from, to);
    const [cur] = gscRollup(cells, () => "all", (_k, a) => a);

    // 上一个等长周期,用于同比;窗口外没数据时留空,UI 就不画对比。
    const span = days.length;
    const prevTo = new Date(new Date(`${from}T00:00:00Z`).getTime() - 86_400_000);
    const prevFrom = new Date(prevTo.getTime() - (span - 1) * 86_400_000);
    const prevCells = gscCells(
      prevFrom.toISOString().slice(0, 10),
      prevTo.toISOString().slice(0, 10),
    );
    const [prev] = gscRollup(prevCells, () => "all", (_k, a) => a);

    const empty = { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    const agg = cur ?? empty;
    return {
      from,
      to,
      clicks: agg.clicks,
      impressions: agg.impressions,
      ctr: agg.ctr,
      position: agg.position,
      previous: prev ? { ...prev } : undefined,
      // 行数太少说明刚接入还在积数据,UI 该解释而不是显示一张空表。
      warmingUp: gscConn.status === "ACTIVE" && cells.length < GSC_TERMS.length * 7,
    };
  },

  async listInsightQueries(params?: GscQueryListParams): Promise<GscRowList<GscQueryRow>> {
    await delay(240);
    const cells = gscCells(params?.from, params?.to);
    let rows = gscRollup<GscQueryRow>(cells, (c) => c.query, (query, a) => ({ query, ...a }));
    const q = params?.q?.trim().toLowerCase();
    if (q) rows = rows.filter((r) => r.query.toLowerCase().includes(q));
    return gscPaginate(gscSort(rows, params?.sort), params?.page, params?.pageSize);
  },

  async listInsightPages(params?: GscQueryListParams): Promise<GscRowList<GscPageRow>> {
    await delay(240);
    const cells = gscCells(params?.from, params?.to);
    let rows = gscRollup<GscPageRow>(cells, (c) => c.page, (page, a) => ({ page, ...a }));
    const q = params?.q?.trim().toLowerCase();
    if (q) rows = rows.filter((r) => r.page.toLowerCase().includes(q));
    return gscPaginate(gscSort(rows, params?.sort), params?.page, params?.pageSize);
  },

  async listInsightOpportunities(params): Promise<GscOpportunityRow[]> {
    await delay(280);
    const cells = gscCells(params?.from, params?.to);
    const minImpressions = params?.minImpressions ?? 50;
    const base = gscRollup<GscQueryRow>(cells, (c) => c.query, (query, a) => ({ query, ...a }));

    const rows = base
      // 排名 8–20:Google 已经认为相关,差临门一脚——这是第二期自动选题的输入。
      .filter((r) => r.position >= 8 && r.position <= 20 && r.impressions >= minImpressions)
      .map((r) => {
        const mine = cells.filter((c) => c.query === r.query);
        const byPage = new Map<string, number>();
        for (const c of mine) byPage.set(c.page, (byPage.get(c.page) ?? 0) + c.clicks);
        const topPage = [...byPage.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
        return { ...r, topPage, pageCount: byPage.size };
      })
      .sort((a, b) => b.impressions - a.impressions);

    return rows.slice(0, params?.limit ?? 20);
  },

  // ---- 平台: GSC 账号池 ----
  async listGscAccounts(): Promise<GscAccountDto[]> {
    await delay(200);
    return gscAccounts.map((a) => ({ ...a }));
  },

  async createGscAccount(dto: UpsertGscAccountDto): Promise<GscAccountDto> {
    await delay(300);
    const acc: GscAccountDto = {
      id: `gsc-acc-${gscAccounts.length + 1}`,
      email: dto.email,
      status: "ACTIVE",
      propertyCount: 0,
      // 留出余量:Google 的硬上限是每账号 1000 个 property。
      maxProperties: dto.maxProperties ?? 950,
      createdAt: new Date().toISOString(),
    };
    gscAccounts = [...gscAccounts, acc];
    return { ...acc };
  },

  async deleteGscAccount(id: string): Promise<void> {
    await delay(220);
    gscAccounts = gscAccounts.filter((a) => a.id !== id);
  },

  // ---- 增长: 内容自动化 ----
  async getContentAutomation(): Promise<ContentAutomationDto> {
    await delay(180);
    // 前置条件跟着搜索数据的接入状态走,和真实后端同口径。
    const blockedReason =
      gscConn.status === "ACTIVE"
        ? undefined
        : "需要先接入搜索数据，自动选题要靠它才知道客户在搜什么。";
    return { ...mockAutomation, blockedReason };
  },

  async updateContentAutomation(dto: UpdateContentAutomationDto): Promise<ContentAutomationDto> {
    await delay(320);
    if (dto.enabled === true && gscConn.status !== "ACTIVE") {
      throw new Error("需要先接入搜索数据，自动选题要靠它才知道客户在搜什么。");
    }
    if (dto.postsPerWeek !== undefined && (dto.postsPerWeek < 1 || dto.postsPerWeek > 5)) {
      throw new Error("每周篇数需在 1–5 之间");
    }
    // 下限 60 是产品承诺的硬底,mock 也要拦,免得 UI 只在真实后端才看到这个错。
    if (dto.minFactCoverage !== undefined && (dto.minFactCoverage < 60 || dto.minFactCoverage > 100)) {
      throw new Error("事实覆盖率下限需在 60–100 之间");
    }
    mockAutomation = {
      ...mockAutomation,
      ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
      ...(dto.mode !== undefined ? { mode: dto.mode } : {}),
      ...(dto.postsPerWeek !== undefined ? { postsPerWeek: dto.postsPerWeek } : {}),
      ...(dto.lang !== undefined ? { lang: dto.lang } : {}),
      ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId ?? undefined } : {}),
      ...(dto.author !== undefined ? { author: dto.author ?? undefined } : {}),
      ...(dto.minImpressions !== undefined ? { minImpressions: dto.minImpressions } : {}),
      ...(dto.minFactCoverage !== undefined ? { minFactCoverage: dto.minFactCoverage } : {}),
    };
    return this.getContentAutomation();
  },

  async listTopics(params?: TopicListQuery): Promise<TopicListDto> {
    await delay(240);
    let rows = mockTopics.filter((t) => t.status !== "REJECTED" || params?.status === "REJECTED");
    if (params?.status) rows = rows.filter((t) => t.status === params.status);
    const pageSize = Math.min(Math.max(1, params?.pageSize ?? 20), 100);
    const page = Math.max(1, params?.page ?? 1);
    const start = (page - 1) * pageSize;
    // 列表不回传正文与事实清单(和后端一致:那是详情才给的重数据)。
    const items: TopicCandidateDto[] = rows
      .slice(start, start + pageSize)
      .map(({ annotatedBody: _a, factsUsed: _f, ...rest }) => rest);
    return { items, total: rows.length, page, pageSize };
  },

  async getTopic(id: string): Promise<TopicReviewDto> {
    await delay(200);
    const t = mockTopics.find((x) => x.id === id);
    if (!t) throw new NotFoundError("选题不存在");
    return { ...t };
  },

  async planTopics(limit?: number): Promise<PlanTopicsResultDto> {
    await delay(600);
    if (gscConn.status !== "ACTIVE") {
      return { created: 0, note: "暂时没有符合条件的机会词，等搜索数据再积累一些。" };
    }
    const n = Math.min(Math.max(1, limit ?? mockAutomation.postsPerWeek), 5);
    const created: TopicReviewDto[] = Array.from({ length: n }, (_, i) => {
      const seq = mockTopics.length + i + 1;
      return {
        id: `topic-${seq}`,
        status: "NEEDS_REVIEW" as TopicStatus,
        sourceQuery: `silicone hose supplier ${seq}`,
        sourceImpressions: 300 - i * 20,
        sourcePosition: 12 + i,
        title: `围绕「silicone hose supplier ${seq}」的采购说明`,
        angle: "回答该关键词背后的采购疑问",
        score: 80 - i * 4,
        postId: `post-auto-${seq}`,
        factCoverage: 100,
        unverified: [],
        createdAt: new Date().toISOString(),
        annotatedBody:
          `## 围绕「silicone hose supplier ${seq}」的采购说明\n\n` +
          "我们的重磅卫衣克重为 320gsm[[f1]]。\n\n最小起订量为 500 件[[f2]]。",
        factsUsed: MOCK_FACTS,
      };
    });
    mockTopics = [...created, ...mockTopics];
    return { created: created.length };
  },

  async rejectTopic(id: string): Promise<TopicCandidateDto> {
    await delay(220);
    const t = mockTopics.find((x) => x.id === id);
    if (!t) throw new NotFoundError("选题不存在");
    t.status = "REJECTED";
    const { annotatedBody: _a, factsUsed: _f, ...rest } = t;
    return rest;
  },

  async approveTopic(id: string): Promise<TopicCandidateDto> {
    await delay(400);
    const t = mockTopics.find((x) => x.id === id);
    if (!t) throw new NotFoundError("选题不存在");
    if (!t.postId) throw new Error("草稿还没生成，无法发布");
    t.status = "PUBLISHED";
    t.publishedAt = new Date().toISOString();
    const { annotatedBody: _a, factsUsed: _f, ...rest } = t;
    return rest;
  },

  // ---- 增长: 监测与提醒 ----
  async getMonitor(): Promise<GrowthMonitorDto> {
    await delay(180);
    const blockedReason =
      gscConn.status === "ACTIVE"
        ? undefined
        : "需要先接入搜索数据，否则没有可监测的指标。";
    const target = mockMonitor.monthlyClickTarget;
    return {
      ...mockMonitor,
      blockedReason,
      lastCheckedAt: new Date(Date.now() - 3600_000).toISOString(),
      progress:
        target && !blockedReason
          ? {
              target,
              current: 430,
              // 按当前速度外推整月 —— 和后端同口径,不是另编一个数。
              projected: Math.round((430 / 14) * 30),
              daysElapsed: 14,
              daysInMonth: 30,
              onTrack: Math.round((430 / 14) * 30) >= target,
            }
          : undefined,
    };
  },

  async updateMonitor(dto: UpdateGrowthMonitorDto): Promise<GrowthMonitorDto> {
    await delay(300);
    if (dto.notifyEmail !== undefined && dto.notifyEmail) {
      if (!/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(dto.notifyEmail)) {
        throw new Error("邮箱格式不对");
      }
    }
    if (
      dto.monthlyClickTarget !== undefined &&
      dto.monthlyClickTarget !== null &&
      (!Number.isInteger(dto.monthlyClickTarget) || dto.monthlyClickTarget < 1)
    ) {
      throw new Error("月度目标要是正整数");
    }
    mockMonitor = {
      ...mockMonitor,
      ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
      ...(dto.notifyEmail !== undefined ? { notifyEmail: dto.notifyEmail ?? undefined } : {}),
      ...(dto.monthlyClickTarget !== undefined
        ? { monthlyClickTarget: dto.monthlyClickTarget ?? undefined }
        : {}),
    };
    return this.getMonitor();
  },

  async listAlerts(params?: GrowthAlertListQuery): Promise<GrowthAlertListDto> {
    await delay(240);
    // 默认不显示已解决的:老板打开页面要看的是"现在有什么事",不是历史。
    let rows = params?.status
      ? mockAlerts.filter((a) => a.status === params.status)
      : mockAlerts.filter((a) => a.status !== "RESOLVED");
    // 严重的排前面,同级按最近一次出现 —— 与后端排序一致。
    rows = [...rows].sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === "CRITICAL" ? -1 : 1;
      return b.lastSeenAt.localeCompare(a.lastSeenAt);
    });
    const pageSize = Math.min(Math.max(1, params?.pageSize ?? 20), 100);
    const page = Math.max(1, params?.page ?? 1);
    const start = (page - 1) * pageSize;
    return {
      items: rows.slice(start, start + pageSize),
      total: rows.length,
      page,
      pageSize,
      openCount: mockAlerts.filter((a) => a.status === "OPEN").length,
    };
  },

  async acknowledgeAlert(id: string): Promise<GrowthAlertDto> {
    await delay(220);
    const a = mockAlerts.find((x) => x.id === id);
    if (!a) throw new NotFoundError("提醒不存在");
    a.status = "ACKNOWLEDGED";
    return { ...a };
  },

  // ---- 增长: AI 引擎收录 ----
  async getAeoConfig(): Promise<AeoConfigDto> {
    await delay(180);
    return { ...mockAeoConfig, blockedReason: undefined };
  },

  async updateAeoConfig(dto: UpdateAeoConfigDto): Promise<AeoConfigDto> {
    await delay(280);
    mockAeoConfig = {
      ...mockAeoConfig,
      ...(dto.enabled !== undefined ? { enabled: dto.enabled } : {}),
      ...(dto.engines !== undefined ? { engines: dto.engines } : {}),
      ...(dto.brandTerms !== undefined ? { brandTerms: dto.brandTerms } : {}),
    };
    return this.getAeoConfig();
  },

  async listAeoQuestions(): Promise<AeoQuestionDto[]> {
    await delay(240);
    return mockAeoQuestions.map((q) => ({ ...q, latest: q.latest.map((o) => ({ ...o })) }));
  },

  async addAeoQuestion(text: string): Promise<AeoQuestionDto> {
    await delay(300);
    const t = text.trim();
    if (t.length < 5) throw new Error("问题太短了");
    if (mockAeoQuestions.some((q) => q.text === t)) throw new Error("这个问题已经加过了");
    if (mockAeoQuestions.length >= 12) {
      throw new Error("最多 12 个问题。每个问题每轮都要问一遍所有引擎，先删掉不重要的再加。");
    }
    const q: AeoQuestionDto = {
      id: `aeoq-${mockAeoQuestions.length + 1}`,
      text: t,
      enabled: true,
      createdAt: new Date().toISOString(),
      latest: [],
    };
    mockAeoQuestions = [q, ...mockAeoQuestions];
    return { ...q };
  },

  async deleteAeoQuestion(id: string): Promise<void> {
    await delay(220);
    mockAeoQuestions = mockAeoQuestions.filter((q) => q.id !== id);
  },

  async suggestAeoQuestions(): Promise<SuggestAeoQuestionsResultDto> {
    await delay(600);
    if (gscConn.status !== "ACTIVE") {
      return {
        created: 0,
        note: "还没有可用的搜索关键词。先接入搜索数据，或者自己手动加几个问题。",
      };
    }
    const seq = mockAeoQuestions.length + 1;
    const q: AeoQuestionDto = {
      id: `aeoq-${seq}`,
      text: `Which manufacturers can produce reinforced silicone tubing at scale? (${seq})`,
      sourceQuery: "reinforced silicone tubing",
      enabled: true,
      createdAt: new Date().toISOString(),
      latest: [],
    };
    mockAeoQuestions = [q, ...mockAeoQuestions];
    return { created: 1 };
  },

  async runAeoProbe(): Promise<{ queued: number }> {
    await delay(500);
    return {
      queued: mockAeoQuestions.filter((q) => q.enabled).length * mockAeoConfig.engines.length,
    };
  },

  // ---- 增长: 自动托管 ----
  async getAutopilot(): Promise<AutopilotStatusDto> {
    await delay(200);
    const steps = mockAutopilotEnabled ? mockAutopilotSteps() : [];
    const done = steps.filter((s) => s.state === "DONE").length;
    const waiting = steps.find((s) => s.state === "WAITING");
    return {
      enabled: mockAutopilotEnabled,
      lastCheckedAt: new Date(Date.now() - 3600_000).toISOString(),
      steps,
      summary: !mockAutopilotEnabled
        ? "自动托管已关闭，所有事情都要你自己来。"
        : waiting
          ? `已经替你做了 ${done} 件事。${waiting.detail}`
          : `已经替你做了 ${done} 件事，正常运转中。`,
    };
  },

  async updateAutopilot(dto: UpdateAutopilotDto): Promise<AutopilotStatusDto> {
    await delay(280);
    if (dto.enabled !== undefined) mockAutopilotEnabled = dto.enabled;
    return this.getAutopilot();
  },

  // ---- 增长: 周报 ----
  async getGrowthDigest(): Promise<GrowthDigestDto> {
    await delay(260);
    // 演示数据刻意做成"有产出、有涨有跌、有一件要处理的事"的混合态:
    // 这一屏的三种形态(报忧优先 / 报喜 / 一切正常)都要能在调样式时看到。
    const day = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
    return {
      from: day(10).slice(0, 10),
      to: day(3).slice(0, 10),
      // headline 由后端拼好,前端直接显示 —— mock 也照这个口径,
      // 否则前端会养成自己拼这句话的习惯,页面和邮件就会说出两种话。
      headline: "有 1 件事建议你尽快看一下；这周还替你发了 2 篇文章。",
      content: {
        published: 2,
        pendingReview: 1,
        latest: [
          {
            title: "起订量 500 件起：定制卫衣的采购条件说明",
            publishedAt: day(2),
            postId: "post-auto-1",
          },
          { title: "重磅卫衣克重怎么选", publishedAt: day(5), postId: "post-auto-2" },
        ],
      },
      search: {
        clicks: 144,
        previousClicks: 118,
        impressions: 3200,
        previousImpressions: 2900,
        gainers: [{ query: "silicone hose supplier", from: 12.4, to: 6.1 }],
        losers: [{ query: "custom silicone tubing", from: 14.2, to: 21.6 }],
        warmingUp: false,
      },
      alerts: {
        open: 2,
        critical: 1,
        top: {
          id: "alert-1",
          title: "「silicone hose factory」完全搜不到了",
          severity: "CRITICAL",
        },
      },
      goal: { target: 1200, current: 430, projected: 921, onTrack: false },
      aeo: { cited: 1, mentioned: 3, total: 9 },
    };
  },

  async getAeoOverview(): Promise<AeoOverviewDto> {
    await delay(280);
    const label: Record<AeoEngine, string> = {
      PERPLEXITY: "Perplexity",
      OPENAI: "ChatGPT",
      CLAUDE: "Claude",
    };
    // Claude 不给链接 —— 这个事实要一路传到 UI,别在任何一层被抹平。
    const providesLinks: Record<AeoEngine, boolean> = {
      PERPLEXITY: true,
      OPENAI: true,
      CLAUDE: false,
    };
    const engines = mockAeoConfig.engines.map((engine) => {
      const obs = mockAeoQuestions
        .map((q) => q.latest.find((o) => o.engine === engine))
        .filter((o): o is AeoObservationDto => !!o);
      return {
        engine,
        label: label[engine],
        providesLinks: providesLinks[engine],
        live: false, // mock 一律标记为未接真实 key
        total: obs.length,
        cited: obs.filter((o) => o.outcome === "CITED").length,
        mentioned: obs.filter((o) => o.outcome === "MENTIONED").length,
        absent: obs.filter((o) => o.outcome === "ABSENT").length,
        errored: obs.filter((o) => o.outcome === "ERROR").length,
        lastCheckedAt: obs.map((o) => o.checkedAt).sort().at(-1),
      };
    });

    // 竞品只在"你没出现"的答案里统计 —— 已经被引用了还去数对手没有意义。
    const counter = new Map<string, number>();
    for (const q of mockAeoQuestions) {
      for (const o of q.latest) {
        if (o.outcome === "CITED" || o.outcome === "MENTIONED") continue;
        for (const c of o.competitors) counter.set(c, (counter.get(c) ?? 0) + 1);
      }
    }

    return {
      enabled: mockAeoConfig.enabled,
      lastRunAt: mockAeoConfig.lastRunAt,
      engines,
      topCompetitors: [...counter.entries()]
        .map(([host, count]) => ({ host, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
      gapQuestionIds: mockAeoQuestions
        .filter((q) => q.latest.length > 0 && q.latest.every((o) => o.outcome === "ABSENT"))
        .map((q) => q.id),
    };
  },
};

// 多语言:把某语言的译文叠加到基础实体上(命中 translations[lang] 的字段覆盖)。
// 默认语言 / 空 lang / 无该语言译文 -> 原样返回基础字段。镜像后端公开读叠加逻辑。
function overlayTranslations<T extends { translations?: Record<string, Record<string, string>> }>(
  entity: T,
  lang: string | undefined,
  fields: (keyof T)[],
): T {
  if (!lang) return entity;
  const tr = entity.translations?.[lang];
  if (!tr) return entity;
  const out = { ...entity };
  for (const f of fields) {
    const v = tr[f as string];
    if (typeof v === "string" && v.length > 0) {
      (out as Record<string, unknown>)[f as string] = v;
    }
  }
  return out;
}

// Clamp pagination the same way the backend does (default 24, hard cap 48).
function paginate<T>(items: T[], page = 1, pageSize = 24): PublicList<T> {
  const ps = Math.min(Math.max(1, pageSize), 48);
  const p = Math.max(1, page);
  const start = (p - 1) * ps;
  return { items: items.slice(start, start + ps), total: items.length, page: p, pageSize: ps };
}
