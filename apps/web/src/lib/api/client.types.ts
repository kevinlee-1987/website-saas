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
  // platform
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
  // account lifecycle
  MemberDto,
  InviteMemberDto,
  UpdateMemberRoleDto,
  ResetMemberPasswordDto,
  ChangePasswordDto,
  ResetTenantOwnerPasswordDto,
  ResetPlatformAdminPasswordDto,
  // custom domains (ADMIN+)
  DomainDto,
  CreateDomainDto,
  // shop
  ProductDto,
  UpsertProductDto,
  SetProductStatusDto,
  ProductListQuery,
  BrandDto,
  UpsertBrandDto,
  CategoryDto,
  UpsertCategoryDto,
  QuoteDto,
  CreateQuoteDto,
  QuotePricingDto,
  OrderDto,
  OrderStatus,
  // blog + seo + media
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
  // i18n (i18n.contract)
  SetTranslationsDto,
  // 搭站完整度 (content.contract): 页面 + 表单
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
  // public storefront (site.contract)
  PublicList,
  PublicProductDetail,
  PublicPostListItem,
  PublicPostDetail,
  // AI (ai.contract)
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
  // 计量产品化: 费率/套餐 + 充值申请闭环
  AiPricingDto,
  CreateTopupRequestDto,
  TopupRequestDto,
  TopupStatus,
  ReviewTopupDto,
  // AI Agent 执行层
  AgentToolDef,
  AgentPlanRequestDto,
  AgentPlanDto,
  AgentExecuteRequestDto,
  AgentExecuteResultDto,
  // B2B (b2b.contract; Phase4-④)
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
  // 引导注册 / 开通申请
  CreateSignupApplicationDto,
  SignupApplicationReceipt,
  SignupApplicationDto,
  SignupApplicationStatus,
  UpdateSignupApplicationDto,
  ActivateSignupApplicationDto,
} from "./types";

export interface PublicListQuery {
  page?: number;
  pageSize?: number;
  tenantSlug?: string;
  // 多语言:命中实体 translations[lang] 时覆盖标题/描述等字段。默认语言不传或传默认。
  lang?: string;
}

// The single surface the UI consumes. Mock and real clients implement this
// identically, so swapping NEXT_PUBLIC_USE_MOCK never touches component code.
export interface ApiClient {
  // ---- auth ----
  login(dto: LoginDto): Promise<AuthResult | MfaChallengeResult>;
  verifyMfa(challengeToken: string, code: string): Promise<AuthResult>;
  getMfaStatus(): Promise<MfaStatusDto>;
  setupMfa(password: string): Promise<MfaSetupResult>;
  enableMfa(code: string): Promise<MfaEnableResult>;
  disableMfa(password: string, code: string): Promise<MfaStatusDto>;

  // ---- platform super-admin (platform token, NO X-Tenant-Slug) ----
  // Guarded server-side by PlatformRole; tenant tokens get 403 here.
  listTenants(): Promise<TenantListItem[]>;
  getTenantDetail(id: string): Promise<TenantDetailDto>;
  createTenant(dto: CreateTenantDto): Promise<TenantListItem>;
  updateTenantStatus(id: string, status: TenantStatus): Promise<TenantListItem>;
  // platform: edit tenant name/plan/contact (SUPER_ADMIN, SALES). slug immutable.
  updateTenant(id: string, dto: UpdateTenantDto): Promise<TenantDetailDto>;
  listPlatformTemplates(): Promise<TemplateDto[]>;
  setTemplatePublish(id: string, isPublished: boolean): Promise<TemplateDto>;
  // platform staff accounts (SUPER_ADMIN only; SALES etc. get 403)
  listPlatformAdmins(): Promise<PlatformAdminDto[]>;
  createPlatformAdmin(dto: CreatePlatformAdminDto): Promise<PlatformAdminDto>;
  // platform: reset a tenant OWNER's password (handover/recovery)
  resetTenantOwnerPassword(id: string, dto: ResetTenantOwnerPasswordDto): Promise<void>;
  // platform: hard-delete a tenant (cascade, SUPER_ADMIN only)
  deleteTenant(id: string): Promise<void>;
  // platform: reset a staff account password
  resetPlatformAdminPassword(id: string, dto: ResetPlatformAdminPasswordDto): Promise<void>;
  // platform: delete a staff account (backend blocks self / last super-admin)
  deletePlatformAdmin(id: string): Promise<void>;

