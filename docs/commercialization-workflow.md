# 商业化 workflow 与节点验收

## 固定验收 seam

- 后端业务行为只通过公开 HTTP API 验收，运行时使用真实 PostgreSQL。
- 数据库直连仅用于 migration、seed、外部供应商状态模拟和测试清理，不用于业务断言。
- 自定义域名必须通过真实浏览器 Host/Next 请求链路验收。
- 外部供应商只在边界使用 stub；`AI_FORCE_STUB=1` 仅在非生产环境生效。
- 每个切片依次经过：红测 → 最小实现 → 绿测 → 节点全量回归。
- 节点放行门禁：E2E、unit、typecheck、lint、production build、migration deploy。

## 节点 1：多租户与会话安全

验收日期：2026-08-20  
状态：通过

### 已验收行为

1. 租户 OWNER 不能修改全局 User 密码，避免接管该用户在其他租户的身份。
2. 成员被移除或降级后，旧 JWT 立即失去对应租户权限。
3. 平台员工被删除或角色变更后，旧 JWT 立即失效或降权。
4. 平台用户、租户用户和买家使用 `authVersion` 吊销会话；改密与后台安全重置会原子递增版本。
5. 新站的匿名 AI 默认关闭，已有站点通过 migration 保留原行为。
6. 租户可配置匿名 AI 开关与 UTC 自然日请求上限；PostgreSQL 原子计数保证多实例并发不超限。
7. AI 整站生成遇到重复 slug 时自动追加唯一后缀，不再静默丢失产品或文章。

### 数据库变更

- `20260820112700_add_auth_versions`
- `20260820113500_add_public_ai_switch`
- `20260820114500_add_public_ai_daily_limit`

三个 migration 已在本地 PostgreSQL 通过 `prisma migrate deploy`。

### 门禁结果

- 节点安全 E2E：24/24 assertions。
- API 全量 E2E：24/24 suites。
- API unit：28 + 15 + 18 + 30 assertions，全部通过。
- API production build：通过。
- Web typecheck：通过。
- Web Vitest：3 files / 19 tests，全部通过。
- Web lint：0 errors，54 个既有 warnings。
- Web production build：通过，42 个页面完成生成。

## 节点 2：自定义域名、CORS 与 SEO 站点身份

验收日期：2026-08-20  
状态：通过

### 已验收行为

1. Next 和浏览器保留完整访客 Host，不再把 `shop.acme.com` 误判为租户 slug `shop`，也不会把 `www.acme.com` 回退到 demo。
2. API 支持 `X-Site-Host` 转发原始 Host；直接访问 API 时仍支持真实 Host 解析。
3. 只有 `Domain.status=ACTIVE` 的自定义域名可路由；PENDING/ERROR 域名拒绝访问，并在状态变化后的下一请求立即生效。
4. 删除了会造成验证后 60 秒仍打不开站点的进程内负缓存；域名唯一索引承担查询成本控制。
5. `Site.primaryDomain` 只能选择本租户已验证 ACTIVE 域名，协议会规范化为纯 hostname，任意域名不能污染 canonical。
6. 域名创建、刷新和删除会重新同步站点主域名；当前主域失效时自动选择下一个 ACTIVE 域名或清空。
7. API CORS 动态允许平台域名、显式白名单和 ACTIVE 自定义域名；域名失效或租户停用后立即撤销浏览器授权。
8. 首页、产品/文章列表、产品/文章详情、通用页面、表单页和无 JS 自定义页面均输出默认 canonical；内容级显式 canonical 可覆盖默认值。
9. robots/sitemap 只使用已验证主域或当前已验证 Host，不回显任意伪造 Host。

### 节点专属验收

- 自定义域名 HTTP/Host/Next/CORS/SEO：24/24 assertions。
- Web 域名路由单测：3/3 tests。

### 全量门禁结果

- API 全量 E2E：25/25 suites，0 failed。
- API unit：28 + 15 + 18 + 30 assertions，全部通过。
- API production build：通过。
- Web typecheck：通过。
- Web Vitest：4 files / 22 tests，全部通过。
- Web lint：0 errors，54 个既有 warnings。
- Web production build：通过，42 个页面完成生成。

