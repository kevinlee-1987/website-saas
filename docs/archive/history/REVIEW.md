> **归档文档 · 📘 历史记录** ·  归档于 2026-08-20
>
> 2026-06-16 的一次性全量安全审查报告。其中问题**均已修复**;后续安全结论以各节点验收记录与 `/security-review` 的运行结果为准。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# 安全审查报告 — Site-Builder SAAS MVP (T2.2)

> 审查类型:全量只读安全审查(Reviewer)
> 日期:2026-06-16
> 范围:`apps/api/src/**`、`packages/seo/**`、`apps/web/src/**`、`prisma/schema.prisma`(只读参照)
> 方法:逐行核对重点清单 5 项 + 通用项;只记录能落到具体行的可指证问题。

分级:**P0 上线前必修 / P1 进 backlog / P2 优化项**

---

## 总览

| 级别 | 条数 |
|------|------|
| P0   | 2    |
| P1   | 5    |
| P2   | 6    |

总体:**多租户隔离、报价精度、原型污染、XML 转义这四大重点项工程质量高,基本成立**;但存在 **2 个 P0(硬编码 JWT 弱密钥、登录无任何防爆破/限流)**,二者叠加可直接导致平台级账户接管。**必须先修 P0 才能上线。**

---

## 修复状态 (Commander, 2026-06-16)