  // ---- reseller ownership boundary ----
  listResellers(): Promise<ResellerDto[]>;
  createReseller(dto: CreateResellerDto): Promise<ResellerDto>;
  updateResellerStatus(id: string, status: ResellerStatus): Promise<ResellerDto>;
  deleteReseller(id: string): Promise<void>;
  listResellerWorkspaces(): Promise<TenantListItem[]>;
  getResellerWorkspace(id: string): Promise<TenantDetailDto>;
  createResellerWorkspace(dto: CreateTenantDto): Promise<TenantListItem>;

  // ---- subscription and entitlements ----
  getSubscription(): Promise<SubscriptionDto>;
  listPlans(): Promise<PlanDefinitionDto[]>;
  listPlatformSubscriptions(): Promise<PlatformSubscriptionDto[]>;
  getPlatformSubscription(tenantId: string): Promise<SubscriptionDto>;
  updatePlatformSubscription(
    tenantId: string,
    dto: UpdateSubscriptionDto,
  ): Promise<SubscriptionDto>;
  listAdminAuditEvents(): Promise<AuditEventDto[]>;
  listPlatformAuditEvents(): Promise<AuditEventDto[]>;
  listResellerAuditEvents(): Promise<AuditEventDto[]>;
  listPlatformJobs(): Promise<BackgroundJobDto[]>;
  retryPlatformJob(id: string): Promise<BackgroundJobDto>;
  listContentRevisions(type: RevisionEntityType, id: string): Promise<ContentRevisionDto[]>;
  diffContentRevisions(type: RevisionEntityType, id: string, from: number, to: number): Promise<ContentRevisionDiffDto>;
  restoreContentRevision(type: RevisionEntityType, id: string, version: number): Promise<{ version: number; restoredFromVersion: number }>;

  // ---- 案例 / 工程业绩 (portfolio;EDITOR+,受模块门控) ----
  listPortfolio(query?: PortfolioListQuery): Promise<{ items: PortfolioItemDto[]; total: number; page: number; pageSize: number }>;
  getPortfolioItem(id: string): Promise<PortfolioItemDto>;
  createPortfolioItem(dto: UpsertPortfolioItemDto): Promise<PortfolioItemDto>;
  updatePortfolioItem(id: string, dto: UpsertPortfolioItemDto): Promise<PortfolioItemDto>;
  setPortfolioStatus(id: string, dto: SetPortfolioStatusDto): Promise<PortfolioItemDto>;
  deletePortfolioItem(id: string): Promise<{ deleted: true }>;
  restorePortfolioItem(id: string): Promise<PortfolioItemDto>;
  // 公开前台(server component 用,带 tenantSlug)
  getPublicPortfolio(
    tenantSlug?: string,
    query?: { page?: number; pageSize?: number; industry?: string; lang?: string },
  ): Promise<{ items: PublicPortfolioListItem[]; total: number; page: number; pageSize: number }>;
  getPublicPortfolioItem(slug: string, tenantSlug?: string, lang?: string): Promise<PublicPortfolioDetail>;
  getPublicPortfolioIndustries(tenantSlug?: string): Promise<PortfolioIndustryStat[]>;

  // ---- CRM 线索 (节点 7.2;ADMIN+,线索含买家 PII) ----
  listLeads(query?: LeadListQuery): Promise<LeadListResult>;
  getLead(id: string): Promise<LeadDetailDto>;
  createLead(dto: CreateLeadDto): Promise<LeadDto>;
  updateLead(id: string, dto: UpdateLeadDto): Promise<LeadDetailDto>;
  addLeadNote(id: string, dto: AddLeadNoteDto): Promise<LeadDetailDto>;
  getLeadFunnel(from?: string, to?: string): Promise<LeadFunnelReport>;

  // ---- tenant member management (OWNER; scoped by X-Tenant-Slug) ----
  listMembers(): Promise<MemberDto[]>;
  inviteMember(dto: InviteMemberDto): Promise<MemberDto>;
  updateMemberRole(dto: UpdateMemberRoleDto): Promise<MemberDto>;
  resetMemberPassword(dto: ResetMemberPasswordDto): Promise<void>;
  removeMember(membershipId: string): Promise<void>;

  // ---- self-service: change own password (any authed principal) ----
  changePassword(dto: ChangePasswordDto): Promise<void>;

