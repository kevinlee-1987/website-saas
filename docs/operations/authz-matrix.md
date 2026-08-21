# 权限矩阵(自动生成,勿手改)

> 由 `apps/api/scripts/authz-matrix.ts` 读**装饰器元数据**导出 —— 与运行时守卫读的是同一份,
> 不是手写清单。改了守卫/角色装饰器后重跑刷新:
> `cd apps/api && npx tsx scripts/authz-matrix.ts --out ../../docs/operations/authz-matrix.md`
>
> 「允许角色」对租户后台已按层级展开(OWNER>ADMIN>EDITOR>VIEWER,装饰器写的是最低要求)。
> 模块门控:站点未启用该模块时,后台 403 / 公开前台 404。
>
> 矩阵与真实响应的一致性由 `apps/api/test/authz-matrix.e2e.ts` 断言(每类角色实打实发请求)。

共 237 条路由。

## 元数据看不见的门控(人工维护)

- `GET /metrics`:装饰器上无守卫,实际由 handler 内的 `METRICS_TOKEN` 门控 ——
  **不设该环境变量则完全公开**。生产必须设置,否则请求量/状态码分布对外可见。
- 公开 `/site/**` 的租户作用域来自中间件解析的 Host / `X-Tenant-Slug`,不信任请求体;
  租户 SUSPENDED / CANCELLED 时这些端点一律 403。
- 租户后台角色是**分级**的:守卫比较 membership 角色的 rank ≥ 装饰器要求的最低 rank,
  且 token 携带的 membership 必须命中当前解析出的 tenantId(跨租户的核心防线)。

## 公开(无认证守卫;租户由 Host / X-Tenant-Slug 解析)(25)

| 方法 | 路径 | 允许角色 | 模块门控 | 控制器 |
| --- | --- | --- | --- | --- |
| POST | `/auth/login` | 任何人 | — | AuthController |
| POST | `/auth/mfa/verify` | 任何人 | — | AuthController |
| GET | `/health` | 任何人 | — | HealthController |
| GET | `/health/ready` | 任何人 | — | HealthController |
| GET | `/metrics` | 任何人 | — | MetricsController |
| POST | `/site/ai-chat` | 任何人 | — | SiteChatController |
| POST | `/site/ai-chat/stream` | 任何人 | — | SiteChatController |
| GET | `/site/categories` | 任何人 | products | SiteProductController |
| POST | `/site/customer/login` | 任何人 | customerGroup | SiteCustomerController |
| GET | `/site/forms/:slug` | 任何人 | forms | SiteFormController |
| POST | `/site/forms/:slug/submit` | 任何人 | forms | SiteFormController |
| GET | `/site/pages/:slug` | 任何人 | pages | SitePageController |
| GET | `/site/pages/:slug/mode` | 任何人 | pages | SitePageController |
| GET | `/site/portfolio` | 任何人 | portfolio | SitePortfolioController |
| GET | `/site/portfolio/:slug` | 任何人 | portfolio | SitePortfolioController |
| GET | `/site/portfolio/industries` | 任何人 | portfolio | SitePortfolioController |
| GET | `/site/posts` | 任何人 | blog | SiteBlogController |
| GET | `/site/posts/:slug` | 任何人 | blog | SiteBlogController |
| GET | `/site/products` | 任何人 | products | SiteProductController |
| GET | `/site/products/:slug` | 任何人 | products | SiteProductController |
| POST | `/site/quotes` | 任何人 | quote | SiteQuoteController |
| GET | `/site/robots.txt` | 任何人 | — | SiteSeoController |
| GET | `/site/runtime-config` | 任何人 | — | SiteRuntimeController |
| GET | `/site/sitemap-:type-:page.xml` | 任何人 | — | SiteSeoController |
| GET | `/site/sitemap.xml` | 任何人 | — | SiteSeoController |

## 买家门户(第三身份;CustomerAuthGuard)(6)

