// Re-export the frozen Phase-0 contract types so the whole app imports from one
// place. DO NOT redeclare/extend these shapes — they are owned by Sub-agent A.
export type {
  TenantRole,
  TenantStatus,
  PlatformRole,
  ResellerRole,
  ResellerStatus,
  ResellerMembershipInfo,
  ResellerDto,
  CreateResellerDto,
  UpdateResellerStatusDto,
  SubscriptionStatus,
  EntitlementSnapshot,
  SubscriptionUsage,
  SubscriptionDto,
  UpdateSubscriptionDto,
  PlanDefinitionDto,
  PlatformSubscriptionDto,
  TenantContext,
  LoginDto,
  AuthResult,
  MfaChallengeResult,
  MfaStatusDto,
  MfaSetupResult,
  MfaEnableResult,
  AuditEventDto,
  BackgroundJobStatus,
  BackgroundJobDto,
  // tenant member management (OWNER)
  MemberDto,
  InviteMemberDto,
  UpdateMemberRoleDto,
  ResetMemberPasswordDto,
  // account lifecycle (self-service + platform resets)
  ChangePasswordDto,
  ResetTenantOwnerPasswordDto,
  ResetPlatformAdminPasswordDto,
  // platform tenant management (consumed by /platform back-office)
  CreateTenantDto,
  UpdateTenantStatusDto,
  UpdateTenantDto,
  TenantListItem,
  TenantDetailDto,
  TenantOwnerInfo,
  TenantPlan,
  // platform staff management (SUPER_ADMIN only)
  PlatformAdminDto,
  CreatePlatformAdminDto,
  // custom domains (Cloudflare for SaaS) — ADMIN+
  DomainDto,
  DomainDnsRecordDto,
  CreateDomainDto,
  DomainStatus,
} from "@contracts/tenant.contract";

// Runtime value (plan enum) — re-exported as a value, not a type, so the UI can
// render the <select> options from the single contract source of truth.
export { TENANT_PLANS } from "@contracts/tenant.contract";

export type {
  TemplateDto,
  TemplateCategory,
  ThemeTokenSchema,
  ThemeConfigDto,
  UpsertThemeConfigDto,
  SiteDto,
  UpdateSiteDto,
  SiteRuntimeConfig,
  NavItem,
  ModuleId,
  SkinId,
  // 主题控制台设计 token (web tokensToCssVars 严格映射消费)
  FontId,
  TypeScaleId,
  SpacingId,
  ThemeConsoleTokens,
  // 布局变体(让模板"结构"也不同):web 侧严格按枚举校验,非法回退默认。
  NavLayout,
  HeroLayout,
  CardLayout,
  LayoutVariant,
} from "@contracts/theme.contract";
export { THEME_FONT_OPTIONS, DEFAULT_LAYOUT, LAYOUT_LABELS } from "@contracts/theme.contract";

// ---- 搭站完整度 (content.contract): 通用页面 + 表单构建器 ----
export type {
  PageDto,
  UpsertPageDto,
  SetPageStatusDto,
  PageRenderMode,
  CustomTemplateDto,
  UpsertCustomTemplateDto,
  SetCustomTemplatePublishDto,
  PublishedCustomTemplateItem,
  FormFieldType,
  FormFieldDef,
  FormDto,
  UpsertFormDto,
  SubmitFormDto,
  FormSubmissionDto,
  RevisionEntityType,
  ContentRevisionDto,
  ContentRevisionDiffDto,
} from "@contracts/content.contract";

// ---- 区块式可视化编辑器 (blocks.contract): 编辑器 + 渲染共用 ----
export type {
  BlockType,
  BlockNode,
  BlockFieldType,
  BlockFieldDef,
  BlockVariantDef,
  BlockDef,
  HeroProps,
  RichTextProps,
  ImageTextProps,
  FeaturesProps,
  ProductGridProps,
  GalleryProps,
  CtaProps,
  ContactFormProps,
  VideoProps,
  CarouselProps,
  BlogListProps,
  TestimonialsProps,
  FaqProps,
  PricingProps,
  TeamProps,
  LogoWallProps,
  StatsProps,
  BannerProps,
  StepsProps,
  BentoProps,
} from "@contracts/blocks.contract";
export { BLOCK_REGISTRY, resolveVariant, defaultVariant } from "@contracts/blocks.contract";