  // ---- custom domains (ADMIN+; scoped by X-Tenant-Slug) ----
  listDomains(): Promise<DomainDto[]>;
  addDomain(dto: CreateDomainDto): Promise<DomainDto>;
  refreshDomain(id: string): Promise<DomainDto>;
  deleteDomain(id: string): Promise<void>;

  // ---- tenant admin: site & themes (scoped by X-Tenant-Slug) ----
  getSite(): Promise<SiteDto>;
  updateSite(dto: UpdateSiteDto): Promise<SiteDto>;
  // ---- 行业模板 v2(蓝图 × 皮肤) ----
  listBlueprints(): Promise<{ key: string; label: string; fit: string; modules: ModuleId[]; defaultSkin: SkinId; preview: BlockNode[] }[]>;
  listSkins(): Promise<
    {
      id: SkinId;
      label: string;
      tokens: { primary: string; bg: string };
      layout: { navLayout: string; heroLayout: string; cardLayout: string };
      variantFamily: Record<string, string>;
    }[]
  >;
  // 套完蓝图后补个性化(文案本地化 + 首屏配图)。与 applyBlueprint 分两步:
  // 前者纯数据必成功,后者要烧额度、允许失败。
  enrichBlueprint(dto: { blueprintKey: string; businessDesc: string; lang?: string }): Promise<{
    copyLocalized: boolean;
    heroImaged: boolean;
  }>;
  applyBlueprint(key: string): Promise<{ applied: string; skin: string; pagesCreated: number; modules: ModuleId[] }>;
  applySkin(skinId: string): Promise<{ skin: string; themeId: string }>;
  getThemes(): Promise<ThemeConfigDto[]>;
  createTheme(dto: UpsertThemeConfigDto): Promise<ThemeConfigDto>;
  updateTheme(id: string, dto: Partial<UpsertThemeConfigDto>): Promise<ThemeConfigDto>;

  // ---- tenant template catalogue (used to pick a template; GET /admin/templates, isPublished only) ----
  getTemplates(): Promise<TemplateDto[]>;

  // ---- public site runtime config (skinning source of truth) ----
  getRuntimeConfig(tenantSlug?: string): Promise<SiteRuntimeConfig>;

  // ---- products (shop.contract) ----
  getProducts(): Promise<ProductDto[]>;                       // 便捷:首页 100 条(选择器/计数)
  listProducts(query?: ProductListQuery): Promise<PublicList<ProductDto>>; // 列表 UI:筛选/分页/回收站
  createProduct(dto: UpsertProductDto): Promise<ProductDto>;
  updateProduct(id: string, dto: UpsertProductDto): Promise<ProductDto>;
  setProductStatus(id: string, dto: SetProductStatusDto): Promise<ProductDto>;
  // 产品多语言译文 (EDITOR+): 覆盖式存某语言的 title/description -> 返含 translations 的 ProductDto
  setProductTranslations(id: string, dto: SetTranslationsDto): Promise<ProductDto>;
  deleteProduct(id: string): Promise<{ id: string }>;         // 软删除(入回收站)
  restoreProduct(id: string): Promise<ProductDto>;            // 从回收站恢复
  purgeProduct(id: string): Promise<{ id: string }>;          // 彻底删除(仅回收站项)

  // ---- categories (product taxonomy) ----
  getCategories(): Promise<CategoryDto[]>;
  createCategory(dto: UpsertCategoryDto): Promise<CategoryDto>;
  updateCategory(id: string, dto: UpsertCategoryDto): Promise<CategoryDto>;
  deleteCategory(id: string): Promise<{ id: string }>;

  // ---- brands ----
  getBrands(): Promise<BrandDto[]>;
  createBrand(dto: UpsertBrandDto): Promise<BrandDto>;
  updateBrand(id: string, dto: UpsertBrandDto): Promise<BrandDto>;
  deleteBrand(id: string): Promise<{ id: string }>;

  // ---- quotes / orders (B2B) ----
  getQuotes(): Promise<QuoteDto[]>;
  priceQuote(id: string, dto: QuotePricingDto): Promise<QuoteDto>;
  quoteToOrder(id: string): Promise<OrderDto>;
  getOrders(): Promise<OrderDto[]>;
  updateOrderStatus(id: string, status: OrderStatus): Promise<OrderDto>;