| 方法 | 路径 | 允许角色 | 模块门控 | 控制器 |
| --- | --- | --- | --- | --- |
| GET | `/site/customer/me` | 任何已认证身份 | customerGroup | SiteCustomerController |
| GET | `/site/customer/products` | 任何已认证身份 | customerGroup, products | SitePortalController |
| GET | `/site/customer/quotes` | 任何已认证身份 | customerGroup, quote | SitePortalController |
| POST | `/site/customer/quotes` | 任何已认证身份 | customerGroup, quote | SitePortalController |
| GET | `/site/customer/quotes/:id` | 任何已认证身份 | customerGroup, quote | SitePortalController |
| POST | `/site/customer/quotes/:id/reorder` | 任何已认证身份 | customerGroup, quote | SitePortalController |

## 仅需登录(未绑角色)(5)

| 方法 | 路径 | 允许角色 | 模块门控 | 控制器 |
| --- | --- | --- | --- | --- |
| POST | `/auth/change-password` | 任何已认证身份 | — | AuthController |
| POST | `/auth/mfa/disable` | 任何已认证身份 | — | AuthController |
| POST | `/auth/mfa/enable` | 任何已认证身份 | — | AuthController |
| POST | `/auth/mfa/setup` | 任何已认证身份 | — | AuthController |
| GET | `/auth/mfa/status` | 任何已认证身份 | — | AuthController |

## 租户后台(JwtAuthGuard + TenantRoleGuard)(157)