// ---- shop (Sub-agent B): products / categories / quotes / orders ----
export type {
  PublishStatus,
  ProductType,
  QuoteStatus,
  OrderStatus,
  CategoryDto,
  UpsertCategoryDto,
  BrandDto,
  UpsertBrandDto,
  ProductListQuery,
  ProductSpec,
  ProductDocument,
  ProductVariantDto,
  ProductDto,
  UpsertProductDto,
  SetProductStatusDto,
  CreateQuoteDto,
  QuoteItemDto,
  QuoteDto,
  QuotePricingDto,
  OrderDto,
} from "@contracts/shop.contract";

// ---- blog + seo + media (Sub-agent D) ----
export type {
  PostDto,
  UpsertPostDto,
  SetPostStatusDto,
  PostListQuery,
  PostCategoryDto,
  TagDto,
  SeoMetaDto,
  AttachSeoDto,
  MediaAssetDto,
  CreateMediaDto,
} from "@contracts/blog.contract";

// ---- B2B 采购门户 + 客户分组价目表 (b2b.contract; Phase4-④) ----
export type {
  // 后台: 分组 / 买家 / 阶梯价 (ADMIN+)
  CustomerGroupDto,
  UpsertCustomerGroupDto,
  CustomerStatus,
  CustomerDto,
  CreateCustomerDto,
  UpdateCustomerDto,
  PriceTier,
  VariantPriceTiersDto,
  SetVariantPriceTiersDto,
  EffectivePriceDto,
  // 门户: 买家会话 / 产品分组价 / 报价订单 (customer token)
  CustomerJwtPayload,
  CustomerLoginDto,
  CustomerSessionDto,
  PortalVariantPriceDto,
  PortalProductPriceDto,
  PortalQuoteItemDto,
  PortalQuoteDto,
  CreatePortalQuoteItemDto,
  CreatePortalQuoteDto,
} from "@contracts/b2b.contract";

// ---- i18n (i18n.contract): 站点语言配置 + 产品/文章分语言译文 ----
export type {
  TranslationsMap,
  SetTranslationsDto,
} from "@contracts/i18n.contract";

// ---- public storefront read API (site.contract) — consumed by /site/** ----
export type {
  PublicList,
  PublicPostListItem,
  PublicProductDetail,
  PublicPostDetail,
} from "@contracts/site.contract";

// ---- AI (ai.contract): content / seo / topics / product-opt + 计量/充值 ----
export type {
  AiFeature,
  AiGenerateContentDto,
  AiGenerateResult,
  AiSeoMetaDto,
  AiSeoMetaResult,
  AiTopicDto,
  AiTopicResult,
  AiProductOptimizeDto,
  AiProductOptimizeResult,
  // 4 新功能: 翻译 / 整站生成 / 生图 / 访客聊天
  AiTranslateDto,
  AiTranslateResult,
  AiGenerateSiteDto,
  AiGenerateSiteResult,
  // 向导式整站生成: 理解需求 -> 多方案 -> 落地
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
  AiUsageDto,
  AiBalanceDto,
  GrantCreditsDto,
  // 赢利运营报表/看板: 租户用量汇总 + 平台报表
  AiUsageSummaryDto,
  PlatformAiReportDto,
  FeatureUsageStat,
  ProviderUsageStat,
  PlatformTenantUsage,
  // platform AI config (SUPER_ADMIN only) — provider keys / default / pricing
  AppConfigDto,
  UpdateAppConfigDto,
  TestProviderDto,
  TestProviderResult,
  AiProviderKeyStatus,
  // 计量产品化: 费率透明 + 用量计算器 + 自助充值申请闭环
  AiPricingMode,
  AiFeatureRate,
  AiCreditPackage,
  AiPricingDto,
  TopupStatus,
  CreateTopupRequestDto,
  TopupRequestDto,
  ReviewTopupDto,
  // AI Agent 执行层 (对话式后台操作: plan -> 确认 -> execute)
  AgentActionDto,
  AgentPlanRequestDto,
  AgentPlanDto,
  AgentExecuteRequestDto,
  AgentActionResult,
  AgentExecuteResultDto,
  AgentToolDef,
} from "@contracts/ai.contract";