- **P0-1 ✅ 已修**:移除 `auth.module.ts` 的 `?? 'change-me-in-prod'` 兜底;`common/env.bootstrap.ts` 启动期强校验 JWT_SECRET(缺失/<32/已知占位值 → fail-fast 退出);`.env` 换 48 字节随机值,`.env.example` 改空占位。验证:弱/空密钥启动即 FATAL 退出、强密钥正常启动。
- **P0-2 ✅ 已修**:接入 `@nestjs/throttler`(全局 120/min + 登录 5/min,`THROTTLE_DISABLED=1` 供测试跳过)+ `helmet`(CORP=cross-origin 不破 /uploads 跨源图);口令策略 `ownerPassword` MinLength 6→10。验证:连打登录第 6 次起 429、helmet 头齐、口令<10 被拒;全量 e2e 120/0(测试态置 THROTTLE_DISABLED=1)。
- **P1-1 ✅ 已修**:公开 `/site/quotes` DTO 加上限——items `@ArrayMaxSize(50)`、qty `@Max(1,000,000)`、buyerName/incoterm/currency/buyerEmail `@MaxLength`。验证:51 items / qty 2M / 超长字段均 400,正常询价 201。
- **P1-2 ✅ 已修**:① 移除 SVG 上传支持(ALLOWED_MIME/EXT 去掉 svg);② `/uploads` 静态响应加硬化头 `CSP: default-src 'none'; sandbox` + `Content-Disposition: attachment` + `nosniff`(纵深防御,`<img>` 嵌入不受影响)。验证:svg(含 svg-mime+png-ext 伪装)上传 400、PNG 仍 201、三道头齐。
- **P1-3 ✅ 已修**:Post/Product slug 加白名单 `^[a-z0-9-]{1,80}$`(`blog/dto.ts`、`shop/dto.ts`);`packages/seo/sitemap.ts` 的 robots 生成端额外剥离 CR/LF/控制字符(纵深防御)。验证:大写/特殊/含换行 slug → 400,合法 → 201。blog e2e 原用非法 slug 测 XML 转义的用例已改合法 slug(转义覆盖由 `packages/seo/sitemap.test.ts` 单测保证)。
- **P1-4 ✅ 已修**:`seo-sanitize.ts` 加 `sanitizeSeoText`(剥 `<>"`+限长)/`sanitizeSeoUrl`(限 http(s) 或 / 开头),`seo.service.attach` 对 metaTitle/metaDesc/ogImage/canonicalUrl 落库前清洗。验证:`<script>` 标题被剥成纯文本(留中文)、ogImage `javascript:` → 400、超长 → 400。
- **P1-5 ✅ 已修**:CORS 从 `origin:true` 反射改为白名单(`CORS_ORIGINS` 环境变量,默认 `http://localhost:3200`)。验证:恶意 Origin 无 ACAO、合法 Origin 正确回显;无 Origin 的服务端请求(e2e)不受影响。
- **P2×6 ✅ 全部已修**:
  - P2-1:`shop/dto.ts` DECIMAL_RE 整数位封顶 `^\d{1,10}(\.\d{1,2})?$`(匹配 Decimal(12,2)),超限 400 而非 500。验证:12 位整数 basePrice → 400。
  - P2-2:`shop.service.priceQuote` 不再透传内部异常 message,改通用文案 + 服务端 Logger 记录。验证:未知 incoterm 报价返回「计价失败:请检查单价与 Incoterm 费用项」。
  - P2-3:`site-seo.controller.resolveBaseUrl` 退化路径校验 Host/proto——proto 仅 http(s);host 仅接受 localhost 或 ROOT_DOMAIN 子域名,否则用规范 `{slug}.{ROOT_DOMAIN}` 兜底。验证:伪造 Host evil.com → loc 基址 demo.localhost,evil 不出现。
  - P2-4:`theme/dto.ts` primaryDomain 加 FQDN 正则(可含 http(s):// 前缀)。验证:非法域 → 400,合法 → 200。
  - P2-5:`seo.service.buildSitemap` 各类型 `take: 25000` + orderBy + 命中上限记日志(后续上 sitemap index 分片)。
  - P2-6:`payload-guard` 扩展递归校验 req.query。验证:`?constructor=x`/`?prototype=x` → 400(`__proto__` 已被 Express/qs 预剥为无害)。
- ⚠️ 运维注记:① e2e/CI 启动 API 须带 `THROTTLE_DISABLED=1`,否则多次登录触发 429;② CORS 白名单 `CORS_ORIGINS`,生产填真实域名;③ JWT_SECRET 须 >=32 随机值否则启动 fail-fast。

**最终状态:P0×2 + P1×5 + P2×6 全部已修并验证,REVIEW 清单清零。全量回归 e2e 120/0 + 单测 attrs 15 / pricing 28 / sitemap 30。可上线(配置好生产 .env 的 JWT_SECRET / CORS_ORIGINS / 自定义域名后)。**

---

## P0 — 上线前必修

### P0-1 JWT 密钥硬编码弱默认,可伪造平台 SUPER_ADMIN token 接管全平台

- 位置:`apps/api/src/auth/auth.module.ts:10`(`secret: process.env.JWT_SECRET ?? 'change-me-in-prod'`);`.env:6`(`JWT_SECRET="change-me-in-prod"`)
- 问题:JWT 签名密钥的兜底值与仓库 `.env` 的实际值都是公开可知的字符串 `change-me-in-prod`。`JwtAuthGuard` 只校验签名(`apps/api/src/common/jwt-auth.guard.ts:24`),payload 的 `type/role/memberships` 完全由 token 内容决定。
- 攻击场景:攻击者用已知密钥 `change-me-in-prod` 本地签发
  `{ "type":"platform", "sub":"x", "role":"SUPER_ADMIN" }`,即可通过 `PlatformRoleGuard`,调用 `POST /platform/tenants`、`PATCH /platform/tenants/:id/status` 等所有平台接口;同理可签 `type:"tenant"` + 任意 `memberships:[{tenantId, role:"OWNER"}]` 越权进入任意租户后台。**这是绕过全部多租户隔离与 RBAC 的万能钥匙。**
- 影响:平台级完全接管 + 任意租户接管。其余所有越权防护(本审查确认大多成立)在此面前全部失效。
- 建议:① 移除代码里的 `?? 'change-me-in-prod'` 兜底,改为启动期强校验——`JWT_SECRET` 缺失或长度 < 32 直接 fail-fast 退出;② 生产 `.env` 用 32+ 字节随机值,且 `.env` 不得带可上线的弱值入库(改成 `.env.example` 放占位、真实值走部署密钥);③ 建议为 platform / tenant 两类 token 用不同密钥或加 `aud` 区分,降低混用面。

### P0-2 `/auth/login` 无任何限流 / 防爆破,且全局无 rate-limit / helmet

- 位置:`apps/api/src/auth/auth.controller.ts:10`、`apps/api/src/auth/auth.service.ts:18`;全局缺失(`grep throttl|rate-limit|helmet` 全仓为空)
- 问题:登录接口无失败计数、无 IP 限流、无验证码;`bcrypt.compareSync` 轮数 10 尚可,但口令策略仅 `MinLength(6)`(`tenant/dto.ts:36`)。整个应用未挂任何限流中间件或 `helmet`。
- 攻击场景:对 `owner@demo.com` 等已知账户在线撞库/爆破,无任何阻力;配合 P0-1 风险更高。公开的 `/site/quotes`(见 P1-1)同样可被高频刷量。
- 影响:账户爆破、撞库;公开端点 DoS。
- 建议:接入 `@nestjs/throttler`(登录类接口收紧到如 5 次/分钟/IP),加 `helmet`;口令最小长度提到 ≥10 并加复杂度;登录失败统一延迟/计数锁定。

---

## P1 — 进 backlog

### P1-1 公开询价端点缺 items 数量 / qty 上限,可被滥用做放大与存储 DoS

- 位置:`apps/api/src/shop/dto.ts:114-136`(`CreateQuoteDto`,`items` 仅 `@ArrayMinSize(1)`,无 `@ArrayMaxSize`);`CreateQuoteItemDto.qty` 仅 `@Min(1)` 无 `@Max`;`apps/api/src/shop/site-quote.controller.ts:18`(无需登录)
- 问题:`/site/quotes` 是公开未认证写接口。单请求可携带任意多的 items;`createQuote`(`shop.service.ts:264`)会把全部 items 落库,且 `buyerName/buyerEmail/incoterm/currency` 无长度上限(`@IsNotEmpty` 不限长)。
- 攻击场景:匿名者循环提交超大 items 数组 + 超长字段,快速膨胀 `Quote/QuoteItem` 表;`qty` 可填 2^31 级别整数,后续报价时进入 Decimal 乘法。
- 影响:存储型 DoS / 垃圾数据灌注;无验证码下可自动化。
- 建议:`items` 加 `@ArrayMaxSize`(如 50),`qty` 加 `@Max`(如 1_000_000);`buyerName/incoterm/currency` 加 `@MaxLength`;叠加 P0-2 的限流。

### P1-2 上传允许 `image/svg+xml`,经 `/uploads` 原样静态托管 → 存储型 XSS

- 位置:`apps/api/src/media/media.controller.ts:26-34`(`ALLOWED_MIME`/`ALLOWED_EXT` 含 `svg`);`apps/api/src/main.ts:30-32`(`useStaticAssets(UPLOADS_ROOT, { prefix: '/uploads' })` 无 `Content-Disposition`/CSP)
- 问题:SVG 可内嵌 `<script>`。文件以原 MIME `image/svg+xml` 静态返回,浏览器直接访问 `/uploads/{tenantId}/{uuid}.svg` 会执行其中脚本。虽然文件名被 `randomUUID()` 重写(无路径穿越,这点是对的),但内容未消毒。
- 攻击场景:任意 EDITOR 上传恶意 SVG,把 `https://站点/uploads/.../x.svg` 作为链接诱导点击 → 在站点同源下执行 JS,窃取同源下的会话/数据。多租户下还可作为跨用户钓鱼载体。
- 影响:存储型 XSS(同源脚本执行)。注意:当前 web 端把图片当 `<img src>`/CSS 用时不执行脚本,但直链访问会执行——风险真实。
- 建议:① 移除 SVG 支持,或上传后用 SVGO/DOMPurify 服务端消毒;② 对 `/uploads` 静态响应加 `Content-Disposition: attachment` 或 `Content-Security-Policy: default-src 'none'` / `X-Content-Type-Options: nosniff`;③ 更稳妥的是把用户内容放独立无 cookie 的资源域。

### P1-3 slug 无字符白名单,污染 robots.txt(换行注入)且无长度上限

- 位置:`apps/api/src/blog/dto.ts:28-30`(Post `slug` 仅 `@IsNotEmpty`)、`apps/api/src/shop/dto.ts:62-64`(Product `slug` 仅 `@IsNotEmpty`);消费点 `apps/api/src/blog/seo.service.ts:170-173` → `packages/seo/sitemap.ts:115-121`(`generateRobots` 把 `Disallow: /blog/${slug}` 直接拼进纯文本,**未做换行/控制字符过滤**)
- 问题:租户的 `CreateTenantDto.slug` 有严格正则(`tenant/dto.ts:22`),但 **Post/Product 的 slug 没有任何字符校验**。sitemap 路径走 `escapeXml`(安全),但 **robots.txt 不是 XML、不转义**,slug 里若含 `\n` 可注入额外 robots 指令(如 `\nAllow: /admin`),或破坏 sitemap `<loc>` 之外的纯文本产物结构。
- 攻击场景:EDITOR 建 slug = `a%0aSitemap: http://evil/x` 类内容(或前端绕过直接打 API),污染该租户 robots.txt。租户内自伤为主,但属可控注入。
- 影响:robots.txt 指令注入 / SEO 投毒;slug 无长度上限亦利于 DoS。
- 建议:给 Post/Product slug 套用与租户一致的 `^[a-z0-9-]{1,80}$` 正则;robots 生成端对 `disallowPaths` 额外剥离 `\r\n` 与控制字符(纵深防御)。

### P1-4 SeoMeta 文本字段(metaTitle/metaDesc/ogImage/canonicalUrl)未过清洗,为后续渲染埋 XSS

- 位置:`apps/api/src/blog/seo.service.ts:29-39`(`metaTitle/metaDesc/ogImage/canonicalUrl` 直接落库,只有 `jsonLd`/`hreflang` 走了 `seo-sanitize`);DTO `apps/api/src/blog/dto.ts:93-113` 仅 `@IsString` 无长度/格式限制
- 问题:重点清单点名的三处用户可控 JSON(tokens / attrs / jsonLd+hreflang)清洗都成立,但 **SeoMeta 的标量文本字段是清洗盲区**。这些值天然要渲染进 `<title>`、`<meta name="description" content="...">`、`<link rel="canonical" href>`、`og:image`。当前 `apps/web/src/app/site/page.tsx` 尚未把它们注入 `<head>`(MVP 未实现公开渲染),故**现在不可利用**,但契约已存数据,后续任意一处用非 React 自动转义的方式(如生成 `<head>` 字符串、`metadata` 注入)输出即触发存储型 XSS / 属性逃逸。
- 影响:潜伏型存储 XSS(取决于未来渲染实现)。
- 建议:在 `attach` 落库前对这些字段做长度上限 + 剥离 `<>"`、`canonicalUrl/ogImage` 限定 `http(s)://` 或 `/` 开头(复用 `seo-sanitize` 里 hreflang.url 的校验逻辑)。现在修成本低,等渲染层上了再补容易漏。

### P1-5 CORS `origin: true` + `credentials: true` 反射任意来源

- 位置:`apps/api/src/main.ts:16-19`
- 问题:`origin: true` 会把请求的 `Origin` 原样回显为 `Access-Control-Allow-Origin` 并允许携带凭据。等价于「允许任意站点带凭据跨域调用本 API」。
- 攻击场景:本项目用 `Authorization: Bearer`(非 cookie)传 token,CSRF 风险有限;但若将来引入 cookie 会话,或浏览器侧把 token 存于可被恶意页读取的位置,该配置会放大跨站攻击面。
- 影响:跨域策略过宽;当前 token-in-header 模式下危害有限,故列 P1 而非 P0。
- 建议:改为显式白名单(读环境变量的允许域列表),仅放行租户子域名与平台后台域名。

---

## P2 — 优化项

### P2-1 金额 DTO 整数位无上限,超 Decimal(12,2) 触发 500 而非 400

- 位置:`apps/api/src/shop/dto.ts:18`(`DECIMAL_RE = /^\d+(\.\d{1,2})?$/`,整数位不限);schema `prisma/schema.prisma:194/224/236` 均为 `@db.Decimal(12, 2)`(上限 9,999,999,999.99)
- 问题:`basePrice/unitPrice` 传如 `99999999999999` 能过 DTO 校验,但写库时 Prisma 抛 numeric overflow → 500。是健壮性/错误语义问题,非数据损坏(计价引擎全程 Decimal,负数/0/非法 incoterm/rate≥1 均已正确拦截,**报价精度与负数防护本身成立**)。
- 建议:DTO 限制整数位(如 `/^\d{1,10}(\.\d{1,2})?$/`)或在 service 校验 `<= 9_999_999_999.99`,返回 400。

### P2-2 `priceQuote` 计价失败把内部异常 message 透传给客户端

- 位置:`apps/api/src/shop/shop.service.ts:334-336`(`throw new BadRequestException(`计价失败: ${e?.message ?? e}`)`)
- 问题:把底层错误文案直接拼进响应。当前 message 都是自定义中文,泄漏面小,但属信息泄漏坏味道。
- 建议:返回固定文案,内部 message 仅记日志。

### P2-3 `site_seo` 的 baseUrl 退化使用未验证的 Host / X-Forwarded-Proto

- 位置:`apps/api/src/blog/site-seo.controller.ts:71-77`
- 问题:无自定义域名时用 `req.get('host')` 与 `x-forwarded-proto` 拼 baseUrl,落进 sitemap `<loc>`(已 XML 转义,无注入)。但 Host 头可伪造 → sitemap 指向攻击者域名(SEO 投毒/钓鱼链接)。
- 建议:优先用配置的规范域名;退化时对 host 做白名单/正则校验。

### P2-4 `primaryDomain` 仅 `@IsString`,无 URL 格式校验

- 位置:`apps/api/src/theme/dto.ts:67-69`;消费 `site-seo.controller.ts:66-69`(`https://${d}`)
- 问题:ADMIN 可填任意字符串作自定义域,直接拼成 baseUrl。租户自伤为主,且最终 `<loc>` 经 XML 转义。
- 建议:加域名正则校验。

### P2-5 sitemap 全量聚合无分页 / 上限,大租户内存与响应风险

- 位置:`apps/api/src/blog/seo.service.ts:106-138`(`buildSitemap` 一次拉全部 PUBLISHED post + product,无 `take`)
- 问题:重点清单点名项。当前查询本身无 N+1(`seoMeta` 用 `select` 子查询联表,Post/Product 各一次查询,写法是对的),但**全量无上限**;超大租户(数万条)会一次性载入内存并生成超大 XML。sitemap 协议单文件上限 5 万条 / 50MB。
- 建议:加 `take` 上限 + sitemap index 分片;或对超量租户分页生成。

### P2-6 `payload-guard` 与 sanitize 仅覆盖请求体,multipart 文本域 / 查询串不过原型污染检查

- 位置:`apps/api/src/common/payload-guard.middleware.ts:25-28`(仅 `req.body`,深度上限 8 合理);multipart 上传时 body 字段经 multer 解析,中间件执行顺序上 body 可能尚未填充
- 说明:原型污染防护在 JSON 路由上**成立且实现正确**(三处 sanitize 都用 `getOwnPropertyNames` + 原型链检查,正确处理了 `JSON.parse` 的 `__proto__` 语义,深度/节点/长度上限齐全——重点清单第 2 项核实通过)。此处仅提示:`/admin/media` 走 multipart,其文本字段(alt/width/height)未经全局 guard;但这些字段 service 层未做危险消费(只落库、web 端 React 转义渲染),当前不可利用。
- 建议:如未来 media 文本字段进入非转义渲染,补字段级校验。

---

## 已确认成立的安全机制(逐项核实结论)

- **多租户隔离(重点 1):成立。** shop/blog/theme/media 所有 service 查询与写入均强制 `where:{ tenantId: ctx.tenantId }`,且 ctx 来自守卫注入(`TenantRoleGuard` 命中 membership 后写 `req.tenant`),不信任 body/param。按 id 取单条一律 `findFirst({ where:{ id, tenantId } })`(防 IDOR,见 `shop.service.ts:108/152/200/300/359`、`blog.service.ts:35/74/111`、`theme.service.ts:83/166`、`media.service.ts:19`)。关联挂载均校验归属:`assertCategory`/`assertCategoriesOwned`/`assertTagsOwned`、`activeThemeId`/`seoMetaId` 挂接前 `findFirst` 本租户校验。公开路由(`/site/quotes`、`/site/sitemap.xml`、`/site/runtime-config`)tenant 全部取 `resolvedTenant`,SUSPENDED/CANCELLED 拒绝。
- **双层 RBAC(通用):成立。** 全部 `admin/*` 挂 `JwtAuthGuard + TenantRoleGuard + @TenantRoles`,全部 `platform/*` 挂 `PlatformRoleGuard + @PlatformRoles`;平台/租户 token 互斥(`platform-role.guard.ts:22`、`tenant-role.guard.ts:44`)。无裸露未授权写端点(仅 3 个公开读/询价端点,均按设计)。路由顺序无 `:id` 吞具体路径问题。唯一 OWNER 不可降级(`tenant.service.ts:145`)。
- **原型污染 + JSON XSS(重点 2):成立。** tokens/assets ASCII 白名单 + 危险子串拦截(`json-sanitize.ts`);attrs Unicode 友好但拦 `<>`/`javascript:`/控制字符/超长(`attrs-sanitize.ts`);jsonLd/hreflang 深清洗 + 深度 8 / 节点 500 / 串长 4096 上限 + 剥离 `<>`(`seo-sanitize.ts`)。三处均正确用 `getOwnPropertyNames` + 原型链断言处理 `JSON.parse` 的 `__proto__` 陷阱。web 端 `tokensToCssVars` 二次白名单(仅 `primary/bg` + hex 校验)是有效纵深防御。
- **报价精度与负数(重点 3):成立。** `pricing.ts` 全程 `Prisma.Decimal` 不经 float;`assertNonNeg`/`assertRate`(rate ∈ [0,1),`gte(ONE)` 抛错)防住 CIF 闭式解 r→1 边界;qty 强制正整数;非法 Incoterm 抛错;total 由非负项相加,无法构造为负。28 单测佐证。
- **N+1(重点 4):基本成立。** 列表接口均用 `include`/`select` 一次联表,无循环查询(`priceQuote` 的逐 item `update` 在事务内、属写入非 N+1 读)。唯一保留意见是 sitemap 全量无上限(见 P2-5)。
- **XML 注入(重点 5):成立。** `escapeXml` 顺序正确(& 先转),sitemap 所有动态值(loc/lastmod/changefreq/priority/hreflang lang+href)全部转义;priority 数值化 clamp。robots.txt 是唯一未转义产物,见 P1-3。
- 媒体上传路径穿越:**已防住**——文件名 `randomUUID()` 重写、目录用 `resolvedTenant.tenantId` 拼接(非用户输入),无 `../` 注入面。

---

## 总体结论

工程整体安全意识强,重点清单的 5 项核心防护(多租户隔离 / JSON 清洗 / 报价精度 / N+1 / XML 转义)在代码层**确实成立**,e2e 之外的纵深防御(如 web 端二次 token 白名单、sitemap canonical 过滤)也到位。

但 **P0-1(JWT 弱密钥可伪造平台 SUPER_ADMIN)是一票否决项**——它使上述所有隔离与 RBAC 形同虚设;叠加 P0-2(登录无限流)进一步放大。

**放行判断:不可上线,必须先修 2 个 P0。** P1 建议在 P0 之后、对外放量之前清掉(尤其 P1-1 公开端点限量、P1-2 SVG XSS)。P2 可进迭代 backlog。