注：本机 Node 24 的 `tsx` 会触发 `uv_os_get_passwd ENOMEM`；本次按相同测试源使用 Node 原生 TypeScript stripping，SEO 单测先编译到一次性目录再执行。CI 与生产镜像统一使用仍受支持的 Node 22 LTS。

## 节点 3：Account / Workspace / Reseller 商业归属边界

验收日期：2026-08-20  
状态：通过

### 已验收行为

1. 明确 Account（全局自然人身份）、Workspace（当前物理表 `Tenant`）、Workspace Membership、Site、Reseller、Reseller Membership、Platform Staff 六类边界，并记录在 `CONTEXT.md` 与 ADR-0001。
2. 保留现有 `User` / `Tenant` 物理表名以避免无收益的大迁移，代码和产品语言统一使用 Account / Workspace；新增可选 `Tenant.resellerId` 表达商业归属。
3. 平台可创建、查看、停用、恢复和删除 Reseller；仍拥有 Workspace 时数据库约束与业务规则共同禁止删除。
4. Reseller OWNER / ADMIN 可在独立渠道工作台开通 Workspace；VIEWER 只读。
5. Reseller 的所有请求都必须携带显式 `X-Reseller-Slug`，服务端每次从数据库校验 Membership 与状态，不信任客户端或旧 JWT 中的角色声明。
6. Reseller A 只能列出和读取自己的 Workspace；按 ID 读取 B 的 Workspace 返回 404，伪造 B 的 scope 返回 403。
7. 平台仍可查看全局 Workspace，并在列表/详情中看到 Reseller 商业归属。
8. Reseller 被停用后，已签发 token 在下一次渠道请求立即失去权限。
9. 登录会话已区分 platform / reseller / tenant；三个 Guard 互相跳转到正确门户，双重身份 Account 可通过 `/login?next=/reseller` 选择渠道上下文。
10. 新增平台经销商管理页与独立渠道工作台，真实 API client、mock client 和共享 contract 保持同一接口。

### 数据库变更

- `20260820123000_add_reseller_ownership`

该 migration 已在本地 PostgreSQL 通过 `prisma migrate deploy`，当前 25 个 migration 无待执行项。

### 节点专属验收

- Account / Workspace / Reseller HTTP 隔离与状态机：16/16 assertions。

### 全量门禁结果

- API 全量 E2E：25/25 suites，0 failed。
- API unit：28 + 15 + 18 + 30 assertions，全部通过。
- API production build：通过。
- Web typecheck：通过。
- Web Vitest：4 files / 22 tests，全部通过。
- Web lint：0 errors，54 个既有 warnings；节点 3 新增文件 0 warnings。
- Web production build：通过，44 个页面完成生成（新增 `/platform/resellers`、`/reseller`）。
- Prisma migration deploy：通过，No pending migrations。

## 节点 4：Subscription / Entitlement 订阅与权益

验收日期：2026-08-20  
状态：通过

### 已验收行为

1. 每个 Workspace 拥有独立持久化 Subscription；新 Workspace 在同一事务内创建 14 天 TRIALING，已有 Workspace 通过 migration 无损回填。
2. free / pro / enterprise 套餐持有版本化权益快照，包含成员、域名、产品、页面、表单与匿名 AI；运行时不再把 `Tenant.plan` 当授权依据。
3. ACTIVE 可写；PAST_DUE 自动获得 7 天宽限；SUSPENDED、CANCELED、EXPIRED 阻止受权益约束的新增和付费写能力。
4. 非法状态倒退（如 ACTIVE → TRIALING）返回 409；恢复与取消遵循显式状态转换表。
5. 席位、自定义域名、产品、页面、表单的“计数 + 创建”在 PostgreSQL SERIALIZABLE 事务中执行并重试序列化冲突，避免并发超卖。
6. 匿名 AI 同时检查站点开关、每日额度与实时 Subscription 权益；降级后即使旧配置仍为开启也会立即拒绝。
7. 平台订阅变更要求幂等键：同键同请求不重复增加版本，同键不同请求返回 409。
8. 降级绝不删除已有成员、域名或内容；系统返回 over-limit 项并只阻止继续新增。
9. 租户 OWNER 可在 `/admin/billing` 查看套餐、状态、实时用量和超额项；平台员工可在 `/platform/subscriptions` 按角色查看或管理订阅。
10. 旧平台 Workspace 编辑入口修改 plan 时会同步 Subscription 快照，避免双写字段漂移。