// ---- CRM 线索与转化漏斗 (节点 7.2) ----
export type {
  LeadSource,
  LeadStage,
  LeadActivityType,
  LeadOwnerRef,
  LeadActivityDto,
  LeadDto,
  LeadDetailDto,
  LeadListQuery,
  LeadListResult,
  CreateLeadDto,
  UpdateLeadDto,
  AddLeadNoteDto,
  LeadFunnelStage,
  LeadFunnelBreakdownItem,
  LeadFunnelReport,
} from "@contracts/crm.contract";

// Runtime value (漏斗阶段顺序) — 供 UI 按契约顺序渲染阶段列。
export { LEAD_STAGES } from "@contracts/crm.contract";

// ---- 案例 / 工程业绩 (portfolio) ----
export type {
  PortfolioItemDto,
  PublicPortfolioListItem,
  PublicPortfolioDetail,
  UpsertPortfolioItemDto,
  SetPortfolioStatusDto,
  PortfolioListQuery,
  PortfolioIndustryStat,
} from "@contracts/portfolio.contract";

// 增长模块第一期:Search Console 接入与关键词报表。
// 同样单一来源于 contracts/,不在 web 侧重新声明。
export type {
  GscConnectionStatus,
  GscAccountStatus,
  GscConnectionDto,
  GscOverviewDto,
  GscQueryRow,
  GscPageRow,
  GscRowList,
  GscOpportunityRow,
  GscQueryListParams,
  GscAccountDto,
  UpsertGscAccountDto,
} from "@contracts/growth.contract";

// 增长第二期:内容闭环(选题 → 事实核验草稿 → 审批/无人值守发布)。
export type {
  ContentAutomationMode,
  TopicStatus,
  ContentAutomationDto,
  UpdateContentAutomationDto,
  UnverifiedReason,
  UnverifiedClaimDto,
  FactRefDto,
  TopicCandidateDto,
  TopicReviewDto,
  TopicListQuery,
  TopicListDto,
  PlanTopicsResultDto,
} from "@contracts/growth-content.contract";

// 增长第三期:监测与提醒(下滑预警 + 目标跟踪)。
export type {
  GrowthAlertKind,
  GrowthAlertSeverity,
  GrowthAlertStatus,
  GrowthAlertDto,
  GrowthAlertListQuery,
  GrowthAlertListDto,
  GrowthMonitorDto,
  UpdateGrowthMonitorDto,
  GoalProgressDto,
} from "@contracts/growth-monitor.contract";

// 增长第四期:AI 引擎收录(AEO)。
// 口径见契约文件顶部注释:各引擎不可比,绝不合成"AI 收录率"。
export type {
  AeoEngine,
  AeoOutcome,
  AeoEngineInfo,
  AeoQuestionDto,
  AeoObservationDto,
  AeoEngineSummaryDto,
  AeoOverviewDto,
  AeoConfigDto,
  UpdateAeoConfigDto,
  CreateAeoQuestionDto,
  SuggestAeoQuestionsResultDto,
} from "@contracts/growth-aeo.contract";

// 增长自动托管:按条件把四期串起来,老板不用去四个页面挨个开开关。
export type {
  AutopilotStepKey,
  AutopilotStepState,
  AutopilotStepDto,
  AutopilotStatusDto,
  UpdateAutopilotDto,
} from "@contracts/growth-autopilot.contract";

// 增长周报:仪表盘第一屏的「这周它替你做了什么」。
export type {
  DigestArticleDto,
  DigestMoverDto,
  GrowthDigestDto,
} from "@contracts/growth-digest.contract";

// ---- 引导注册 / 开通申请 (signup.contract):公开提交 + 平台人工审批 ----
export type {
  SignupApplicationStatus,
  CreateSignupApplicationDto,
  SignupApplicationReceipt,
  SignupApplicationDto,
  UpdateSignupApplicationDto,
  ActivateSignupApplicationDto,
} from "@contracts/signup.contract";
export { SIGNUP_APPLICATION_STATUSES } from "@contracts/signup.contract";
