> **归档文档 · ✅ 已实施(P0–P2 全部完成)** ·  归档于 2026-08-20
>
> 整页自定义 HTML/CSS、动态插槽、原生表单、可复用平台模板均已上线。安全设计(消毒 + 无逃逸 + 独立文档 CSP)以代码与 `TODO.md` 记录为准。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# CLI 执行指令 — 自定义 HTML 模板 / 仿站能力（核对代码 2026-07-10）

> 需求来源：客户常委托「帮建站」，大量为仿站 + 高度自定义版面。
> 决策参数（Kevin 2026-07-10）：**由我们团队搭（受信任）／整页任意 HTML/CSS（无自定义 JS）／动态 B2B 功能看项目、两种都有**。

---

## 0. 目标

- 让**运营方**（受信任的我们团队）为客户搭建**整页自定义 HTML/CSS** 站点/页面（仿站、代理级定制），**无自定义 JS**。
- 与现有安全**区块系统并存**：自定义页可选择性**嵌入真实动态块**（询价/产品/门户），满足「看项目要动态功能」。
- **第一性判断**：安全边界靠「无 JS + 服务端消毒 + 无 cookie 鉴权」三重叠加；能力靠「整页 HTML 渲染 + 动态插槽」。

## 1. 核心模型：双渲染模式 + 信任边界

- `Page.renderMode`: `blocks`（现状）｜ `custom`（新增）。
- **custom 模式**：整页 HTML + CSS，绕过 SiteShell 区块渲染，直接呈现客户版面。
- **信任边界**：**仅运营方（platform / 租户 ADMIN+，按最终决定）可创建/编辑 custom 页**；**不开放给不受信任的自助租户**。消毒仍**强制**（防手滑、防运营账号被盗后注入平台级 XSS、统一安全姿态）。

### ✅ 安全前置（已核实 2026-07-10，方案地基）

- 登录 = **Bearer JWT 存 `localStorage`**（`AuthProvider.tsx:46`），经 `Authorization` 头下发（`real.ts:188`）；**后端不下发任何 cookie**（`apps/api/src/auth` 无 Set-Cookie）。
- 公开店面 GET **完全匿名、无 Authorization**（`real.ts:214`）。
- ∴ **无 JS 的自定义 HTML 偷不到任何 token**：无脚本 → 读不到 localStorage；无 cookie → CSS 外泄没有鉴权目标。这是「无 JS 方案安全」的根本依据，**若未来改为 cookie 鉴权，本结论作废、须重评**。

## 2. 数据结构 + 🛑 Commander / 迁移关卡

- **契约改动（`contracts/`，须 Commander 批）**：
  - `site.contract.ts` 的 Page 加 `renderMode: 'blocks' | 'custom'`、`customHtml?: string`、`customCss?: string`。
  - 动态插槽协议：占位元素 `<div data-sb-block="<BlockType>" data-sb-variant="..." data-sb-props='<白名单JSON>'></div>`；`BlockType` 限现有枚举。
  - （P2）新 `CustomTemplate` 模型（可复用自定义包，assign 多站）。
- **Prisma（迁移，须走 migrate）**：Page 加 `renderMode`/`customHtml`/`customCss`。
- 🛑 记忆铁律：改 `contracts/` 与 `schema.prisma` **报 Commander**，勿在本任务内擅改。

## 3. 安全设计（🛑 上线前须过 /security-review）

- **服务端消毒管线**（`sanitize-html` 或 `DOMPurify`+jsdom）：
  - 禁：`<script>`、`on*` 事件属性、`javascript:`/可执行 `data:` URL、`<iframe>`/`<object>`/`<embed>`（或严格 allowlist）、内联 SVG `<script>`/`<foreignObject>`、`<base>`、`<meta http-equiv>`、HTML import。
  - CSS：允许 `<style>`/style 属性，但剔除 `expression()`、`@import`、外链 `url()`（allowlist 本站/媒体域，防 CSS 数据外泄/追踪）。
  - `<form action>` 限本站/白名单（防钓鱼外跳）。