### 数据库变更

- `20260820125500_add_subscriptions_entitlements`

该 migration 新增 Subscription、SubscriptionEvent 与状态枚举，并已在真实 PostgreSQL 完成回填；当前 26 个 migration 无待执行项。

### 节点专属验收

- Subscription / Entitlement HTTP 状态机、幂等、升级/降级与硬门控：28/28 assertions。

### 全量门禁结果

- API 全量 E2E：26/26 suites，0 failed。
- API unit：28 + 15 + 18 + 30 assertions，全部通过。
- API production build：通过。
- Web typecheck：通过。
- Web Vitest：4 files / 22 tests，全部通过。
- Web lint：0 errors，54 个既有 warnings；节点 4 新增文件 0 warnings。
- Web production build：通过，46 个页面完成生成（新增 `/admin/billing`、`/platform/subscriptions`）。
- Prisma migration deploy：通过，No pending migrations。

### 供应商边界

当前销售模式可由平台/渠道按合同与线下收款开通套餐；SubscriptionEvent 已提供支付 webhook 所需的幂等落点。接入 Stripe 等在线收款属于供应商适配，不改变本节点的订阅状态机和权益引擎。

## 节点 5：生产 migration、备份、部署、监控与告警

验收日期：2026-08-20  
状态：通过（仓库与本地恢复演练）；生产供应商配置需按 runbook 上线激活

### 已验收行为

1. `/health` 输出进程状态、uptime、不可变 release 标识与 UTC 时间；`/health/ready` 同时校验 PostgreSQL 和指定 migration。
2. 当 `REQUIRED_MIGRATION` 不存在时 readiness 返回 503，编排器不会把未完成 migration 的实例加入流量。
3. 所有响应保留/生成 request ID；Prometheus HTTP 指标只按 method/status class 聚合，不包含 URL、Workspace 或用户输入。
4. 生产 `/metrics` 由至少 32 位 Bearer token 保护：无 token 401，正确 token 200。
5. `NODE_ENV=production` 对 HTTPS 域名/CORS、平台密码、S3、Cloudflare、代理拓扑、监控 token、release SHA 和真实 AI provider key 做 fail-fast；禁止静默使用本地存储或 AI stub。
6. API、migration、Web 分离为生产镜像；应用使用非 root 用户、只读文件系统、tmpfs 和 no-new-privileges，Web 使用 Next standalone 产物。
7. 生产 Compose 固定执行 migration 成功后启动 API，API healthy 后启动 Web；migration 失败会阻断发布。
8. CI 增加 migration status、readiness 启动门禁、Web lint 与三个生产镜像构建。
9. 备份脚本采用 PostgreSQL custom archive、partial 文件、archive 校验、SHA-256、最小权限和定向 retention；恢复脚本只操作随机临时库并在退出时清理。
10. 已执行真实 `pg_dump → 临时数据库 pg_restore → migration/关键表/数据计数` 演练，读回 317 Accounts、60 Workspaces、60 Subscriptions 后成功清理。
11. Prometheus 配置与 3 条告警规则已由 `promtool` 验证；部署、回滚、expand/contract、RPO/RTO 和恢复演练写入运维 runbook。

### 节点专属验收

- 健康、发布标识、request ID 与指标 HTTP：7/7 assertions。
- production env fail-fast：13/13 assertions。
- 负向运行态：缺 migration readiness 503、metrics 401/200，全部通过。
- PostgreSQL 真实备份恢复：通过；关键表与必需 migration 不变量通过。
- Prometheus：配置有效，1 个 rule file、3 条规则通过 promtool。
- Production images：API、migration、Web 均构建成功；migration 无 pending，API ready，release identity 正确，Web `/login` 200。

### 全量门禁结果

