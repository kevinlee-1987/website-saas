> **归档文档 · 📘 历史记录** ·  归档于 2026-08-20
>
> MVP 阶段(Phase 0–2)的多 agent 编排进度台账。**当前待办的唯一事实来源是根目录 `TODO.md`**,商业化各节点的验收记录在 `docs/commercialization-workflow.md`。本文件只用于回溯当初怎么做的。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# PROGRESS — Site-Builder SAAS MVP

> Commander 维护。每完成一项打勾并记录提交。
> 任何任务若需改 prisma/schema.prisma → 停下回报 Commander,不得自行迁移。
> 执行节奏:Phase 0 串行 → Phase 1 分两批 fan-out (省 Max 5x 配额) → Phase 2 收口。

图例:⬜ 未开始 / 🟦 进行中 / ✅ 完成 | 归属 = Commander(CMD)/A/B/C/D/Reviewer(RV)

---

## Phase 0 — 数据契约冻结 (CMD 独占,串行) ✅

- ✅ **T0.1** prisma/schema.prisma 全模型 (两层后台/文章/产品/SEO/媒体/询价) — CMD
- ✅ **T0.2** contracts/ 四契约 + tsc 通过 — CMD
- ✅ **T0.3** `npx prisma migrate dev` 跑通 + 种子数据 (1 平台管理员 + 1 示例租户 + 2 模板) — CMD
  - 验收:迁移成功 (migrations/20260615161213_init),seed 后能查到 1 Tenant(demo) / 2 Template(b2b-classic, shop-modern);DB 在 127.0.0.1:5433 healthy

---

## Phase 1 批次一 — 主链路验证 (CMD fan-out → A + C) 

- ✅ **T1.1** 多租户中间件 + 双层 RBAC 守卫 (PlatformRole / TenantRole) — A
  - 依赖:T0.3 | 验收:跨租户访问被拒的单测通过 | feat: 子域名+X-Tenant-Slug 解析中间件、JWT(platform/tenant 双主体)、PlatformRoleGuard/TenantRoleGuard 隔离、/auth/login + 平台/租户成员管理路由,e2e 38/38 通过
- ✅ **T1.2** 主题引擎:Template 注册/上下架、ThemeConfig CRUD、/site/runtime-config — A
  - 依赖:T1.1 | 验收:切换 activeThemeId 后 runtime-config 返回对应 tokens | feat: 模板上下架、主题 CRUD(tokens/assets 白名单清洗防 XSS/CSS 注入/原型污染)、站点切肤、公开 runtime-config 按子域名返回 tokens
- ✅ **T1.3** 媒体库后端 (上传 + 元数据回写,A 建表供 B/D 共用) — A
  - 依赖:T1.1 | 验收:上传一张图返回 url + alt 可写 | feat: multipart 上传到 uploads/{tenantId}/、静态暴露 /uploads、元数据回写 MediaAsset(强制 tenantId 隔离)、GET/POST /admin/media (EDITOR+)
- ✅ **T1.4** 前端骨架:独立工程 + 租户子后台外壳 (/admin) + 登录态 — C
  - 验收通过:apps/web (Next 14 App Router) + packages/ui 设计系统;API client 层集中在 src/lib/api,mock/真实经 NEXT_PUBLIC_USE_MOCK 一键切换(组件零改动);登录(owner@demo.com/demo1234)→/admin 仪表盘已浏览器自测;侧边导航按角色门槛(OWNER 全可见,文章/产品/SEO/媒体库/成员占位)。typecheck/lint/build 全绿