  // ---- posts (blog.contract) ----
  getPosts(): Promise<PostDto[]>;                             // 便捷:首页 100 条
  listPosts(query?: PostListQuery): Promise<PublicList<PostDto>>; // 列表 UI:筛选/分页/回收站
  createPost(dto: UpsertPostDto): Promise<PostDto>;
  updatePost(id: string, dto: UpsertPostDto): Promise<PostDto>;
  setPostStatus(id: string, dto: SetPostStatusDto): Promise<PostDto>;
  // 文章多语言译文 (EDITOR+): 覆盖式存某语言的 title/excerpt/content -> 返含 translations 的 PostDto
  setPostTranslations(id: string, dto: SetTranslationsDto): Promise<PostDto>;
  deletePost(id: string): Promise<{ id: string }>;            // 软删除(入回收站)
  restorePost(id: string): Promise<PostDto>;                  // 从回收站恢复
  purgePost(id: string): Promise<{ id: string }>;             // 彻底删除(仅回收站项)

  // ---- post taxonomy ----
  getPostCategories(): Promise<PostCategoryDto[]>;
  createPostCategory(dto: { name: string; slug: string }): Promise<PostCategoryDto>;
  updatePostCategory(id: string, dto: { name: string; slug: string }): Promise<PostCategoryDto>;
  deletePostCategory(id: string): Promise<{ id: string }>;
  getTags(): Promise<TagDto[]>;
  createTag(dto: { name: string; slug: string }): Promise<TagDto>;

  // ---- pages (content.contract; EDITOR+ 管, 公开读) ----
  getPages(): Promise<PageDto[]>;
  getPage(id: string): Promise<PageDto>;
  createPage(dto: UpsertPageDto): Promise<PageDto>;
  updatePage(id: string, dto: UpsertPageDto): Promise<PageDto>;
  setPageStatus(id: string, dto: SetPageStatusDto): Promise<PageDto>;
  // 页面多语言译文 (EDITOR+): 覆盖式存某语言的 title/content
  setPageTranslations(id: string, dto: SetTranslationsDto): Promise<PageDto>;

  // ---- 可复用自定义模板 · 平台库 (SUPER_ADMIN; platform token, no slug) ----
  // 运营方建一份 assign 多租户(仿站量产)。模板零租户数据;写入强制消毒。
  getPlatformCustomTemplates(): Promise<CustomTemplateDto[]>;
  getPlatformCustomTemplate(id: string): Promise<CustomTemplateDto>;
  createPlatformCustomTemplate(dto: UpsertCustomTemplateDto): Promise<CustomTemplateDto>;
  updatePlatformCustomTemplate(id: string, dto: UpsertCustomTemplateDto): Promise<CustomTemplateDto>;
  setPlatformCustomTemplatePublish(id: string, dto: SetCustomTemplatePublishDto): Promise<CustomTemplateDto>;
  deletePlatformCustomTemplate(id: string): Promise<void>;
  // ---- 可复用自定义模板 · 租户 picker (ADMIN+, X-Tenant-Slug): 仅已发布 ----
  getCustomTemplates(): Promise<PublishedCustomTemplateItem[]>;

  // ---- forms (content.contract; EDITOR+ 管, ADMIN+ 看提交) ----
  getForms(): Promise<FormDto[]>;
  getForm(id: string): Promise<FormDto>;
  createForm(dto: UpsertFormDto): Promise<FormDto>;
  updateForm(id: string, dto: UpsertFormDto): Promise<FormDto>;
  getFormSubmissions(id: string): Promise<FormSubmissionDto[]>;

  // ---- unified SEO (post + product share one panel) ----
  attachSeo(dto: AttachSeoDto): Promise<SeoMetaDto>;

  // ---- media library ----
  getMedia(): Promise<MediaAssetDto[]>;
  uploadMedia(file: File, alt?: string): Promise<MediaAssetDto>; // multipart
  updateMedia(id: string, dto: Partial<CreateMediaDto>): Promise<MediaAssetDto>;