- API 全量 E2E：27/27 suites，0 failed。
- API production build：通过。
- API 既有 unit：28 + 15 + 18 + 30 assertions；新增 env unit 13 assertions，全部通过。
- Web typecheck：通过。
- Web Vitest：4 files / 22 tests，全部通过。
- Web lint：0 errors，54 个既有 warnings。
- Web production/standalone build：通过，46 个页面完成生成。
- Prisma migration deploy：26 migrations，No pending migrations。
- Compose、Bash、PowerShell 和 Prometheus 配置语法：全部通过。

运维入口：`docs/operations/deploy-runbook.md`。生产环境仍需人工完成托管 PostgreSQL PITR、异地备份调度、真实告警接收人与密钥管理配置；这些外部激活动作不能由仓库代码替代。

## 节点 6：MFA、审计日志与持久化异步任务

验收日期：2026-08-20  
状态：通过

### 已验收行为

1. Platform Staff 与普通 Account 均可验证当前密码后配置标准 TOTP；密钥使用独立 `MFA_ENCRYPTION_KEY` 经 AES-256-GCM 加密，生产环境缺少强密钥会 fail-fast。
2. 启用 MFA 后，密码登录只签发 5 分钟 challenge；challenge 不能访问普通鉴权接口，正确 TOTP 或一次性恢复码才可换取完整会话。
3. 恢复码只保存 bcrypt 哈希并在成功登录时原子消费；启用、撤销 MFA 都递增 `authVersion`，旧 JWT 下一请求立即失效。
4. Admin、Reseller 与 Platform 均有安全设置页；恢复码只在启用成功时展示一次，撤销要求同时验证当前密码和第二因子。
5. 全局审计拦截器记录已认证写请求的成功与失败结果，包括主体、Workspace/Reseller 作用域、方法、路径、状态码、IP、request ID 与时间；不保存请求正文、token、密码或 MFA 材料。
6. AuditEvent 只提供读取接口，不提供租户可调用的修改/删除接口；Admin 只能查看本 Workspace，Reseller 只能查看本渠道，Platform 可查看全局事件。
7. BackgroundJob 持久化类型、作用域、幂等键、尝试次数、下次执行时间、lease、错误与完成时间；平台任务页可查看失败原因并人工重试，列表不暴露 payload。
8. Worker 通过 PostgreSQL `FOR UPDATE SKIP LOCKED` 多实例安全领取任务；5 分钟 stale lease 可回收，失败按 2/4/8…秒指数退避且上限 60 秒，达到最大次数后进入可见 FAILED 状态。
9. 邮件发送已由同步请求迁入 `notification.email`；定时发布 cron 只按分钟幂等地产生 `publish.scheduled`，由 Worker 批量发布到期 Page、Product 与 Post。
10. 生产环境禁止邮件 stub，必须配置 `RESEND_API_KEY` 与 `EMAIL_FROM`；订阅平台列表同时改为常数次聚合查询，消除 Workspace 数量增长时的 N×5 用量查询放大。

### 数据库变更

- `20260820134500_add_account_mfa`
- `20260820135000_add_audit_events`
- `20260820135500_add_background_jobs`
- `20260820140500_add_job_reseller_index`

四个 migration 已在真实 PostgreSQL 通过 `prisma migrate deploy`；readiness、备份恢复脚本与生产示例的必需 migration 已同步到最新版本，当前共 30 个 migration。

### 节点专属验收

- MFA 启用、挑战、恢复码、撤销与会话吊销：15/15 assertions。
- 审计成功/失败记录及 Workspace、Reseller、Platform 隔离：9/9 assertions。
- 异步任务幂等、领取、退避、终态与人工重试：7/7 assertions。
- Subscription / Entitlement 扩容回归：28/28 assertions 连续三次通过。

### 全量门禁结果

- API 全量 E2E：34/34 suites，0 failed。
- API unit：28 + 15 + 18 + 15 + 30 assertions，全部通过。
- API production build：通过。
- Web typecheck：通过。
- Web Vitest：4 files / 22 tests，全部通过。
- Web lint：0 errors，54 个既有 warnings；节点 6 新增文件 0 errors。
- Web production/standalone build：通过，53 个页面完成生成。
- Prisma migration deploy/status：30 migrations，No pending migrations。