- ✅ **T1.5** 模板渲染层:读 runtime-config 动态换肤,默认 Dark Slate+Indigo + light/dark — C
  - 验收通过:token 经白名单(仅 hex)校验后注入 CSS 变量 --brand/--tenant-bg;默认 Indigo(#4F46E5)+Dark Slate(#0F172A)已验证;切 activeThemeId 后 /admin 实时预览 + /site 公开页换肤生效、无白屏(CSS 变量过渡);light/dark toggle 独立于租户主题色。A 的真实接口(login/runtime-config)已就绪,设 NEXT_PUBLIC_USE_MOCK=0 即可切真实

> ✅ 批次一关卡已过 (CMD 2026-06-16 抽查+验证):
>   - 抽查目录边界:A 仅写 apps/api/src/{tenant,theme,media,common,auth,prisma}/、C 仅写 apps/web/**+packages/ui/**,无越界、未改 prisma/schema.prisma。
>   - API e2e 46/46 通过 (登录+双层RBAC隔离+跨租越权+主题切换+原型污染/CSS注入防护+媒体库)。
>   - 端到端 HTTP 冒烟「登录→列模板[b2b-classic,shop-modern]→建主题→切 activeThemeId→runtime-config tokens 切换→切回默认」全通。
>   - 前端 typecheck + production build 全绿 (7 路由)。
>   → 批次二 (B+D, C 续接) 待 Kevin 放行。

---

## Phase 1 批次二 — 商店 + 博客 (CMD fan-out → B + D，C 续接后台页)

- ✅ **T1.6** 商店后端:Product/Variant/Category CRUD + 发布状态机 — B
  - 依赖:T1.1 | 验收:建产品→上架→前台可询价 e2e 通 | feat: Product/Variant/Category CRUD(强制 tenantId 隔离、slug 租户内唯一 409)、发布状态机(DRAFT/SCHEDULED/PUBLISHED/ARCHIVED 合法跃迁校验)、ProductVariant.attrs 走 json-sanitize 白名单(原型污染/XSS curl 实证 400)
- ✅ **T1.7** B2B 询价流:CreateQuote → 出报价(Incoterms 计价)→ 转订单 — B
  - 依赖:T1.6 | 验收:询价转订单 e2e + 价格精度单测 | feat: 公开 /site/quotes(tenant 来自中间件不信 body)、Incoterms 纯函数计价(FOB/CIF/DDP,CIF 保险闭式解 insurance=(goods+freight)*r/(1-r)、全程 Prisma.Decimal 不经 float)、负数/qty=0 双层防护、Quote/Order 状态机、转订单幂等(quoteId @unique);pricing 单测 28/28
- ✅ **T1.8** 博客后端:Post/Category/Tag CRUD + 草稿/定时/发布 — D
  - 依赖:T1.1 | 验收:发布文章→sitemap 可见 e2e 通 | feat: Post/PostCategory/Tag CRUD(tenantId 隔离、slug 租户内唯一 409、跨租户挂他人分类被拒)、状态机(DRAFT/SCHEDULED 需 publishAt/PUBLISHED/ARCHIVED,publishedAt 正确落地)
- ✅ **T1.9** SEO 引擎:SeoMeta 统一面板(文章+产品)+ sitemap.xml/robots + hreflang — D
  - 依赖:T1.6, T1.8 | 验收:发布后 sitemap 含该 URL,meta/jsonLd/hreflang 完整 | feat: /admin/seo/attach 文章+产品共用 SeoMeta(建+连外键事务,product 仅写 seoMetaId 不碰 B 代码)、jsonLd/hreflang 走 seo-sanitize(原型污染/XSS/深度限制)、packages/seo 纯函数生成 sitemap.xml(XML 转义防注入)/robots.txt/hreflang,按 PUBLISHED 聚合+按 tenant 隔离;sitemap 单测 30/30
- ✅ **T1.10** 后台业务页:产品发布页 / 文章发布页 / SEO 配置页 / 媒体库页 / 询价订单页 — C
  - 依赖:T1.6–T1.9 契约 | 验收:五页增删改查可用,真实 API 三条冒烟(产品建→上架 / 文章建→发布 / 询价→报价→转订单)全 PASS | feat: ApiClient 扩 23 方法(mock+real 双实现,NEXT_PUBLIC_USE_MOCK 切换)、五业务页沿用 Dark Slate+Indigo 设计系统、SeoPanel 文章/产品复用、媒体 multipart 上传、状态机合法跃迁按钮化、金额全程 string;packages/ui 补 Textarea/Select/Badge/Modal;nav 翻 enabled+新增询价订单+SEO 门槛纠偏 EDITOR+;typecheck/lint/build 全绿

> ✅ 批次二后端关卡已过 (CMD 2026-06-16 收口+验证):
>   - 抽查边界:B 仅写 apps/api/src/shop/、D 仅写 apps/api/src/blog/+packages/seo/,均未改 schema/app.module/contracts,未互相越界(mtime+目录核验)。app.module 接线(注册 Shop/BlogModule)由 CMD 统一完成,避免 B/D 撞车。
>   - 整合 e2e(单进程):批次一回归 46/46 + 商店 38/38 + 博客SEO 36/36,共 120 通过 0 失败;另 pricing 28 + sitemap 30 纯函数单测全过。
>   - 收口修两处:price 端点 201→200(动作语义);商店 e2e 原型污染用例假阴性(JS 字面量 __proto__ 蒸发)→改 constructor 真向量,并 curl 实证 __proto__/constructor/prototype/CSS 注入均被 400 拦截。
>   - ⚠️ 技术债(Phase 2 处理):无 npm workspaces,packages/seo 经其编译产物 dist 被 api 引用(相对路径),改 sitemap.ts 后需 `cd packages/seo && npx tsc` 重建;建议后续上 workspaces + tsconfig paths。
>   → 待 Kevin 放行:C 接 T1.10 后台业务页(契约已稳)。

> ✅ T1.10 + 批次二整体收口 (CMD 2026-06-16):
>   - C 边界干净(仅 apps/web + packages/ui),五页 + ApiClient mock/real 双实现 + nav 纠偏,typecheck/lint/build 全绿,真实 API 三条主流程冒烟全 PASS。
>   - 🐞 收口发现并修复跨模块缺陷:B 给 ProductVariant.attrs 误用了 A 的 CSS-token 级 ASCII 白名单(sanitizeAssets),导致中文卖家无法填中文属性值(颜色「黑」等被 400)。新增 shop/attrs-sanitize.ts(Unicode 友好,仍拦原型污染/XSS/控制字符/超长),shop.service 切换;attrs 单测 15/15;curl+tsx 实证中文放行(201)、攻击向量(__proto__/constructor/prototype/<script>/javascript:)全 400。前端「仅限 ASCII」提示与 mock 种子已改回中文。
>   - 全量 e2e 终态:批次一 46 + 商店 38 + 博客SEO 36 = 120 通过 0 失败;单测 pricing 28 + sitemap 30 + attrs 15。
>   → Phase 1 全部完成。待 Kevin 放行 Phase 2(T2.1 mock→真实全切+平台总控最小集 / T2.2 Reviewer 安全审 REVIEW.md)。

---

## Phase 2 — 集成与收口 (CMD + RV)

- ✅ **T2.1** 前端 mock → 真实 API 全切换 + 平台总控后台最小集(租户开通/封禁/模板上下架) — CMD + C
  - 验收:三条主链路 + 平台链路冒烟全过 | feat(CMD): 构建编排根除 seo footgun(api prebuild 自动重建 packages/seo + 根一键 build,零 node_modules 改动;全量 workspaces 留 post-MVP)| feat(C): 平台外壳+守卫+登录分流(memberships 空→/platform)、租户列表/开通/封禁恢复、模板上下架 UI、ApiClient 平台方法(mock+real,平台态不发 X-Tenant-Slug)、默认切真实 API(NEXT_PUBLIC_USE_MOCK 默认 0)
  - CMD 独立验证:平台 HTTP 冒烟(开通 TRIAL→封禁 SUSPENDED→恢复 ACTIVE、模板下架后租户可见 2→1、租户 token 访问平台接口 403);web typecheck/build 绿(/platform + /platform/templates 路由产出);边界干净(C 仅 apps/web)
- ✅ **T2.2** 全量安全审查 → REVIEW.md — RV + CMD
  - 清单:多租户越权 / 主题 JSON XSS+原型污染 / 报价精度负数 / N+1 / sitemap 注入
  - 验收达成:REVIEW.md 出 P0×2/P1×5/P2×6;**2 个 P0 已修并验证**(P0-1 JWT 弱密钥→fail-fast+强密钥;P0-2 throttler 登录 5/min+helmet+口令策略),P1/P2 列入 backlog
  - 重点 5 项经 Reviewer 逐行核实成立:多租户隔离(全 service 强制 tenantId + 按 id 防 IDOR)、三处用户 JSON 清洗(tokens/attrs/jsonLd 防原型污染+XSS)、报价精度(全程 Decimal+负数/rate 防护)、N+1(列表联表查询)、XML 转义(sitemap escapeXml)
  - 修复后全量回归:e2e 120/0(THROTTLE_DISABLED=1 测试态)+ 单测 attrs 15/pricing 28/sitemap 30
  - **P1×5 全部已清(CMD 2026-06-16)**:P1-1 公开询价上限(ArrayMaxSize/Max/MaxLength)、P1-2 SVG XSS(移除 SVG + /uploads CSP/attachment/nosniff)、P1-3 slug 白名单(Post/Product `^[a-z0-9-]{1,80}$` + robots 剥控制字符)、P1-4 SeoMeta 标量清洗(剥<>"+限长+url 协议校验)、P1-5 CORS 白名单(CORS_ORIGINS)。各条均 curl/tsx 实证
  - **P2×6 全部已清(CMD 2026-06-16)**:P2-1 金额整数位上限(DECIMAL_RE)、P2-2 计价错误不透传内部 message、P2-3 sitemap baseUrl 校验 Host/proto(canonical 兜底防投毒)、P2-4 primaryDomain FQDN 校验、P2-5 sitemap take 25000 分页上限+日志、P2-6 payload-guard 扩展校验 req.query。各条均 curl/tsx 实证
  - **REVIEW 清单清零:P0×2 + P1×5 + P2×6 全部已修并验证**。终态回归 e2e 120/0 + 单测 attrs 15/pricing 28/sitemap 30

---

## Phase 2+ — 公开站点前台(闭环补齐,CMD fan-out → B + D + C,2026-06-16)

- ✅ **公开读端点 — 产品(B)**:`GET /site/products`(分页/分类筛选/仅PUBLISHED)、`/site/products/:slug`(详情+seo,非PUBLISHED 404)、`/site/categories`。仅写 shop/,e2e 30/0
- ✅ **公开读端点 — 文章(D)**:`GET /site/posts`(分页/publishedAt desc/列表不返 content)、`/site/posts/:slug`(详情+content+seo,404)。仅写 blog/,e2e 30/0
- ✅ **公开前台页(C)**:`/site` 首页 + `/site/products` 列表(分页+分类)+ `/site/products/[slug]` 详情(变体/MOQ/交期/**询价表单**→POST /site/quotes)+ `/site/blog` 列表 + `/site/blog/[slug]` 详情。套 runtime-config 主题、light/dark;markdown 用 react-markdown(不开 rawHtml,XSS 安全);SEO metadata + JSON-LD(转义防 `</script>` 逃逸);ApiClient 公开读 mock+real;typecheck/lint/build 全绿(17 路由)
- ✅ **契约**:新增 `contracts/site.contract.ts`(公开读契约,CMD 冻结)
- ✅ **seed 增强**:reset 后 demo 即含 2 分类 + 2 已发布产品 + 1 已发布文章,公开站点开箱可浏览
- 收口验证:全量 e2e **180/0**(46+38+36+30+30);浏览器实测 `/site/products` 渲染真实产品卡、`/site` 换肤跟随、询价提交成功、markdown `<script>` 被转义
- 🏁 **三大模块完整闭环**:① 登录→选模板→换肤→**对外站点可访问** ② 建商品→上架→**前台浏览**→询价→报价→转单 ③ 写博客→发布→**前台阅读**+sitemap/SEO

---

## Phase 2+ — 销售开通模型(2026-06-16,CMD)

> 业务定调:线下付款(客服/合同),开通全部由销售人员手动在平台后台完成;首发用子域名预览站确认视觉/功能,自定义域名后置。

- ✅ **SALES 平台角色**:schema enum 加 `SALES`(迁移 `20260616051045_add_sales_role`,增量不重置、demo 数据保留)。授权:SALES 可开通/列表/封禁租户(客户生命周期),**碰不到模板上下架、平台员工管理、租户后台**。
- ✅ **平台员工账号管理**:新增 `POST/GET /platform/admins`(仅 SUPER_ADMIN),超管可给销售/客服/计费开账号(bcrypt 哈希、密码不回传、口令>=10)。
- 验证:超管建 SALES→SALES 登录→开通租户 201/列表 200/封禁 200;改模板 403、建员工 403、进 /admin 403(边界精确)。全量 e2e 180/0 无回归。
- ✅ **平台「员工管理」UI 页(C)**:`/platform/staff`(仅超管)列表+建销售/客服/计费账号;登录返回 `platformRole`,nav 按角色门控(租户管理=全平台角色含 SALES;模板上下架 + 员工管理=仅超管);ApiClient mock+real。typecheck/lint/build 全绿(18 路由),5 条真实冒烟全过(超管见三项 / SALES 仅见租户管理且能开通 / 越权访问 staff 被挡 / 表单校验)。
- ✅ **生产部署清单 `DEPLOY.md`**:VPS+PM2+Caddy,同源反代拓扑(`*.主域/api/*`→API、其余→Web,Host 解析租户、免 CORS),泛解析 DNS + 泛证书(DNS-01),env 清单,migrate deploy+seed,PM2 ecosystem,上线冒烟步骤。
- ⏳ 自定义域名绑定(Host→租户路由 + 逐域名 TLS + DNS 引导)= 唯一未建的真功能,**子域名预览模式现在代码全齐**(详见 DEPLOY.md),首发不阻塞。

---

## Phase 2+ — 账号生命周期(2026-06-16,CMD fan-out → A + C)

> 走「管理员代重置」模型,不依赖邮件、无 schema 改动。

- ✅ **后端(A)**:`POST /auth/change-password`(平台/租户通用,校验旧密码)、`GET /admin/members`(列成员)、邀请改为带 `initialPassword`(堵"邀请后登不了"洞)、OWNER 重置成员密码 / 移除成员、平台超管重置租户OWNER密码 / 硬删租户 / 重置&删除员工。守卫:最后OWNER/最后超管/删自己均挡。account e2e 35/0;全量回归 180/0(共 215)。
- ✅ **前端(C)**:租户成员管理页 `/admin/members`(列/邀请带初始密码/改角色/重置密码/移除,移除所有者禁用)、自助「修改密码」(admin+platform 通用)、平台租户管理增强(重置OWNER密码+硬删租户,超管门控)、平台员工增强(重置/删除)。typecheck/lint/build 全绿;浏览器实测:成员页、SALES 角色门控(只见租户管理、无超管专属危险操作)、修改密码入口均正确。
- ⚠️ 踩坑教训(已修):agent 自测「自助改密」时拿**种子账号**(超管 jan…/kevinlee、owner@demo.com)测试且 revert 未完成 → 把种子密码改坏。Commander 用 prisma 脚本恢复;A 的 e2e 已改为用一次性账号测改密,不再碰种子账号。**规范:改密自测一律用一次性账号。**

---

## Phase 2+ — 自定义域名(Cloudflare for SaaS,2026-06-16,CMD fan-out → A + C)

> 主流方案:Cloudflare for SaaS Custom Hostnames。本地无 CF 走 stub,真签证待生产配 CF。

- ✅ **Schema(CMD)**:新增 `Domain{hostname @unique, cfHostnameId?, status PENDING/ACTIVE/ERROR}` + Tenant 关系(迁移 `20260616083757_add_domain`,增量不重置)。
- ✅ **后端(A)**:`apps/api/src/domain/` 模块——`GET/POST/POST :id/refresh/DELETE /admin/domains`(ADMIN+,tenantId 隔离)、`CloudflareService`(真实/stub 双态,token 空走 stub)、`tenant-resolve` 中间件加 **Host→租户反查**(自定义域名,内存缓存 60s)。hostname FQDN 校验 + 全局唯一(409)+ 防抢占平台域。domain e2e 25/0。
- ✅ **前端(C)**:`/admin/domains` 绑定页——添加域名 + CNAME 配置引导 + 状态徽章(待验证/已生效/错误)+ 刷新 + 删除;ApiClient mock+real(mock 模拟 PENDING→ACTIVE);nav 加「域名」(ADMIN+)。
- 收口验证:接 app.module、全量 e2e **240/0**(含 domain 25);**Host→租户路由实测**:ACTIVE 自定义域名 Host(不带 slug)正确解析到 demo、未绑定域名 403;refresh 端点 201→200、stub cnameTarget 占位修正。
- ⏳ **待你侧 CF 配置才能真上线**:`.env` 填 `CF_API_TOKEN/CF_ZONE_ID/CF_FALLBACK_ORIGIN`(平台域名需托管在 CF + 开通 Custom Hostnames),并在 CF/反代侧配 fallback origin 回源 + Host 透传(详见 DEPLOY.md)。

---

## Phase 2+ — 对象存储(Cloudflare R2 / S3 兼容,2026-06-16,CMD)

> 媒体从本地磁盘迁到对象存储,主流做法;无 schema 改动。

- ✅ **StorageService**(`apps/api/src/media/storage.service.ts`):用 `@aws-sdk/client-s3` 写 R2(S3 兼容)。配了 `R2_*` env → R2(PutObject,url 走 `R2_PUBLIC_BASE`);未配 → **回退本地磁盘 + /uploads 静态**(本地/CI 可跑)。
- ✅ **media 上传改造**:multer `diskStorage`→`memoryStorage`,buffer 交 StorageService;key 强制 `{tenantId}/{uuid}.ext` 隔离。`@aws-sdk/client-s3` 加入 apps/api 依赖。
- 验证:启动日志确认存储后端;本地回退模式下媒体上传 e2e 全过(上传 201 + url + 静态可访问);全量回归 240/0。
- ⏳ **待你侧 R2 配置真上线**:`.env` 填 `R2_ACCOUNT_ID/R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY/R2_BUCKET/R2_PUBLIC_BASE`(桶公开访问建议挂 CF CDN/自定义域名)。详见 DEPLOY.md。
- 将来换 AWS S3:S3Client 改 endpoint/region 即可(代码 S3 兼容)。CDN = 把 R2 公开域名挂到 Cloudflare 即得边缘缓存。

---

## Phase 2+ — AI 功能 + 计量赢利(2026-06-16,CMD fan-out → AI Product)

> 商业模式:靠 AI 消耗赢利。核心是「计量+额度+账本」网关层,功能挂上去;多供应商可插拔。

- ✅ **Schema(CMD)**:`Tenant.aiCredits` + `AiUsage`(逐次计量:tokens/credits/cost/feature/model)+ `AiCreditTxn`(充值/消耗流水)。迁移 `add_ai_metering`。
- ✅ **AI 网关 + 计量(AI Product)**:`apps/api/src/ai/`——AiGateway(调用前查额度→调模型→记 AiUsage→事务扣额度+流水;额度不足 402;余额不为负)。credits 公式 `ceil((in+out)/1k × rate × 档位倍率)`。
- ✅ **多供应商可插拔**:`AiProvider` 接口 + ClaudeProvider/OpenAiProvider/GeminiProvider 三实现 + 注册表(`AI_PROVIDER` 选默认,回退链);各 env-gated stub;**DeepSeek 继承 OpenAiProvider 即可加**。AiUsage.model 记 `provider:model` 对账。
- ✅ **4 文本功能**:内容生成 / SEO meta / 文章选题 / 产品页优化(EDITOR+,消耗额度;模型分工:cheap=haiku档、quality=sonnet档)+ balance/usage 查询 + **平台/销售给租户充值额度**(SUPER_ADMIN/SALES)。
- 验证:AI e2e **28/0**(计量/扣费/402/充值/跨租户隔离/provider 前缀);全量回归 268/0;live stub 冒烟:内容生成扣 5 credits、usage 记 `claude:claude-sonnet-4-6`。seed 给 demo 预充 2000 credits 开箱即测。
- ✅ **AI 功能前端(C)**:产品编辑(AI 生成描述/AI 优化)、文章编辑(AI 生成正文/AI 选题)、SeoPanel(AI 生成 SEO)+ Topbar 额度 pill + 用量查看 + 402 友好提示;平台租户行「充值 AI 额度」;ApiClient mock+real。typecheck/lint/build 全绿。**真 Gemini 浏览器冒烟全过**(生成填入、额度递减、充值 +500、402)。
- ✅ **真 Gemini 接通**:`GEMINI_API_KEY` 已配(env);模型 `gemini-2.5-flash`(cheap)/`gemini-2.5-pro`(quality);真实 token 计量 + 扣费验证通过(`gemini:gemini-2.5-pro` in110/out285/12cr 等)。
- ✅ **API 配置后端(AI Product,照 kevinai-studio 范式)**:`AppConfig` 单行表 + `AppConfigService`(供应商 key/默认家/模型/计价 **DB>env>默认**,5s 缓存)+ provider 重构为「key/model 由 gateway 传入」(env 回退保留)+ 平台端点 `GET/POST /platform/ai-config`(key 掩码、只写不回明文、空串清除)、`POST /platform/ai-config/test`(测连接,脱敏)。仅 SUPER_ADMIN。ai-config e2e 27/0;非 AI 回归 240/0。
- ✅ **API 配置页前端(C)**:`/platform/ai-config`(SUPER_ADMIN)——默认供应商 + 计价 + Claude/OpenAI/Gemini key 卡片(掩码/密码框/保存/测试连接/清除)+ 模型覆盖。真实冒烟全过(Gemini 测试连接 2135ms、保存持久化、清除回退 env、SALES 门控)。

---

## Phase 2+ — AI 全功能补齐(2026-06-16,CMD fan-out → AI Product;前端待接)

- ✅ **后端 4 新功能(AI Product),全挂 AiGateway 计量**:
  - **多语言翻译** `POST /admin/ai/translate`(EDITOR+,文本档计量)
  - **AI 整站生成** `POST /admin/ai/generate-site`(ADMIN+;模型出结构化 JSON → 复用 Theme/Shop/Blog service 建草稿主题+产品+文章;slug normalize 兜底;单次大计量)
  - **AI 生图** `POST /admin/ai/image`(EDITOR+;Gemini `gemini-2.5-flash-image` → StorageService 存对象存储 → MediaAsset;**按张计价 AI_CREDITS_PER_IMAGE=20**)
  - **询价 AI 客服** `POST /site/ai-chat`(公开;tenant 由 Host/slug;**防滥用:限流 10/min + message≤2000 + history 取近 6 轮 + 额度不足返友好 reply 不扣费**;prompt 注入已发布产品摘要)
  - AiModule 单向 import Shop/Blog/Theme/Media module(无循环依赖)。AiFeature 扩到 8 个。
  - 验证(stub 干净库):ai-features e2e **29/0**;**跨租户额度隔离 curl 实证**(t2 操作 demo 余额纹丝不动、t2 被扣);既有 ai 28/ai-config 27/基础 46/shop 38/blog 36 均绿。
- ✅ **4 新功能前端(C)**:翻译控件(产品描述/文章正文/SeoPanel)、AI 整站生成向导(`/admin/site`,ADMIN+)、AI 生图(`/admin/media`)、对外站点 `/site` 访客聊天挂件(右下气泡,公开)。ApiClient mock+real;typecheck/lint/build 绿。**真 Gemini 浏览器冒烟全过**(翻译填回、整站 24s 建 2 产品/1 文章、生图 1024×1024 入库、聊天结合产品作答、额度 1997→1933 逐降)。修复 `MediaAsset.url` 相对路径 → `mediaSrc()` 前缀 API_BASE(防跨端口破图)。
- 🏁 **AI 8 大功能从后端到界面全打通**:内容/SEO/选题/产品优化/翻译/整站生成/生图/客服;计量+额度+账本赢利层、多供应商(Claude/OpenAI/Gemini,DeepSeek 易扩展)、API 配置页、平台充值额度,真 Gemini 联通。
- ⏳ backlog:① AI e2e 套件互相不完全隔离(测试卫生);② 询价客服公开端点列入安全审查复查;③ `/site` 公开产品图也可切 `mediaSrc`;④ OpenAI/Claude key(多家时填);⑤ 真实 CF/R2 凭证联调。

---

## Phase 3 — 成熟 CMS SAAS 高频功能补齐(Kevin 批准 4 块,按序推进,2026-06-16)

> 顺序:① 地基(邮件+定时)② 多语言内容+切换 ③ 搭站完整度(页面/菜单/表单)④ 赢利运营报表。

### ① 地基:事务邮件 + 后台定时任务(A)✅
- `NotificationsModule`(@Global):`EmailService`(Resend HTTP / 无 key 走 stub 只记日志;fire-and-forget,失败不影响业务)+ 模板(询价通知/邀请/订单状态)。
- `@nestjs/schedule` cron(每分钟)`ScheduledPublishService`:到点把 SCHEDULED→PUBLISHED(Post+Product,`publishDue()` 可手动触发便于测)。app.module 加 `ScheduleModule.forRoot()`。
- 接线(仅副作用,不改业务):**询价→通知卖家 OWNER**、**邀请→邮件被邀人**、订单状态→通知买家。
- 验证:build 绿;ScheduleModule 加载;询价触发 `[EMAIL stub]【Demo Company】收到新询价 → owner@demo.com`;回归 shop 38/e2e 46。**无需前端**(自动触发既有流程)。
- ⏳ 真发邮件需配 `RESEND_API_KEY`/`EMAIL_FROM`(空则 stub);后续可加 SMTP。
### ② 多语言内容 + 站点语言切换 ✅(A+B+D+C)
- schema:Product/Post 加 `translations Json?`(按语言覆盖)+ Site 加 `defaultLocale/locales`(迁移 add_i18n)。
- 后端:A=站点语言配置(PATCH/GET /admin/site + runtime-config 带 locales,BCP-47 校验);B=产品译文(PATCH /admin/products/:id/translations,公开读 ?lang= 叠加 title/description,键白名单+限长);D=文章译文(title/excerpt/content,公开读 ?lang= 叠加)。
- 前端 C:后台站点语言管理卡片、产品/文章分语言编辑器(+「AI 翻译填充」调真 Gemini)、对外 /site 语言切换器(runtime-config.locales 驱动,?lang= 本地化列表/详情/SEO)。
- 验证:e2e 55 / shop 38 / blog 45 / site-shop 43 / site-blog 39 / account 35 / domain 25 全绿;真 Gemini 浏览器冒烟全过(启用 en→AI 译产品/文章→前台切换显示英文+SEO,额度递减)。和已有 hreflang/AI 翻译打通,放大 AI 消耗=赢利。
### ③ 搭站:页面管理 + 导航菜单 + 表单构建 ✅(A+B+D+C)
- schema:Page(title/slug/content/status/seoMetaId/translations)、Form(fields Json)、FormSubmission、Site.headerNav/footerNav(迁移 add_pages_forms_nav)。
- 后端:A=导航(PATCH/GET /admin/site headerNav/footerNav,url 校验,runtime-config 带出);D=page 模块(CRUD+状态机+slug 白名单+translations+公开读 /site/pages/:slug?lang=);B=form 模块(CRUD+字段校验+公开 GET 定义+POST submit 限流&按定义校验+ADMIN 看提交)。
- 前端 C:页面管理(/admin/pages,含分语言)、导航编辑器(/admin/site)、表单构建器(/admin/forms+看提交)、前台 nav 渲染 + /site/pages/[slug] + /site/forms/[slug] 渲染提交。
- 验证:e2e 64(+9导航)/ form 30 / 页面 curl(建→发布→读→404→409→译文叠加)全过;其余回归全绿;真实浏览器冒烟 4 条过(页面/导航/表单提交/404)。
### ④ 赢利运营:用量/收入报表 + 租户用量看板 + 低额度告警 ✅(AI Product + C)
- 后端:`GET /admin/ai/usage-summary`(租户聚合:balance/totalConsumed/byFeature/recent/lowCredits)、`GET /platform/ai-report`(SUPER_ADMIN/BILLING 跨租户:总消耗/发放/成本/byFeature/byProvider/topTenants,Prisma groupBy 无 N+1)、AiGateway 扣费跨阈值触发低额度邮件告警(fire-and-forget)。无 schema 改动。
- 前端 C:平台报表页 `/platform/ai-report`(卡片+条形+topTenants 表,BILLING 也可见)、租户用量看板(Topbar pill 低额度转红 + modal 余额/累计/byFeature/recent/警示)。
- 验证:ai-report e2e 24/0(排空用 image 端点);AI 套件无回归(ai 28/ai-features 29/ai-config 27);租户看板浏览器实测;平台报表端点 curl 验证(消耗4100/发放2100/成本$0.79/topTenants)。平台报表 UI 因安全分类器拦超管密码输入未截图(端点+绑定已验)。

> 🏁 **Phase 3 路线图 4 块全部完成**:① 地基(邮件+定时)② 多语言 ③ 搭站完整度 ④ 赢利运营报表。整套 AI CMS 建站 SAAS 主干 + 高频业务功能端到端可用。

---

## Phase 4 — 竞品调研驱动的差异化 + 体验/AI 产品化(2026-06)✅

### 可视化编辑器 + 模板/主题体系 ✅
- **区块式可视化编辑器**:Page.blocks(8 区块,注册表驱动表单/校验/渲染)+ 前台 BlockRenderer。
- **Phase4 四桶**:① AI 计量产品化(费率透明+用量计算器+充值申请闭环 topup 31/0)② AI Agent 执行层(plan→确认→execute 安全闭环 agent 44/0)③ 向导式整站生成(澄清→多方案→落地 wizard 30/0)④ B2B 采购门户+分组价目表(第三身份 customer JWT,b2b 52/0)。
- **/site 高级感升级**(Soft Structuralism:品牌色派生阴影/渐变/squircle/display 字体/滚动入场);删死文件 site-themes.css/tokens.css。
- **模板体系**:2→8 模板按行业分类(B2B/DTC/官网/落地页/博客)+ 画廊预览(亮暗自适应)+ **主题控制台**(字体/字号/间距/圆角/配色,租户可调,白名单严格枚举)+ **布局变体**(导航 left/center/split、首屏 centered/split/fullbleed/minimal、卡片 soft/bordered/sharp)+ 选模板即应用到站点。预览 PC/手机 Tab + 真实导航/语言/页脚联动 + 二级子菜单。

### 商用打磨(小白可用)✅
- 产品**图片上传**(Product.images,媒体库/URL,清洗白名单 shop 52/0);表单**去术语化**(Slug→网址后缀+自动生成、去 string、变体属性结构化键值行);SEO/主题文案去技术术语;侧栏**导航分组**(内容/外观/商务/AI/设置);站点&主题页**拆 Tab**;仪表盘**建站三步引导** + 列表页空状态。

### AI 三层生产硬化 ✅(对照《AI-功能建设意见.md》)
- **① 质量**:content/seo/topic/product_opt 注入租户真实业务(tenant-context)+ prompt 增强 + few-shot + 指令/数据分区(修「卫衣→白卡纸」跑偏)。
- **② 可靠/省钱**:按功能超时 + 重试 + 供应商 failover;credits 原子扣减;贵端点限流;cost 单一事实源;prompt 缓存。修 3 回归(超时杀整站/生图双扣/大JSON截断)。
- **③ 体验/保障**:安全(注入防护+客服逐段审核+生图NSFW过滤+PII脱敏,ai-safety 19/0)+ 评测集跑分器(test/ai-eval)+ **SSE 流式**(content+客服逐 token+可取消,完成/取消按真实 usage 计费)。
- 全程**真 Gemini**;附加式改造,现有同步端点/计费/e2e 不回归。P2 长期项(语义缓存/LLMOps/品牌语气库持久化/真实 moderation key)已留接口。

---

## Phase 4+ — 全项目审计 + Top 5 修复(2026-06-17,CMD)

> `/project-audit` 6 路并行审计(多租户隔离/扣费/状态机/数据一致性/前端/架构),逐条回代码核实。总评 B+:核心(隔离/原子扣费/计价/清洗)扎实,无可越权/泄漏漏洞。修掉 Top 5:

- ✅ **[Critical] 文章/页面状态机跃迁校验**:抽 `common/publish-state.ts`(`PUBLISH_TRANSITIONS`+`assertPublishTransition`,单一事实源),blog/page/shop 三处统一调用。封死「`ARCHIVED→PUBLISHED` 直跳」「`ARCHIVED→SCHEDULED`+过去时间 → cron 复活归档内容重新 SEO 收录」。实测 409/200 正确,blog e2e 45/0、shop e2e 43/0。
- ✅ **[High] 充值审批并发双发额度**:`topup.reviewTopup` 事务内改条件 `updateMany({where:{id,status:'PENDING'}})` CAS,仅 `count===1` 才发额度,READ COMMITTED 下并发另一方阻塞后落空→409 回滚。杜绝双击/双批重复充值。topup e2e「重复审批→409」PASS。
- ✅ **[High] 前端角色刷新退化为 OWNER**:角色持久化到 `sb.trole`(`session.setSession` 按 slug 取真实 membership role),`AuthProvider` rehydrate 读回真实角色,`RoleGate` 兜底 OWNER→VIEWER(最小权限)。修误导性门控。
- ✅ **[High] 产品编辑器 index-key 串值**:变体/属性/规格行加稳定 `_key`(`crypto.randomUUID()`),React key 与增删基于身份而非下标,删中间行不再串值(误存错价/错 SKU)。
- ✅ **[High] SeoMeta 孤儿 + 报表口径 + seed 口令**:① `SeoMeta`+`tenantId`+`onDelete:Cascade`(迁移 `add_seometa_tenant_cascade`,seo.service 落 tenantId),删租户不再留孤儿;② `ai-report` 收入统计改 `reason in ['grant','topup']`,自助充值不再漏算;③ seed 平台超管口令生产环境缺失即 fail-fast(对齐 JWT_SECRET 标准)。SEO attach 实测 201,ai-report e2e 21/0。
- 顺手:topup e2e `features 含 8 项`→`9`(陈旧断言,AI 功能已 9 个)。
- ⏳ 审计余项(未纳入 Top 5):定时 cron 漏发 Page(`scheduled-publish` 只发 Post+Product);域名创建 TOCTOU 泄漏 CF hostname;无全局 401 拦截;storefront 首页/列表页 SEO 不在首屏;e2e 无聚合运行器+无 CI;上帝文件拆分。

---

## Phase 4+ — 默认英文 + 前台外壳 i18n + 富文本(2026-06-17,CMD)

- ✅ **前台外壳多语言**:新建 `lib/site/i18n.ts`(中英字典 + 纯函数 `st()` + 客户端 `useT()` hook)。SiteShell/QuoteForm/ChatWidget/ProductGallery/PublicForm/ProductCard/PostCard + 首页/产品列表/博客列表(client)用 `useT`;产品/文章/页面详情(server)按 `?lang= > 站点默认语言` 解析后用 `st()`。切语言时框架文案(导航回退/表单/客服/页脚/分页/产品页标签)全部跟随。
- ✅ **默认语言英文对齐**:web `effectiveDefaultLocale` 与 SiteLangProvider 兜底 `zh`→`en`,对齐后端 `DEFAULT_LOCALE='en'`;schema `Site.defaultLocale @default("en")`(迁移 `site_default_locale_en`)——所有模板/新站点默认英文。
- ✅ **demo 重做成全英文展示站**:seed 改写——demo `defaultLocale:'en'`/`locales:['en']`、英文导航(Home/About Us/Products/Blog/Contact)、英文页面(about/contact/privacy 带可视化区块)、英文产品/文章/分类内容。浏览器实测 /site 全英文。
- ✅ **页面/文章富文本升级**:新建 `RichTextArea`(Markdown 工具条:H2/H3/粗体/斜体/行内码/有序无序列表/引用/链接,选区感知插入);接入 richText 区块 + 页面/文章 Markdown 模式。沿用 react-markdown 渲染管线,零新依赖、XSS 安全。
- ✅ **全局 401 拦截**(审计 Medium 项已清):`real.ts` 新增 `UnauthorizedError` + `handleAuthExpiry`——带 token 的租户/平台请求收到 401 时,自动 `clearSession()` 并跳 `/login?next=<原路径>`(仅浏览器、不在 /login 触发、不重复跳;login 走 auth:false 故密码错不误跳;买家门户 401 仍由门户自行处理)。修 reseed/过期后卡在报错墙的问题。实测:篡改 token 访问 /admin/products → 自动清会话跳登录。

---

## Phase 4+ — 审计余项清理(2026-06-17,CMD)

- ✅ **定时 cron 漏发 Page**:`scheduled-publish.publishDue` 补上 `page.updateMany`(此前只发 post/product),返回值加 `pages`,口径统一。
- ✅ **域名创建 TOCTOU**:`domain.service.create` 改为**先建 DB 行占唯一约束、再调 CF**——并发失败方在 P2002→409 时(调 CF 之前)被挡,杜绝 CF 侧孤儿 custom hostname。实测 create 201 / dup 409。
- ✅ **storefront 首页/列表页 SEO**:home/products/blog 列表拆成 server `page.tsx`(`generateMetadata` 注入本地化 `<title>/<meta description>`)+ client 子组件(HomeClient/ProductsClient/BlogClient)。实测三页首屏 HTML 均含正确 title/description(随站点语言)。新增 `lib/site/list-meta.ts`(server 取站点名+语言)。
- ✅ **CI + 聚合测试运行器**:`apps/api/test/run-all.ts` 顺序跑全部 `*.e2e.ts` + 单测并汇总;package.json 加 `test:e2e:all` / `test:unit`;新增 `.github/workflows/ci.yml`(起 PG + migrate/seed + 起 API[THROTTLE_DISABLED] + 跑 e2e/单测 + web typecheck/build)。
- ✅ **上帝文件拆分 — shop.service(845 行)按子域拆分**:
  - `shop.mappers.ts`:无状态纯映射/工具(toProductDto/toQuoteDto/toOrderDto/toCategoryDto/toSeoMetaDto、buildVariantCreate、translations 读写、applyLang、isUniqueViolation),三 service 共用。
  - `catalog.service.ts`(CatalogService):分类 + 产品 + 变体 + 发布状态机 + 译文 + 公开前台读。
  - `quote.service.ts`(QuoteService):前台询价 → 出报价 → 转订单 + 询价通知。
  - `order.service.ts`(OrderService):订单列表/详情/状态机 + 状态通知。
  - 6 控制器重指向对应 service(保留注入属性名 `shop`,方法调用零改);AiModule(agent/ai-features)只用 catalog 方法 → 改注入 `CatalogService`;ShopModule providers=[Catalog/Quote/Order]、exports=[CatalogService];删 `shop.service.ts`。
  - 行为保持(代码逐字搬迁)。验证:API typecheck 通过、**shop e2e 43/0、site-shop 52/0、b2b 52/0**;API 正常启动(AiModule 成功注入 CatalogService=DI 解析通过)。ai-features/agent 的 e2e 失败均为 **Gemini 429 配额**(translate 等非 shop 端点同样 429),与本次拆分无关。

---

## Phase 4+ — 区块库扩充 7 个模块(2026-06-18,CMD)

> 原 9 区块(hero/richText/imageText/features/productGrid/gallery/cta/contactForm/video)补齐到 16。新增:**Carousel 轮播、Blog List 文章列表、Testimonial 客户评价、FAQ、Pricing 价格表、Team 团队、Logo Wall 合作伙伴墙**。均用现有字段类型(text/textarea/url/image/number/list),无 schema 改动。

- 契约 `contracts/blocks.contract.ts`:BlockType union + 7 Props 接口 + BLOCK_REGISTRY 条目(单一源,web 直接 import)。
- api 本地副本 `blocks.registry.ts` 同步(注册表驱动的 sanitizer 自动覆盖新字段清洗,含 list/itemFields/image/url/select)。
- web:`lib/api/types.ts` 补 Props 导出;`defaults.ts` 补默认 props(Record<BlockType> 强制完整);`site/blocks/types.ts` 补 7 个 `asXxx` 强类型 narrow;`BlockRenderer.tsx` 加分派 + 5 个静态区块组件;新增 `BlockCarousel`(client,scroll-snap 轮播)、`BlockBlogList`(server,拉已发布文章,镜像 productGrid);`BlockPreview.tsx` 加 7 个编辑器预览。
- 验证:web+api typecheck 通过;API 实测——建含 7 新区块的页面→发布→公开读 **7 种 type 全部持久化未被 sanitizer 丢弃**;前台 `/site/pages` HTML 实测 12 处区块文案标记全部渲染(轮播/文章列表/评价/FAQ/价格[含推荐高亮]/团队/Logo 墙),0 报错。测试页已归档。

---

## Phase 4+ — 区块驱动首页 + 英文 demo 首页范例(2026-06-18,CMD)

- ✅ **首页可用区块自由搭建**:`/site` 路由检测到 slug='home' 的已发布页面即用 `BlockRenderer` 渲染其区块(运营可视化搭首页);无 'home' 页则回退原自动首页(HomeClient:hero+精选产品+最新文章)。404 走回退、真错误抛出。
- ✅ **英文 demo 首页范例**:seed 增 slug='home' 已发布页,用 11 个区块串成完整 B2B 外贸首页——hero(全幅)→ logoWall(合作伙伴)→ carousel(产能轮播)→ features(优势)→ productGrid(精选产品)→ testimonials(客户评价)→ pricing(服务档位)→ faq → team(团队)→ blogList(最新文章)→ cta。覆盖全部 7 个新模块 + 既有模块,全英文专业文案 + picsum 配图。
- 验证:typecheck 通过;reseed 后 API `/site/pages/home` 返回 11 区块;`/site` HTTP 200,10 处区块文案标记全部渲染;浏览器实测 hero+logoWall 正常,余区块 HTML 确认。
- ✅ **About / Contact 也补区块范例**:About 在 hero/imageText/features/gallery 基础上加 team/testimonials/logoWall/cta(8 区块);Contact 在 hero/richText/contactForm 上加 faq(4 区块);Privacy 保持法务 richText 不动。实测 about/contact 公开读区块全持久化、前台标记全渲染。每个页面都成了模块范例。

---

## Phase 4+ — 区块编辑器重做成 Elementor 风格(2026-06-18,CMD)

> 参照 Kevin 的 Elementor 截图,把原「左列表+中预览+右属性」三栏改成左右两栏的可视化编辑器。页面/文章/产品共用同一个 `BlockEditor`,改一处三处生效。

- **左栏 = 区块库 ⇄ 设置面板**(模式切换):
  - 区块库:顶部搜索框 + 按分类的图标块(版式/内容/媒体/动态列表/口碑展示 5 类,16 个区块),点一下即插入画布并自动切到该块设置。
  - 设置:`← 区块库` 返回 + 该区块 `BlockPropsForm` + 底部「删除此区块」。
- **右栏 = 实时画布**:复用 `BlockPreview`,每个区块加**悬浮工具条**(选中/hover 显示:↑上移 / ↓下移 / ⧉复制 / ✕删除,首末块对应箭头禁用),点块即选中,所见即所得。
- 新增 `block-catalog.tsx`(分类映射 + 16 个行内 SVG 图标,无图标库依赖);`BlockEditor.tsx` 重写为 2 栏 + insert/settings 模式;`BlockPreview.tsx` 加工具条 + onMove/onDuplicate/onRemove。
- 验证:web typecheck 通过;浏览器实测——打开 Home 页编辑器,左栏分类块库(版式/内容/媒体/动态/口碑)+ 搜索、右栏 11 区块画布各带工具条、选中 Hero 左栏出设置、`← 区块库` 切回库,完全对齐参考图。
- ✅ **画布拖拽排序**:每块工具条加拖动手柄 `⠿`(HTML5 DnD,`onReorder` 把 fromId 移到 toId 之前),拖动半透明 + 目标位蓝色插入线;保留 ↑↓ 作兜底。
- ✅ **电脑/手机预览切换**:画布右上角 segmented 控件,手机模式将画布收为 390px 居中框。⚠️ 宽度模拟——`sm:/lg:` 视口断点不随框宽翻转(网格仍按桌面列数);像素级真机需 iframe(待后续)。
- ✅ **编辑器窗口放大并贴住左侧菜单**:`Modal` 加 `size="full"`(贴 w-60 侧栏右缘 `lg:left-[15.5rem]`,填满右侧、`inset-y-3` 近全高,头/尾固定+正文滚动 flex 布局)。页面/文章编辑器在可视化区块模式、产品编辑器一律用 full,编辑区大幅放大。
- ✅ **保存吸底 + 设备切换吸顶**:取消/保存走 Modal footer(`shrink-0`)→ 放大后常驻面板底部、不用滚动即可保存;电脑/手机切换 `sticky top-0` 吸顶常驻画布右上。
- 🐞 修两处放大模式布局 bug:① `cn` 是纯拼接(非 tailwind-merge),base 的 `relative` 与 full 的 `fixed` 冲突致面板未定高/溢出 → position 类移出 base 分支隔离;② 区块编辑器栅格 `[300px_1fr]` 的 1fr 隐式 `min-width:auto` 致画布横向溢出(设备切换跑出屏幕)→ 改 `minmax(0,1fr)`。实测面板 `left:248/right:2548/bottom:1397`、设备切换与保存均在屏内。

---

## Phase 5 — 区块变体系统 + AI 设计助手(2026-06-18 起,CMD)

> 依据 `README-CLI.md` 当前任务 + `CLI-EXEC-BRIEF-区块变体.md` / `BLOCK-VARIANT-SYSTEM-方案.md`。目标:租户只填字图、看缩略图选「变体」搭出风格各异页面;打通 AI 生成区块。Kevin 批准 Phase 0→1→2。

### Phase 0 — 契约 + 后端白名单校验 ✅(CMD,Kevin 批准动冻结契约)
- `contracts/blocks.contract.ts`:`BlockNode.variant?:string` + `BlockVariantDef` + `BlockDef.variants[]`(16 区块各填变体枚举,首个为默认,见方案 §2)+ `resolveVariant/defaultVariant` helper。无 schema 改动、`blocks` 仍 Json、**向后兼容无迁移**。
- api 本地副本 `blocks.registry.ts` 同步;`blocks.sanitizer.ts` 加 variant 校验:**合法保留 / 非法丢弃 / 缺省不写**(绝不强写默认,以免改变旧 hero 的主题级布局)。
- web `lib/api/types.ts` 导出 BlockVariantDef + resolveVariant/defaultVariant。
- 验证:api+web typecheck 绿;实测建页 features `grid-2`→留、`bogus`→丢、无 variant→不写、hero `fullbleed`→留。旧页面零回归。
### Phase 1 — 变体渲染 + 零参数选择 UX(进行中)
- ✅ **批次 1:features / cta / faq / testimonials / gallery**:抽到共享 `components/site/blocks/sections.tsx`(站点 BlockRenderer 与编辑器 BlockPreview **共用一份**,变体逻辑只写一处、真 WYSIWYG),各实现多变体:
  - features:grid-3 / grid-2 / list-rows / alternating / stat-row
  - cta:band / split-image / boxed / inline
  - faq:accordion / two-column / bordered-list
  - testimonials:cards-3 / single-quote / marquee / logo-quote
  - gallery:grid / masonry / bento / carousel-strip
  - BlockSwitch 把 `block.variant` 传入(缺省内部兜底);BlockEditor 设置面板加「版式变体」标签切换(`VARIANT_ENABLED` 白名单门控,只对已接入变体渲染的区块显示,UX 不误导)。
  - 验证:web typecheck 绿;浏览器实测 features 切 grid-2↔list-rows 画布即变(list-rows 出编号行)、非法/缺省变体回退默认卡片、编辑器预览=站点真实组件。
- ✅ **批次 2:imageText / pricing / team / logoWall(移入 sections,各实现变体)+ hero 块级变体**:
  - imageText:image-right / image-left / overlap / stacked(缺省跟随 imageSide,旧数据零回归)
  - pricing:columns-3 / comparison(对比表)/ single-highlight(单一主推)
  - team:cards / circles(圆头像)/ list
  - logoWall:row-grayscale / marquee / grid
  - hero:块级 `variant ?? 主题 heroLayout`(缺省回退主题、旧页面零回归)+ 新增 `card`(玻璃卡片)变体。
  - `VARIANT_ENABLED` 扩到含这些 + hero。BlockRenderer 移除内联组件、cardClass 统一来自 sections。
  - 验证:web typecheck 绿;浏览器实测 About 页 team 切「圆头像横排」开关高亮+生效。
- ✅ **批次 3:productGrid / blogList 变体 + 新区块 stats / banner / steps / bento**:
  - productGrid:grid / carousel / featured;blogList:cards / list / magazine。
  - 4 个新区块全链路:契约 BLOCK_REGISTRY → API 镜像(白名单)→ web 类型/coercion → 共享 sections 组件 → BlockRenderer/BlockPreview → 区块库分类+图标 → 默认内容。
  - hero **编辑器预览**遗留项已清:HeroBlock 抽进共享 sections(加 `bleed` 开关:站点满幅、编辑器不溢出),站点与编辑器预览同一组件、5 变体一致。
  - 验证:api+web typecheck/build/lint 绿;浏览器实测新区块入库 + hero 玻璃卡片变体预览正确。
- ✅ **Phase 2 — AI 设计助手 + 打通 generate-site**(AI 契约面改动经 Commander 批准):
  - 打通 generate-site/siteApply:输出 schema 加 `pages[{title,slug,blocks[{type,variant,props}]}]`,blocks 走 sanitizeBlocks 白名单 + 逐页建草稿 Page(slug 冲突换后缀)+ 轻 RAG(注入本租户分类/产品)。结果加 `pagesCreated`。
  - 7 个 agent 工具(白名单):改价/改状态/建页 + **generate_page / compose_section / restyle_page / fill_images**(生成型在 execute 调 LLM 经 gateway 计量;restyle 只重排+换变体不改文案;fill_images 每次封顶 4 张图)。
  - 共享 `restyle.util.ts`(applyRestyle 不变量:绝不丢块/改 props、变体白名单);生图核心抽 `generateImageAsset` 复用。
  - 验证:typecheck/build 绿;sanitizeBlocks/applyRestyle/findEmptyImageSlots 确定性实测通过;浏览器实测 7 工具上架。**LLM/生图实跑未做(避免烧额度)**。
- ✅ **Phase 3 — 打磨 + 首页打通**:
  - 首页打通(已有):`/site` 根渲染已发布 `home` 页区块,缺则回退 HomeClient。
  - 编辑器内「✦ 换风格」:草稿端点 `POST /admin/ai/design/restyle`(返草稿不落库,采用/丢弃);BlockEditor 风格预设按钮 + 草稿预览。
  - 字段级「✦ AI」:`POST /admin/ai/design/field`,文本字段(含 list 子项)一键写/润色,草稿态采用/重试/丢弃。
  - 变体可视化缩略图 `VariantThumb`(纯 SVG schematic,~18 形状),变体选择器升级为图标卡。
  - ⏳ 剩余可选:AA 对比度复检 / 入场动效统一(新区块已统一用 Reveal)。
- 🔒 安全护栏贯穿:variant/type 白名单(非法落默认/丢弃),LLM 产物全程过 sanitizeBlocks,AI 文本进 prompt 前 sanitizeUserText 反注入,AI 产物先草稿态。
- 🧾 只读用量审计:`cd apps/api && npm run ai:audit`(AiUsage 汇总,支持 --days/--feature/--tenant)。注意 reseed 会清空 AiUsage 流水。

---

## 配额与监控提示 (Max 5x)
- 批次一并行 2 session,批次二并行 2–3 session,勿一次全开
- 用 `claude agents` dashboard 盯各 session;检测到任一 agent 改 schema 或越界写他人目录 → 暂停人工确认
- CMD 在每个 sub-agent 30%/70% 进度抽查目录边界