- **双保险**：写入时消毒落库 + 渲染时再消毒兜底。
- **CSP**：custom 页响应头强制 `script-src 'none'`（纵深防御，即便消毒漏网也不执行脚本）。
- **素材**：CSS/字体/图上传复用现有 `uploads/{tenantId}` 加固；但需按类型给**正确 content-type**（`text/css`、`font/woff2`、`image/*`）且允许作为 `<link>`/`<img>`/`@font-face` 内联引用（现有 `Content-Disposition: attachment` 对样式/字体需放开为可渲染类型，单独评估）。
- **渲染隔离**：MVP custom 页**整页接管**（不套 SiteShell），客户自带 header/footer；平台仅可选注入 SEO/统计。

## 4. P0 — MVP：整页自定义 HTML/CSS（静态仿站）

- [ ] 契约 + Prisma 加 `renderMode/customHtml/customCss`（🛑 Commander）。
- [ ] `sanitizeCustomHtml()` + `sanitizeCustomCss()`（API），**单测覆盖攻击向量**（script / on* / javascript: / iframe / @import / expression / form 外跳）。
- [ ] `/site` 渲染分支：`renderMode==='custom'` → 输出消毒后 HTML（整页接管 + `script-src 'none'`）；否则走现状区块。
- [ ] 后台「自定义 HTML」编辑页：粘贴/上传 HTML+CSS，**沙箱 iframe 实时预览**，保存走前后端双消毒。
- [ ] 素材上传扩展：允许 image/css/font mime + 正确 content-type。
- [ ] **验收 P0**：运营方粘贴整页 HTML/CSS → 前台像素级呈现；含 `<script>`/`onclick` 的输入被消毒剔除；非授权角色不能编辑 custom 页；CSP 阻断任何脚本执行。

## 5. P1 — 动态区块插槽（嵌真实业务块）

- [ ] 插槽解析：渲染时扫 `data-sb-block` 占位 → 白名单校验 type/variant/props → **复用 `BlockRenderer` 单块 SSR** → 注入占位。
- [ ] 首批可嵌块：`quoteForm`、`productGrid`、`blogList`、`contactForm`、门户入口。
- [ ] **验收 P1**：自定义静态页放 `data-sb-block="quoteForm"` → 前台渲染真实可提交询价表单（走现有 forms/quote 提交链路，含模块门控）。

## 6. P2 — 可复用自定义模板 + 素材管线

- [ ] `CustomTemplate` 模型：一份 HTML/CSS/素材包可 assign 多站（仿站量产）。
- [ ] 每站自定义 CSS 托管 + 字体/图素材包管理。
- [ ] **验收 P2**：一份模板套两个租户，各自独立素材/文案、互不串。

## 7. 不做清单

- ❌ 不开放**不受信任的自助租户**上传任意模板。
- ❌ 不支持自定义 JS（无 `<script>`/事件属性/js: URL）—— 交互一律走**动态插槽（真实区块）**，不是自定义脚本。
- ❌ 不整站照搬**特定第三方网站**的设计/文案/图片 —— 版权/商标风险；素材授权由客户在合同中书面保证，平台只提供承载自定义设计的能力。
- ❌ MVP 不做 custom 页与平台 chrome 的混排（整页接管）。

## 8. 触及文件（落地参照）

- `contracts/site.contract.ts`（🛑 Commander）
- `prisma/schema.prisma`（Page 加字段 + 迁移）
- `apps/api/src/page/*`（custom 存取 + sanitize service）；新增 sanitizer 依赖
- `apps/api/src/media/*`（mime + content-type 扩展）
- `apps/web/src/app/site/pages/[slug]/page.tsx` + `components/site/SiteShell.tsx`（渲染分支）
- `apps/web/src/app/admin/pages/*`（自定义 HTML 编辑页 + 沙箱预览）
- `apps/web/src/components/site/blocks/BlockRenderer.tsx`（单块 SSR 复用给插槽）

## 9. 关卡与工作量

- 🛑 **Commander**：契约 + schema 改动先批。
- 🛑 **/security-review**：消毒白名单 + CSP + content-type 放开，过审再上线。
- **工作量估**：P0 中等（消毒 + 渲染分支 + 后台页 + 契约/迁移）；P1 中偏重（动态块 SSR 打通插槽）；P2 中等。建议按 P0 → 安全审 → P1 → P2 推进。