### 生产激活项

上线前需在密钥管理系统生成独立 `MFA_ENCRYPTION_KEY`，配置真实 Resend 凭据，并按 Node 5 runbook 完成生产 migration、PITR、备份恢复与告警接收人激活；仓库不会为缺失供应商配置静默降级。

## 节点 7.1：内容修订版本与发布快照

验收日期：2026-08-20  
状态：通过

### 已验收行为

1. Page、Product、Post 每次创建、编辑和译文变更都在同一 PostgreSQL 事务内写入不可变 ContentRevision，并通过实体上的原子计数生成单调递增版本。
2. Admin 可在三个现有编辑器中查看版本时间线、比较相邻版本的顶层字段差异，并恢复任意旧版；恢复生成新的 RESTORE 版本，不改写旧历史。
3. 修订查询先校验实体属于当前 Workspace；其他 Workspace 即使知道 entity ID 也只能得到 404。
4. 发布时冻结完整 Published Snapshot 与独立 `publishedSlug`；发布后继续编辑标题、正文、slug、区块、翻译或产品变体，不会改变公开站点。
5. 重新发布才会原子替换访客版本；Admin DTO 返回工作版本、已发布版本与 `hasUnpublishedChanges`，后台明确提示恢复后需重新发布。
6. 自定义模板在发布 Page 时解析并冻结 HTML/CSS；模板后续修改、下架或删除不会突然改变线上页面，重新发布后才按当时有效模板或内联回退内容生成新快照。
7. 产品/文章的公开列表、详情与多语言覆盖均消费发布快照；旧 slug 在工作副本编辑后继续有效，新 slug 到重新发布前返回 404。
8. sitemap 与 robots 使用 `publishedSlug`，不会提前泄露尚未发布的新 URL。
9. 定时发布 Worker 对到期 Page、Product、Post 生成与手动发布一致的快照，并保留多实例安全领取与失败重试能力。
10. migration 为所有既有 PUBLISHED 内容回填初始公开快照，部署后不会因为切换读取语义导致线上内容消失。

### 数据库变更

- `20260820144500_add_content_revisions`

该 migration 新增 ContentRevision、工作/发布版本号、publishedSlug 与 Published Snapshot，并已在真实 PostgreSQL 完成既有发布内容回填；当前 31 个 migration 无待执行项。

### 节点专属验收

- 三实体创建/编辑/发布固定、旧 slug、新 slug、历史、差异、恢复和跨 Workspace 隔离：17/17 assertions。
- 自定义模板重新发布语义：31/31 assertions。
- 文章公开发布/多语言回归：40/40 assertions。
- 产品公开发布/多语言回归：53/53 assertions。

### 全量门禁结果

- API 全量 E2E：35/35 suites，0 failed。
- API unit：28 + 15 + 18 + 15 + 30 assertions，全部通过。
- API production build：通过。
- Web typecheck：通过。
- Web Vitest：4 files / 22 tests，全部通过。
- Web lint：0 errors，54 个既有 warnings。
- Web production/standalone build：通过，53 个页面完成生成。
- Prisma migration deploy/status：31 migrations，No pending migrations。

## 节点 7.2：CRM 与可验证转化分析

验收日期：2026-08-20  
状态：通过

### 已验收行为

1. 表单询盘、询价单与手工录入三种来源归一到同一个 Lead 模型；线索与来源单据一对一（`quoteId` / `formSubmissionId` 唯一），重复捕获天然幂等，同一份提交不会产生第二条线索。
2. 公开表单提交按字段 key 启发式提取买家姓名、邮箱、公司与电话；捕获失败只告警不阻断访客提交，线索是派生数据不得反向影响主流程。
3. 后台出报价把对应线索推进到 QUOTED，转订单推进到 WON 并记录 `closedAt`；两者都写入只追加的操作流水，带操作人。
4. 阶段变更、负责人变更与人工备注共用一张只追加流水表，不可改删；系统自动捕获的流水没有操作人，人工操作的有。
5. 负责人必须是本租户成员：传入他站成员的 userId 返回 400，挡住跨租户 userId 注入。
6. 线索全部端点要求 ADMIN 及以上，口径与「查看表单提交」一致，因为线索携带买家 PII；EDITOR 访问返回 403。
7. 转化漏斗区分 `current`（当前停留）与 `reached`（曾到达）：reached 取流水到达过或当前阶段在阶梯上不早于该阶段，LOST 不在阶梯上，走到一半丢单不会被倒推成到达过更后阶段。
8. 漏斗另出来源分组与负责人分组的赢单率，未分配归入 `unassigned` 并显示友好标签。
9. 所有读写强制带 tenantId：第二租户既看不到本租户线索列表，也取不到详情（404），改写同样 404。