  // ---- public storefront READ (site.contract; NO Authorization, sends X-Tenant-Slug) ----
  // Anonymous buyers/readers. tenantSlug is resolved from the host/subdomain (or
  // local default) by the caller and threaded through so it works server-side too.
  // 列表 lang 走 PublicListQuery.lang;详情 lang 作为可选末参(server 端透传)。
  getPublicProducts(
    q?: PublicListQuery & { category?: string },
  ): Promise<PublicList<ProductDto>>;
  getPublicProduct(
    slug: string,
    tenantSlug?: string,
    lang?: string,
  ): Promise<PublicProductDetail>;
  getPublicCategories(tenantSlug?: string): Promise<CategoryDto[]>;
  getPublicPosts(q?: PublicListQuery): Promise<PublicList<PublicPostListItem>>;
  getPublicPost(
    slug: string,
    tenantSlug?: string,
    lang?: string,
  ): Promise<PublicPostDetail>;

  // 公开页面读: GET /site/pages/:slug?lang= (仅 PUBLISHED; 404 否则). server-side 透传 slug+lang。
  getPublicPage(slug: string, tenantSlug?: string, lang?: string): Promise<PageDto>;
  // 公开表单读: GET /site/forms/:slug (返字段定义供渲染)。
  getPublicForm(slug: string, tenantSlug?: string): Promise<FormDto>;
  // 公开表单提交: POST /site/forms/:slug/submit (匿名, X-Tenant-Slug scoped)。
  submitForm(
    slug: string,
    dto: SubmitFormDto,
    tenantSlug?: string,
    // 服务端代理提交时转发访客 IP(浏览器直连不传);见 real.ts 注释。
    clientIp?: string,
  ): Promise<FormSubmissionDto>;

  // Public buyer inquiry. POST /site/quotes — anonymous, X-Tenant-Slug scoped.
  createQuote(dto: CreateQuoteDto, tenantSlug?: string): Promise<QuoteDto>;

  // ---- AI (ai.contract; EDITOR+, X-Tenant-Slug, 消耗额度;额度不足 -> 402) ----
  aiContent(dto: AiGenerateContentDto): Promise<AiGenerateResult>;
  aiSeo(dto: AiSeoMetaDto): Promise<AiSeoMetaResult>;
  aiTopics(dto: AiTopicDto): Promise<AiTopicResult>;
  aiProductOptimize(dto: AiProductOptimizeDto): Promise<AiProductOptimizeResult>;
  aiTranslate(dto: AiTranslateDto): Promise<AiTranslateResult>;
  aiGenerateSite(dto: AiGenerateSiteDto): Promise<AiGenerateSiteResult>; // ADMIN+
  // 向导式整站生成 (ADMIN+, X-Tenant-Slug; 三步均消耗 site_gen 额度):
  // brief/proposals 只读不写; apply 选定方案落库建主题/产品/文章草稿。
  siteBrief(dto: AiSiteBriefRequestDto): Promise<AiSiteBriefDto>;
  siteProposals(dto: AiSiteProposalsRequestDto): Promise<AiSiteProposalsDto>;
  siteApply(dto: AiSiteApplyRequestDto): Promise<AiGenerateSiteResult>;
  aiImage(dto: AiImageDto): Promise<AiImageResult>;
  // 一键换风格 (EDITOR+): 传当前 blocks + 风格意图 -> 返草稿 blocks(不落库)。
  aiRestyle(dto: AiRestyleBlocksDto): Promise<AiRestyleResult>;
  // 字段级 ✦AI 文案 (EDITOR+): 为单个区块字段写/改文案 -> 返草稿文本。
  aiComposeField(dto: AiComposeFieldDto): Promise<AiComposeFieldResult>;
  // 公开站点访客聊天: 无 Authorization, 仅带 X-Tenant-Slug (host/subdomain 解析)
  aiChat(dto: AiChatDto, tenantSlug?: string): Promise<AiChatResult>;
  aiBalance(): Promise<AiBalanceDto>;
  aiUsage(): Promise<AiUsageDto[]>;
  // 租户自助用量看板 (EDITOR+, X-Tenant-Slug): GET /admin/ai/usage-summary
  getAiUsageSummary(): Promise<AiUsageSummaryDto>;

  // ---- AI Agent 执行层 (ADMIN+, Bearer + X-Tenant-Slug; plan 消耗 agent 额度) ----
  // 两段式: agentPlan 只规划不写 (写操作待确认); agentExecute 服务端二次校验后执行。
  agentTools(): Promise<AgentToolDef[]>;
  agentPlan(dto: AgentPlanRequestDto): Promise<AgentPlanDto>;
  agentExecute(dto: AgentExecuteRequestDto): Promise<AgentExecuteResultDto>;

