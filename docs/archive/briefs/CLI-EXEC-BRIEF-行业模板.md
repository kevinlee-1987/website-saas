> **归档文档 · ✅ 已实施(有后续版本)** ·  归档于 2026-08-20
>
> 被 `CLI-EXEC-BRIEF-行业模板-v2.md` 取代;模块门控已上线(`Site.modules` + `ModuleGuard` + 蓝图 `apps/api/src/theme/blueprints.data.ts`)。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# CLI 执行指令 — 3 套行业模板(刷新版 · 已核对最新代码 2026-06)

> 配套蓝图:`行业模板-4种-方案.md`(模块/导航/页面定义)、`prisma/theme-packs.ts`(默认区块内容)。
> 目标:把"切模板只换色、功能一样"升级为**切模板后功能模块 + 导航 + 默认页面都不同**的 3 套行业模板。**商城(②)搁置。**

---

## ✅ 现状已核对(前置已完成,本任务只剩"让模板按业务线区分")
- **区块变体系统已落地**:`contracts/blocks.contract.ts` 有 `BlockNode.variant` + `BlockDef.variants`;**20 种区块**(新增 stats/banner/steps/bento);`BlockRenderer.tsx` 逐块按 variant 渲染。→ 默认页面可直接用变体拉开版式。
- **AI generate-site 已产出 pages+blocks+variant**(`ai-features.service.ts`,`sanitizeBlocks` 白名单 + `PageService` 落地)。→ 模板的默认 pages 结构与 AI 产出同构,可共用。
- **后台 `apps/web/src/app/admin/nav.ts` 仅按角色门控**(RoleGate/minRoles),**未按模块/模板门控** ← 本任务要补。
- **`Template.schemaJson` 仍只有 colors/fonts/radius/layout**,无 modules/nav/pages ← 本任务要扩。8 个模板仍在 seed。
- **`prisma/theme-packs.ts` 有 3 套但未接 seed**;且含 **Nova(SaaS)**,不在 4 类内 → **改为"企业官网"**。
- 业务模块:B2B 询价/订单/阶梯价/客户分组 ✅;购物车/结算/支付/评价 ❌(商城搁置)。

---

## 🎯 头号验收标准(不变)
切换 Site 的 Template 后:**后台导航的模块不同 + 公开站点导航/能力不同 + 默认页面区块编排不同**。只换颜色 = 不合格。

## 🛑 Commander 关卡
扩 `Template.schemaJson` 结构(加 modules/nav/pages)属契约面 → **先回报 Commander**;prisma schema 不改(schemaJson 仍是 Json)。

---

## Phase 0 — 机制:让 Template 真正门控模块
- [ ] **扩 `Template.schemaJson`** 加三段:
  - `modules`: 闭合枚举数组 —— `products` · `quote` · `priceTier` · `customerGroup` · `blog` · `portfolio` · `pages` · `forms`(`media`/`seo`/`ai` 恒开;购物车/支付/评价不在内)。
  - `nav`: 默认 headerNav/footerNav。
  - `pages`: 默认页面 + 区块编排(从 `theme-packs.ts` 取)。
- [ ] **后台导航按模块门控**:改 `apps/web/src/app/admin/nav.ts` —— 现有项除 `minRoles`(角色)外,加 `module?: ModuleId`;渲染侧栏时**同时按"当前 Site 所属 Template 的 modules"过滤**。映射:
  - 产品 ← `products`;询价订单 ← `quote`;客户分组/买家账号 ← `customerGroup`;阶梯价目表 ← `priceTier`;文章 ← `blog`;页面 ← `pages`;表单 ← `forms`;媒体/SEO/AI/站点&主题/成员 = 恒显。
- [ ] **公开站点 `/site` 门控**:头部/底部导航与可访问模块按 `modules` 显隐(没 `products` 不出产品入口,没 `blog` 不出博客)。
- [ ] **切模板落地**:切 Template → 套 `nav` + 按 `pages` 建默认页(草稿,按 `tenantId+slug` upsert,冲突保留租户的)+ 设默认 Theme tokens。复用现有 `applyThemePack()` 的写法(`prisma/theme-packs.ts` 已有该函数雏形)。
- [ ] 验收:同一租户切不同模板,后台侧栏 + 前台导航 + 默认页面**实测不同**。

## Phase 1 — 三套行业模板定义(收敛 8→3 行业入口)
> 其余视觉预设(shop-modern/tech-dark/bold-studio/mono-editorial/warm-trust)**降级为"仅视觉备选"或平台下架**,不作为行业模板入口。

- [ ] **① B2B 定制现货展示** `key=b2b-classic` category=`b2b`
  - `modules`: `[products, quote, priceTier, customerGroup, blog, pages, forms]`
  - `pages`: 复用 `theme-packs.ts` **Forge** 包,并**升级用新变体**(features 用 `stat-row`/`alternating`、加 `steps` 工艺流程、`banner` 询价条、testimonials `logo-quote`)。
  - nav:首页·产品·解决方案/案例·博客·关于·联系(询价)
- [ ] **③ 博客 · 作品集** `key=blog-editorial` category=`blog`
  - `modules`: `[blog, portfolio, pages, forms]`(**无 products/quote/priceTier**)
  - `pages`: 复用 **Quill** 包(hero-minimal → blogList → imageText → gallery 作品 → cta 订阅;+Work/About/Contact)。
  - `portfolio` = 用 gallery/imageText 区块拼的 Work 页(无需新模型)。
- [ ] **④ 企业官网** `key=corp-clean` category=`corporate`
  - `modules`: `[pages, blog, forms]`(products 可选作"服务展示";**无 quote/priceTier**)
  - **新建 Corp 包**(在 `theme-packs.ts` 把 **Nova 替换/新增为 Corp**):Home(hero → features 服务 → `stats` 数字 → imageText 关于 → logoWall 客户 → testimonials → `steps` 流程 → cta 联系)+ About/Services/Cases(gallery)/News(blogList)/Contact(contactForm)。
- [ ] **接入 seed / 应用入口**:`prisma/seed.ts` 给 demo 用 `applyThemePack` 灌一套;并在后台"站点 & 主题"加"应用行业模板"动作(调 `applyThemePack`)。
- [ ] 验收:三套**模块集不同 + 导航不同 + 默认页面不同**;切换实测分流。

## Phase 2 — 视觉差异(变体已就绪,直接用)
- [ ] 三套各配默认 Theme tokens(B2B 蓝 / 编辑风黑白 / 官网沉稳)。
- [ ] 三套默认页面**用不同变体**拉开版式(变体系统已落地,直接选不同 variant)。

---

## 护栏
- `modules` / 区块 type / variant 一律白名单校验,非法落默认。
- 切模板建默认页用草稿态 + 按 slug upsert,**不覆盖租户已有内容**。
- 改 `Template.schemaJson` 结构先回报 Commander;做完跑 typecheck/lint/build + e2e。

## 一句话
变体和 AI 区块已就绪,**本任务只差"让模板按业务线门控模块 + 配三套默认页面"**:扩 schemaJson(modules/nav/pages)→ nav.ts 加模块门控 → 定义 ①③④ 三套(Forge/Quill/新建Corp)→ 接 seed/应用入口。商城搁置。