### 数据库变更

- `20260820150000_add_crm_leads`

新增 Lead、LeadActivity 与三个枚举。原时间戳（07:22）排在同日既有迁移之前，会让 fresh deploy 在建表前执行 `ALTER TABLE "Subscription"`，已改名排到末尾并通过 shadow 库重放。

### 节点专属验收

- 线索捕获、阶段联动、流水、跨租户、RBAC 与漏斗数字：80/80 assertions。

## 节点 7.3：租户安全缓存、发布失效与图片管线

验收日期：2026-08-20  
状态：通过

### 已验收行为

1. 公开读缓存键为 `sb:c1:{tenantId}:g{gen}:{指纹}`，租户段由唯一建键入口强制，代码路径上不存在不带租户的键；两个租户读同一 URL 各自命中自己的内容。
2. 失效用每租户代际号自增，不扫键不删键；多实例共享同一个 Redis 代际号，因此 A 实例的发布对 B 实例立即生效。未配 `REDIS_URL` 时退化为进程内缓存，启动日志明确打印当前形态。
3. 只缓存无身份的公开 GET：带 Authorization 或 Cookie、或未解析到租户的请求一律跳过，带身份的响应不会进入公共缓存。
4. 指纹包含 path 与排序后的 query，参数顺序不同命中同一条，分页/语言不同各自独立。
5. 任何成功的租户写请求在请求出口失效该租户缓存；跨租户的共享模板发布与没有请求出口的定时发布任务在各自 service 内显式失效受影响租户。
6. 图片上传时服务端解码回填真实宽高，不再采信前端自报值；转码入后台任务队列，上传响应不等待。
7. 派生图生成 320/800/1600 三档 WebP，不放大、按 EXIF 摆正；多帧 GIF 与超 5000 万像素图跳过；同一 (资源, 规格) upsert，重跑幂等。
8. 转码失败走队列既有指数退避，重试耗尽标记 FAILED 并在后台可见，前台自动回退原图，可用性不受影响。
9. 公开产品与文章回带与图片同下标的 srcset；外链图或转码未就绪的位置留空，前台回退原图而不是猜测地址。
10. `/uploads/**` 响应带 `max-age=31536000, immutable`（文件名是 UUID，内容永不原地改写）；公开读响应带 `s-maxage`、`stale-while-revalidate` 与 `Vary: Host` 供边缘缓存。

### 数据库变更

- `20260820151000_add_media_derivatives`

新增 MediaDerivative、DerivativeKind/DerivativeStatus 枚举，以及 MediaAsset 的 `storageKey` 与 `derivativeStatus`。

### 节点专属验收

- 缓存命中、租户不串、参数进键、带身份不入缓存、发布即时失效、三档尺寸与不放大、派生图长缓存头、非图片跳过、跨租户隔离、公开 srcset：60/60 assertions，Redis 与进程内回退两条路径各跑一遍。

## 节点 7 全量验收与商业发布候选版

验收日期：2026-08-20  
状态：通过（仓库侧），生产侧人工项见 `docs/operations/release-checklist.md`

### 验收方式

不靠通读代码下结论，四项各自留下可复现的机器证据：