  // ---- 计量产品化 (ai.contract) ----
  // 费率透明 + 套餐 + 当前余额 (EDITOR+, X-Tenant-Slug): GET /admin/ai/pricing
  getAiPricing(): Promise<AiPricingDto>;
  // 自助充值申请 (ADMIN+, X-Tenant-Slug): 建 PENDING -> 待平台审批发放
  createTopupRequest(dto: CreateTopupRequestDto): Promise<TopupRequestDto>;
  // 本租户充值申请历史 (ADMIN+, X-Tenant-Slug)
  listTopupRequests(): Promise<TopupRequestDto[]>;
  // 平台: 全部充值申请 (SUPER_ADMIN/SALES/BILLING; platform token, no slug; 可按 status 过滤)
  platformListTopupRequests(status?: TopupStatus): Promise<TopupRequestDto[]>;
  // 平台: 审批一笔申请 (批准发放/拒绝); 成功后返回更新后的 TopupRequestDto
  reviewTopupRequest(id: string, dto: ReviewTopupDto): Promise<TopupRequestDto>;

  // ---- 引导注册 / 开通申请 (signup.contract) ----
  // 公开提交: 匿名, 不带 Authorization 也不带租户头(申请单是平台级的, 不属于任何租户)。
  createSignupApplication(dto: CreateSignupApplicationDto): Promise<SignupApplicationReceipt>;
  // 平台审批 (SUPER_ADMIN/SALES/BILLING; platform token, no slug); 开通仅 SUPER_ADMIN/SALES。
  listSignupApplications(status?: SignupApplicationStatus): Promise<SignupApplicationDto[]>;
  getSignupApplication(id: string): Promise<SignupApplicationDto>;
  updateSignupApplication(id: string, dto: UpdateSignupApplicationDto): Promise<SignupApplicationDto>;
  activateSignupApplication(id: string, dto: ActivateSignupApplicationDto): Promise<SignupApplicationDto>;

  // ---- AI 充值 (platform SUPER_ADMIN / SALES; platform token, no slug) ----
  grantAiCredits(tenantId: string, amount: number): Promise<AiBalanceDto>;

  // ---- 平台用量/收入报表 (SUPER_ADMIN / BILLING; platform token, no slug) ----
  getPlatformAiReport(): Promise<PlatformAiReportDto>;

  // ---- 平台 API 配置 (SUPER_ADMIN only; platform token, no slug) ----
  // key 只回掩码;update 只写非空、空串清除、省略不动。
  getAiConfig(): Promise<AppConfigDto>;
  updateAiConfig(dto: UpdateAppConfigDto): Promise<AppConfigDto>;
  testAiProvider(dto: TestProviderDto): Promise<TestProviderResult>;

  // ---- B2B 后台: 客户分组 (ADMIN+, Bearer 租户 token + X-Tenant-Slug) ----
  listCustomerGroups(): Promise<CustomerGroupDto[]>;
  createCustomerGroup(dto: UpsertCustomerGroupDto): Promise<CustomerGroupDto>;
  updateCustomerGroup(id: string, dto: UpsertCustomerGroupDto): Promise<CustomerGroupDto>;
  deleteCustomerGroup(id: string): Promise<void>;

  // ---- B2B 后台: 买家账号 (ADMIN+; 后台创建,无公开注册) ----
  listCustomers(): Promise<CustomerDto[]>;
  createCustomer(dto: CreateCustomerDto): Promise<CustomerDto>;
  updateCustomer(id: string, dto: UpdateCustomerDto): Promise<CustomerDto>;
  // 抹除买家账号 + 其历史询价 PII(GDPR/PIPL 删除权,不可逆)。
  eraseCustomer(id: string): Promise<void>;

  // ---- 合规: 数据导出 (OWNER) ----
  exportTenantData(): Promise<Record<string, unknown>>;

  // ---- B2B 后台: 分组×变体 阶梯价 / MOQ (ADMIN+) ----
  getVariantPriceTiers(groupId: string, variantId: string): Promise<VariantPriceTiersDto>;
  setVariantPriceTiers(dto: SetVariantPriceTiersDto): Promise<VariantPriceTiersDto>;
  getEffectivePrice(variantId: string, qty: number, groupId: string): Promise<EffectivePriceDto>;