| 方法 | 路径 | 允许角色 | 模块门控 | 控制器 |
| --- | --- | --- | --- | --- |
| GET | `/admin/aeo` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminAeoController |
| GET | `/admin/aeo/config` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminAeoController |
| PATCH | `/admin/aeo/config` | ADMIN / OWNER | — | AdminAeoController |
| GET | `/admin/aeo/questions` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminAeoController |
| POST | `/admin/aeo/questions` | EDITOR / ADMIN / OWNER | — | AdminAeoController |
| DELETE | `/admin/aeo/questions/:id` | EDITOR / ADMIN / OWNER | — | AdminAeoController |
| POST | `/admin/aeo/questions/suggest` | EDITOR / ADMIN / OWNER | — | AdminAeoController |
| POST | `/admin/aeo/run` | EDITOR / ADMIN / OWNER | — | AdminAeoController |
| POST | `/admin/ai/agent/execute` | ADMIN / OWNER | — | AdminAgentController |
| POST | `/admin/ai/agent/plan` | ADMIN / OWNER | — | AdminAgentController |
| GET | `/admin/ai/agent/tools` | ADMIN / OWNER | — | AdminAgentController |
| GET | `/admin/ai/balance` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/content` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/content/stream` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/design/field` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/design/restyle` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/generate-site` | ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/generate-site/apply` | ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/generate-site/brief` | ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/generate-site/proposals` | ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/image` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| GET | `/admin/ai/pricing` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/product-optimize` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/seo` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/topics` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| GET | `/admin/ai/topup-requests` | ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/topup-requests` | ADMIN / OWNER | — | AdminAiController |
| POST | `/admin/ai/translate` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| GET | `/admin/ai/usage` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| GET | `/admin/ai/usage-summary` | EDITOR / ADMIN / OWNER | — | AdminAiController |
| GET | `/admin/audit-events` | ADMIN / OWNER | — | AdminAuditController |
| GET | `/admin/autopilot` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminAutopilotController |
| PATCH | `/admin/autopilot` | ADMIN / OWNER | — | AdminAutopilotController |
| GET | `/admin/billing/plans` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminBillingController |
| GET | `/admin/billing/subscription` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminBillingController |
| GET | `/admin/brands` | VIEWER / EDITOR / ADMIN / OWNER | products | AdminBrandController |
| POST | `/admin/brands` | EDITOR / ADMIN / OWNER | products | AdminBrandController |
| DELETE | `/admin/brands/:id` | EDITOR / ADMIN / OWNER | products | AdminBrandController |
| PATCH | `/admin/brands/:id` | EDITOR / ADMIN / OWNER | products | AdminBrandController |
| GET | `/admin/categories` | VIEWER / EDITOR / ADMIN / OWNER | products | AdminCategoryController |
| POST | `/admin/categories` | EDITOR / ADMIN / OWNER | products | AdminCategoryController |
| DELETE | `/admin/categories/:id` | EDITOR / ADMIN / OWNER | products | AdminCategoryController |
| PATCH | `/admin/categories/:id` | EDITOR / ADMIN / OWNER | products | AdminCategoryController |
| POST | `/admin/compliance/erase` | OWNER | — | ComplianceController |
| GET | `/admin/compliance/erasure-preview` | OWNER | — | ComplianceController |
| GET | `/admin/compliance/export` | OWNER | — | ComplianceController |
| GET | `/admin/content-automation` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminContentController |
| PATCH | `/admin/content-automation` | ADMIN / OWNER | — | AdminContentController |
| POST | `/admin/content-automation/plan` | EDITOR / ADMIN / OWNER | — | AdminContentController |
| GET | `/admin/content-automation/topics` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminContentController |
| GET | `/admin/content-automation/topics/:id` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminContentController |
| POST | `/admin/content-automation/topics/:id/approve` | EDITOR / ADMIN / OWNER | — | AdminContentController |
| POST | `/admin/content-automation/topics/:id/reject` | EDITOR / ADMIN / OWNER | — | AdminContentController |
| GET | `/admin/content-revisions/:type/:id` | VIEWER / EDITOR / ADMIN / OWNER | — | ContentRevisionController |
| GET | `/admin/content-revisions/:type/:id/:version` | VIEWER / EDITOR / ADMIN / OWNER | — | ContentRevisionController |
| POST | `/admin/content-revisions/:type/:id/:version/restore` | EDITOR / ADMIN / OWNER | — | ContentRevisionController |
| GET | `/admin/content-revisions/:type/:id/diff` | VIEWER / EDITOR / ADMIN / OWNER | — | ContentRevisionController |
| GET | `/admin/custom-templates` | ADMIN / OWNER | — | AdminCustomTemplateController |
| GET | `/admin/customer-groups` | ADMIN / OWNER | customerGroup | AdminCustomerGroupController |
| POST | `/admin/customer-groups` | ADMIN / OWNER | customerGroup | AdminCustomerGroupController |
| DELETE | `/admin/customer-groups/:id` | ADMIN / OWNER | customerGroup | AdminCustomerGroupController |
| PATCH | `/admin/customer-groups/:id` | ADMIN / OWNER | customerGroup | AdminCustomerGroupController |
| GET | `/admin/customers` | ADMIN / OWNER | customerGroup | AdminCustomerController |
| POST | `/admin/customers` | ADMIN / OWNER | customerGroup | AdminCustomerController |
| DELETE | `/admin/customers/:id` | ADMIN / OWNER | customerGroup | AdminCustomerController |
| PATCH | `/admin/customers/:id` | ADMIN / OWNER | customerGroup | AdminCustomerController |
| GET | `/admin/domains` | ADMIN / OWNER | — | DomainController |
| POST | `/admin/domains` | ADMIN / OWNER | — | DomainController |
| DELETE | `/admin/domains/:id` | ADMIN / OWNER | — | DomainController |
| POST | `/admin/domains/:id/refresh` | ADMIN / OWNER | — | DomainController |
| GET | `/admin/forms` | EDITOR / ADMIN / OWNER | forms | AdminFormController |
| POST | `/admin/forms` | EDITOR / ADMIN / OWNER | forms | AdminFormController |
| GET | `/admin/forms/:id` | EDITOR / ADMIN / OWNER | forms | AdminFormController |
| PATCH | `/admin/forms/:id` | EDITOR / ADMIN / OWNER | forms | AdminFormController |
| GET | `/admin/forms/:id/submissions` | ADMIN / OWNER | forms | AdminFormController |
| GET | `/admin/growth/digest` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminDigestController |
| POST | `/admin/insights/connect` | ADMIN / OWNER | — | AdminInsightsController |
| GET | `/admin/insights/opportunities` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminInsightsController |
| GET | `/admin/insights/overview` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminInsightsController |
| GET | `/admin/insights/pages` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminInsightsController |
| GET | `/admin/insights/queries` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminInsightsController |
| GET | `/admin/insights/status` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminInsightsController |
| GET | `/admin/leads` | ADMIN / OWNER | — | AdminLeadController |
| POST | `/admin/leads` | ADMIN / OWNER | — | AdminLeadController |
| GET | `/admin/leads/:id` | ADMIN / OWNER | — | AdminLeadController |
| PATCH | `/admin/leads/:id` | ADMIN / OWNER | — | AdminLeadController |
| POST | `/admin/leads/:id/notes` | ADMIN / OWNER | — | AdminLeadController |
| GET | `/admin/leads/funnel` | ADMIN / OWNER | — | AdminLeadController |
| GET | `/admin/media` | EDITOR / ADMIN / OWNER | — | MediaController |
| POST | `/admin/media` | EDITOR / ADMIN / OWNER | — | MediaController |
| GET | `/admin/members` | OWNER | — | AdminMemberController |
| DELETE | `/admin/members/:membershipId` | OWNER | — | AdminMemberController |
| POST | `/admin/members/invite` | OWNER | — | AdminMemberController |
| PATCH | `/admin/members/password` | OWNER | — | AdminMemberController |
| PATCH | `/admin/members/role` | OWNER | — | AdminMemberController |
| GET | `/admin/monitor` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminMonitorController |
| PATCH | `/admin/monitor` | ADMIN / OWNER | — | AdminMonitorController |
| GET | `/admin/monitor/alerts` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminMonitorController |
| POST | `/admin/monitor/alerts/:id/acknowledge` | EDITOR / ADMIN / OWNER | — | AdminMonitorController |
| GET | `/admin/orders` | VIEWER / EDITOR / ADMIN / OWNER | quote | AdminOrderController |
| GET | `/admin/orders/:id` | VIEWER / EDITOR / ADMIN / OWNER | quote | AdminOrderController |
| PATCH | `/admin/orders/:id` | ADMIN / OWNER | quote | AdminOrderController |
| GET | `/admin/pages` | VIEWER / EDITOR / ADMIN / OWNER | pages | AdminPageController |
| POST | `/admin/pages` | EDITOR / ADMIN / OWNER | pages | AdminPageController |
| GET | `/admin/pages/:id` | VIEWER / EDITOR / ADMIN / OWNER | pages | AdminPageController |
| PATCH | `/admin/pages/:id` | EDITOR / ADMIN / OWNER | pages | AdminPageController |
| PATCH | `/admin/pages/:id/status` | EDITOR / ADMIN / OWNER | pages | AdminPageController |
| PATCH | `/admin/pages/:id/translations` | EDITOR / ADMIN / OWNER | pages | AdminPageController |
| GET | `/admin/portfolio` | EDITOR / ADMIN / OWNER | portfolio | AdminPortfolioController |
| POST | `/admin/portfolio` | EDITOR / ADMIN / OWNER | portfolio | AdminPortfolioController |
| DELETE | `/admin/portfolio/:id` | EDITOR / ADMIN / OWNER | portfolio | AdminPortfolioController |
| GET | `/admin/portfolio/:id` | EDITOR / ADMIN / OWNER | portfolio | AdminPortfolioController |
| PATCH | `/admin/portfolio/:id` | EDITOR / ADMIN / OWNER | portfolio | AdminPortfolioController |
| POST | `/admin/portfolio/:id/restore` | EDITOR / ADMIN / OWNER | portfolio | AdminPortfolioController |
| PATCH | `/admin/portfolio/:id/status` | EDITOR / ADMIN / OWNER | portfolio | AdminPortfolioController |
| PATCH | `/admin/portfolio/:id/translations` | EDITOR / ADMIN / OWNER | portfolio | AdminPortfolioController |
| GET | `/admin/post-categories` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminPostCategoryController |
| POST | `/admin/post-categories` | EDITOR / ADMIN / OWNER | — | AdminPostCategoryController |
| DELETE | `/admin/post-categories/:id` | EDITOR / ADMIN / OWNER | — | AdminPostCategoryController |
| PATCH | `/admin/post-categories/:id` | EDITOR / ADMIN / OWNER | — | AdminPostCategoryController |
| GET | `/admin/posts` | VIEWER / EDITOR / ADMIN / OWNER | blog | AdminPostController |
| POST | `/admin/posts` | EDITOR / ADMIN / OWNER | blog | AdminPostController |
| DELETE | `/admin/posts/:id` | EDITOR / ADMIN / OWNER | blog | AdminPostController |
| GET | `/admin/posts/:id` | VIEWER / EDITOR / ADMIN / OWNER | blog | AdminPostController |
| PATCH | `/admin/posts/:id` | EDITOR / ADMIN / OWNER | blog | AdminPostController |
| DELETE | `/admin/posts/:id/purge` | EDITOR / ADMIN / OWNER | blog | AdminPostController |
| POST | `/admin/posts/:id/restore` | EDITOR / ADMIN / OWNER | blog | AdminPostController |
| PATCH | `/admin/posts/:id/status` | EDITOR / ADMIN / OWNER | blog | AdminPostController |
| PATCH | `/admin/posts/:id/translations` | EDITOR / ADMIN / OWNER | blog | AdminPostController |
| GET | `/admin/price-tiers` | ADMIN / OWNER | priceTier | AdminPriceTierController |
| PUT | `/admin/price-tiers` | ADMIN / OWNER | priceTier | AdminPriceTierController |
| GET | `/admin/price-tiers/effective` | ADMIN / OWNER | priceTier | AdminPriceTierController |
| GET | `/admin/products` | VIEWER / EDITOR / ADMIN / OWNER | products | AdminProductController |
| POST | `/admin/products` | EDITOR / ADMIN / OWNER | products | AdminProductController |
| DELETE | `/admin/products/:id` | EDITOR / ADMIN / OWNER | products | AdminProductController |
| GET | `/admin/products/:id` | VIEWER / EDITOR / ADMIN / OWNER | products | AdminProductController |
| PATCH | `/admin/products/:id` | EDITOR / ADMIN / OWNER | products | AdminProductController |
| DELETE | `/admin/products/:id/purge` | EDITOR / ADMIN / OWNER | products | AdminProductController |
| POST | `/admin/products/:id/restore` | EDITOR / ADMIN / OWNER | products | AdminProductController |
| PATCH | `/admin/products/:id/status` | EDITOR / ADMIN / OWNER | products | AdminProductController |
| PATCH | `/admin/products/:id/translations` | EDITOR / ADMIN / OWNER | products | AdminProductController |
| GET | `/admin/quotes` | EDITOR / ADMIN / OWNER | quote | AdminQuoteController |
| POST | `/admin/quotes/:id/price` | ADMIN / OWNER | quote | AdminQuoteController |
| POST | `/admin/quotes/:id/to-order` | ADMIN / OWNER | quote | AdminQuoteController |
| POST | `/admin/seo/attach` | EDITOR / ADMIN / OWNER | — | AdminSeoController |
| GET | `/admin/site` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminSiteController |
| PATCH | `/admin/site` | ADMIN / OWNER | — | AdminSiteController |
| POST | `/admin/site/apply-blueprint/:key` | ADMIN / OWNER | — | AdminSiteController |
| POST | `/admin/site/apply-skin/:skinId` | ADMIN / OWNER | — | AdminSiteController |
| GET | `/admin/site/blueprints` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminSiteController |
| GET | `/admin/site/skins` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminSiteController |
| GET | `/admin/tags` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminTagController |
| POST | `/admin/tags` | EDITOR / ADMIN / OWNER | — | AdminTagController |
| GET | `/admin/templates` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminTemplateController |
| GET | `/admin/themes` | VIEWER / EDITOR / ADMIN / OWNER | — | AdminThemeController |
| POST | `/admin/themes` | EDITOR / ADMIN / OWNER | — | AdminThemeController |
| PATCH | `/admin/themes/:id` | EDITOR / ADMIN / OWNER | — | AdminThemeController |

## 渠道后台(ResellerRoleGuard)(4)

| 方法 | 路径 | 允许角色 | 模块门控 | 控制器 |
| --- | --- | --- | --- | --- |
| GET | `/reseller/audit-events` | OWNER / ADMIN | — | ResellerAuditController |
| GET | `/reseller/workspaces` | VIEWER | — | ResellerWorkspaceController |
| POST | `/reseller/workspaces` | ADMIN | — | ResellerWorkspaceController |
| GET | `/reseller/workspaces/:id` | VIEWER | — | ResellerWorkspaceController |

## 平台后台(PlatformRoleGuard)(40)

| 方法 | 路径 | 允许角色 | 模块门控 | 控制器 |
| --- | --- | --- | --- | --- |
| GET | `/platform/admins` | SUPER_ADMIN | — | PlatformAdminController |
| POST | `/platform/admins` | SUPER_ADMIN | — | PlatformAdminController |
| DELETE | `/platform/admins/:id` | SUPER_ADMIN | — | PlatformAdminController |
| PATCH | `/platform/admins/:id/password` | SUPER_ADMIN | — | PlatformAdminController |
| GET | `/platform/ai-config` | SUPER_ADMIN | — | PlatformAiConfigController |
| POST | `/platform/ai-config` | SUPER_ADMIN | — | PlatformAiConfigController |
| POST | `/platform/ai-config/test` | SUPER_ADMIN | — | PlatformAiConfigController |
| GET | `/platform/ai-report` | SUPER_ADMIN / BILLING | — | PlatformAiReportController |
| GET | `/platform/audit-events` | SUPER_ADMIN / SUPPORT | — | PlatformAuditController |
| GET | `/platform/custom-templates` | SUPER_ADMIN | — | PlatformCustomTemplateController |
| POST | `/platform/custom-templates` | SUPER_ADMIN | — | PlatformCustomTemplateController |
| DELETE | `/platform/custom-templates/:id` | SUPER_ADMIN | — | PlatformCustomTemplateController |
| GET | `/platform/custom-templates/:id` | SUPER_ADMIN | — | PlatformCustomTemplateController |
| PATCH | `/platform/custom-templates/:id` | SUPER_ADMIN | — | PlatformCustomTemplateController |
| PATCH | `/platform/custom-templates/:id/publish` | SUPER_ADMIN | — | PlatformCustomTemplateController |
| GET | `/platform/gsc-accounts` | SUPER_ADMIN | — | PlatformGscController |
| POST | `/platform/gsc-accounts` | SUPER_ADMIN | — | PlatformGscController |
| DELETE | `/platform/gsc-accounts/:id` | SUPER_ADMIN | — | PlatformGscController |
| GET | `/platform/jobs` | SUPER_ADMIN | — | JobsController |
| POST | `/platform/jobs` | SUPER_ADMIN | — | JobsController |
| POST | `/platform/jobs/:id/retry` | SUPER_ADMIN | — | JobsController |
| GET | `/platform/resellers` | SUPER_ADMIN / BILLING / SUPPORT / SALES | — | PlatformResellerController |
| POST | `/platform/resellers` | SUPER_ADMIN / SALES | — | PlatformResellerController |
| DELETE | `/platform/resellers/:id` | SUPER_ADMIN | — | PlatformResellerController |
| PATCH | `/platform/resellers/:id/status` | SUPER_ADMIN / SALES | — | PlatformResellerController |
| GET | `/platform/subscriptions` | SUPER_ADMIN / BILLING / SUPPORT / SALES | — | PlatformSubscriptionController |
| GET | `/platform/subscriptions/:tenantId` | SUPER_ADMIN / BILLING / SUPPORT / SALES | — | PlatformSubscriptionController |
| PATCH | `/platform/subscriptions/:tenantId` | SUPER_ADMIN / BILLING / SALES | — | PlatformSubscriptionController |
| GET | `/platform/templates` | SUPER_ADMIN / BILLING / SUPPORT | — | PlatformTemplateController |
| PATCH | `/platform/templates/:id/publish` | SUPER_ADMIN | — | PlatformTemplateController |
| GET | `/platform/tenants` | SUPER_ADMIN / BILLING / SUPPORT / SALES | — | PlatformTenantController |
| POST | `/platform/tenants` | SUPER_ADMIN / SALES | — | PlatformTenantController |
| DELETE | `/platform/tenants/:id` | SUPER_ADMIN | — | PlatformTenantController |
| GET | `/platform/tenants/:id` | SUPER_ADMIN / BILLING / SUPPORT / SALES | — | PlatformTenantController |
| PATCH | `/platform/tenants/:id` | SUPER_ADMIN / SALES | — | PlatformTenantController |
| POST | `/platform/tenants/:id/ai-credits` | SUPER_ADMIN / SALES | — | PlatformAiCreditsController |
| PATCH | `/platform/tenants/:id/owner-password` | SUPER_ADMIN | — | PlatformTenantController |
| PATCH | `/platform/tenants/:id/status` | SUPER_ADMIN / SALES | — | PlatformTenantController |
| GET | `/platform/topup-requests` | SUPER_ADMIN / SALES / BILLING | — | PlatformTopupController |
| POST | `/platform/topup-requests/:id/review` | SUPER_ADMIN / SALES / BILLING | — | PlatformTopupController |