1. **权限矩阵**：`apps/api/scripts/authz-matrix.ts` 从装饰器元数据导出 192 条路由的守卫、角色与模块门控（与运行时守卫读同一份数据，不是手写清单），归档为 `docs/operations/authz-matrix.md`；`test/authz-matrix.e2e.ts` 再把全部 80 条 GET 路由拿去用四种租户角色、平台、渠道、买家与匿名各打一次，断言真实响应与矩阵一致。判定口径是「401/403 = 拒、其他 = 放行」，因此可以用假 id 填路径参数而不造数据。模块门控只有在该站确实没启用该模块时才允许被拒，避免「模块没开」成为掩盖越权的万能借口。
2. **核心用户旅程**：`test/journey.e2e.ts` 串起开通租户到跟进第一条询盘的完整链路，验证的是跨模块串联而非单模块行为。
3. **性能基线**：`apps/api/scripts/perf-baseline.ts` 采样冷/热缓存、并发档与前台 SSR，归档为 `docs/operations/perf-baseline.md`。
4. **灾备演练**：`scripts/ops/verify-local-backup.ps1` 实跑备份、checksum、临时库恢复与不变量校验。

### 验收中发现并修复的缺陷

1. **sitemap 全部条目指向 404（严重）**。前台 storefront 挂在 `/site` 下，canonical 也是 `https://{host}/site/...`，但 sitemap 生成的是 `/blog/{slug}`、`/products/{slug}`，缺少 `/site` 前缀。实测 `/site/blog/x` 返回 200、`/blog/x` 返回 404，即提交给搜索引擎的每一条 URL 都是死链。更隐蔽的是：sitemap 生成器会剔除「canonical 指向他处」的条目，于是凡是挂了 SeoMeta canonical 的内容会被静默排除在 sitemap 之外。已修正全部路径并补上首页条目。
2. **通用页从未进入 sitemap 与 robots**。pages 是可门控的核心模块，租户发布的关于/服务/案例页此前对搜索引擎完全不可见。已补入 sitemap（含 noIndex 过滤）与 robots 的 disallow 计算。
3. **既有 blog e2e 的夹具编码了错误的 URL 形态**。该用例把 `canonicalUrl` 写成 `/blog/{slug}`，与真实页面 URL 不一致；修正为 `/site/blog/{slug}` 后 45/45 通过。
4. **灾备演练脚本的 `RequiredMigration` 写死且已过期**，仍指向 `add_content_revisions`。演练因此在校验一个早已不是最新的迁移，失去意义。改为自动取 `prisma/migrations` 下最新一个。
5. **PowerShell 脚本编码陷阱**：给该脚本加中文注释后，Windows PowerShell 5.1 按 ANSI 读取无 BOM 文件导致 `param()` 解析失败。该文件恢复为纯英文注释并以 UTF-8 BOM 保存。

回归防护：sitemap 的形态由 `journey.e2e.ts` 逐条解析 `<loc>` 断言每个路径都落在 `/site` 下，缺前缀会立刻失败。

### 全量门禁结果

- API 全量 E2E：**39/39 suites**，0 failed（新增 journey、authz-matrix、cache-media 三套）。
- 权限矩阵一致性：269 assertions。
- 核心用户旅程：62 assertions。
- 缓存与图片管线：60 assertions（双路径各一遍）。
- CRM：80 assertions。
- API unit：30 assertions 全通过；Web Vitest：5 files / 26 tests 全通过。
- typecheck：apps/api、apps/web 均 0 error；Web lint：0 error / 54 既有 warning。
- 生产构建：seo + api + web 全部通过。
- Migration：33 migrations，`No pending migrations`；shadow 库重放通过。
- 灾备演练：`restore_verification=passed`，自动识别最新迁移 `20260820151000_add_media_derivatives`。
- 性能基线：公开读热缓存 p50 3–6ms、冷缓存 5–14ms（收益 1.5–2.5×）；前台 SSR（生产构建）首页 p50 约 19ms。

### 放行结论

仓库侧节点 7 全部通过，可作为**商业发布候选版**。正式放行仍需签署 `docs/operations/release-checklist.md` 中标 👤 的人工项：轮换超管口令、设置 `METRICS_TOKEN`、多实例配 `REDIS_URL`、CDN 按 Host 分桶、生产开启 PITR 与每周恢复演练、法律页审定、`USE_MOCK=false`、`TRUST_PROXY=1`、告警接收人落实、定价敲定。