  // ---- B2B 买家门户 (storefront; customer token + X-Tenant-Slug) ----
  // 买家 token 与租户/平台 token 分开存(sb.customer.token),门户请求带它。
  customerLogin(dto: CustomerLoginDto): Promise<CustomerSessionDto>;
  customerMe(): Promise<CustomerSessionDto["customer"]>;
  portalProducts(): Promise<PortalProductPriceDto[]>;
  portalQuotes(): Promise<PortalQuoteDto[]>;
  portalQuote(id: string): Promise<PortalQuoteDto>;
  createPortalQuote(dto: CreatePortalQuoteDto): Promise<PortalQuoteDto>;
  reorderPortalQuote(id: string): Promise<PortalQuoteDto>;

  // ---- 增长: Search Console 接入与报表 (查看需 VIEWER+,接入需 ADMIN+) ----
  // 站点托管在平台,所有权验证由平台程序化完成,老板不需要碰 Google 后台。
  getInsightsStatus(): Promise<GscConnectionDto>;
  connectInsights(): Promise<GscConnectionDto>;
  getInsightsOverview(params?: { from?: string; to?: string }): Promise<GscOverviewDto>;
  listInsightQueries(params?: GscQueryListParams): Promise<GscRowList<GscQueryRow>>;
  listInsightPages(params?: GscQueryListParams): Promise<GscRowList<GscPageRow>>;
  // 机会词:排名 8–20 且展示达标——已被 Google 认为相关,差临门一脚。
  listInsightOpportunities(params?: {
    from?: string;
    to?: string;
    minImpressions?: number;
    limit?: number;
  }): Promise<GscOpportunityRow[]>;

  // ---- 平台: GSC 账号池 (SUPERADMIN) ----
  // 单个 Google 账号最多绑 1000 个 property,所以要分片管理。
  listGscAccounts(): Promise<GscAccountDto[]>;
  createGscAccount(dto: UpsertGscAccountDto): Promise<GscAccountDto>;
  deleteGscAccount(id: string): Promise<void>;

  // ---- 增长: 内容自动化 (读 VIEWER+;立项/否决/批准 EDITOR+;改配置 ADMIN+) ----
  // 改配置要 ADMIN 是因为它决定"以后不经人手就往站上发内容",不该让编辑单方面开启。
  getContentAutomation(): Promise<ContentAutomationDto>;
  updateContentAutomation(dto: UpdateContentAutomationDto): Promise<ContentAutomationDto>;
  listTopics(params?: TopicListQuery): Promise<TopicListDto>;
  getTopic(id: string): Promise<TopicReviewDto>;
  planTopics(limit?: number): Promise<PlanTopicsResultDto>;
  rejectTopic(id: string): Promise<TopicCandidateDto>;
  approveTopic(id: string): Promise<TopicCandidateDto>;

  // ---- 增长: 监测与提醒 (读 VIEWER+;标记已知悉 EDITOR+;改配置 ADMIN+) ----
  getMonitor(): Promise<GrowthMonitorDto>;
  updateMonitor(dto: UpdateGrowthMonitorDto): Promise<GrowthMonitorDto>;
  listAlerts(params?: GrowthAlertListQuery): Promise<GrowthAlertListDto>;
  acknowledgeAlert(id: string): Promise<GrowthAlertDto>;

  // ---- 增长: AI 引擎收录 (读 VIEWER+;问题与触发探测 EDITOR+;配置 ADMIN+) ----
  // 触发探测要 EDITOR 是因为每次都会调用付费的外部引擎 API。
  getAeoOverview(): Promise<AeoOverviewDto>;
  getAeoConfig(): Promise<AeoConfigDto>;
  updateAeoConfig(dto: UpdateAeoConfigDto): Promise<AeoConfigDto>;
  listAeoQuestions(): Promise<AeoQuestionDto[]>;
  addAeoQuestion(text: string): Promise<AeoQuestionDto>;
  deleteAeoQuestion(id: string): Promise<void>;
  suggestAeoQuestions(): Promise<SuggestAeoQuestionsResultDto>;
  runAeoProbe(): Promise<{ queued: number }>;

  // ---- 增长: 自动托管 (读 VIEWER+;开关 ADMIN+) ----
  getAutopilot(): Promise<AutopilotStatusDto>;
  updateAutopilot(dto: UpdateAutopilotDto): Promise<AutopilotStatusDto>;

  // ---- 增长: 周报(仪表盘第一屏,只读) ----
  getGrowthDigest(): Promise<GrowthDigestDto>;
}
