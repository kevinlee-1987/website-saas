> **归档文档 · ✅ 已实施** ·  归档于 2026-08-20
>
> 行业蓝图与模块门控的最终版执行说明。现行事实以 `blueprints.data.ts` 与 `modules.util.ts` 为准。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# CLI 执行指令 — 行业模板 v2:蓝图 × 皮肤(已核对最新代码 2026-06)

> 取代 `CLI-EXEC-BRIEF-行业模板.md`(v1)。v1 的「模块门控」机制仍正确并入本版 P0;本版按「业务结构 / 视觉风格解耦 + 预览选型 + 审美中心化」重构。
> 配套:`prisma/theme-packs.ts`(已有 Forge/Nova/Quill 包 + `applyThemePack`)、`contracts/blocks.contract.ts`(20 区块 + 变体)、`apps/web/src/app/globals.css` 的 `[data-skin-root]`(品牌色派生高级感引擎)。

---

## 0. 目标(产品)
让**不懂设计**的用户:① 按**业务对号入座** → ② 拿到**功能齐备**(该业务需要的模块全在、无关的不出现)+ ③ **开箱即高级感**(成熟审美,无需调设计)的站。商城(电商②)**搁置**。

**第一性判断**:功能匹配靠「模块门控」,高级感靠「皮肤质量 + 默认页编排 + 预览选型」。后者是本任务重头,验收基线对它最严。

---

## 1. 核心模型:蓝图 × 皮肤

- **行业蓝图 Blueprint = 业务结构**:`modules`(有哪些能力)+ `nav`(默认导航)+ `pages`(默认页面骨架与区块编排)。回答「我做什么」。
- **风格皮肤 Skin = 设计语言**:`tokens`(主色/背景/字体/圆角)+ `layout`(navLayout/heroLayout/cardLayout)+ `variantFamily`(各区块偏好变体)。回答「我要什么气质」。
- 用户选择 = **蓝图 × 皮肤**;每蓝图配**默认皮肤**(开箱即高级),皮肤**可一键换 + 实时预览**。
- 复用:`[data-skin-root]` 由 `--brand`/`--bg` 派生柔和阴影/mesh/squircle;20 区块变体即「版式」;`applyThemePack` 作落地引擎。

---

## 2. 数据结构 + 🛑 Commander 关卡

> 扩 `Template.schemaJson` 结构 + 新增 Skin 类型 = **契约面**,改 `contracts/theme.contract.ts` + `apps/api/src/common/contract.types.ts` 的 `ThemeTokenSchema`。**prisma schema 不改**(schemaJson 仍是 Json,Skin 库可作纯数据常量,不入表)。本文件即回报,等 Commander 批准后动。

```ts
// 模块闭合枚举(media/seo/ai/site&theme/members 恒开,不在内;购物车/支付/评价不在内=商城搁置)
type ModuleId =
  | 'products' | 'quote' | 'priceTier' | 'customerGroup'
  | 'blog' | 'portfolio' | 'pages' | 'forms';

// Template.schemaJson 扩(在现有 colors/fonts/radius/layout 之上加三段):
interface IndustryBlueprint extends ThemeTokenSchema {
  modules: ModuleId[];
  nav: { header: NavLink[]; footer: NavLink[] };
  pages: SeedPage[];          // 复用 theme-packs.ts 的 SeedPage{slug,title,blocks}
  defaultSkin: SkinId;        // 推荐皮肤
}

// 皮肤库(纯数据常量,apps 内常量或 theme-packs 同级;不入表):
type SkinId = 'pro-blue' | 'mono-ink' | 'corp-calm' | 'warm-trust' | 'tech-dark' | 'bold-studio';
interface Skin {
  id: SkinId;
  label: string;
  tokens: { primary: string; bg: string };          // 仅 hex;其余由 [data-skin-root] 派生
  layout: { navLayout: 'left'|'center'|'split'; heroLayout: 'centered'|'split'|'fullbleed'|'minimal'|'card'; cardLayout: 'soft'|'bordered'|'sharp' };
  variantFamily: Partial<Record<BlockType, string>>; // 该皮肤偏好的区块变体(应用时重排页面变体)
}
```

护栏:`ModuleId` / `SkinId` / 区块 `type` / `variant` **一律白名单校验,非法落默认**。

---

## 3. P0 — 机制地基(模块门控 + 落地引擎)

- [ ] 扩 `Template.schemaJson` 加 `modules / nav / pages / defaultSkin`(契约,见 §2)。
- [ ] **后台导航按模块门控**:`apps/web/src/app/admin/nav.ts` 每项加 `module?: ModuleId`;侧栏渲染时**同时**按「当前 Site 所属 Template 的 modules」过滤。映射:产品←`products`(其二级菜单 发布/管理/品牌/分类 随之);询价订单←`quote`;客户分组/买家账号←`customerGroup`;阶梯价目表←`priceTier`;文章(+其二级菜单)←`blog`;页面←`pages`;表单←`forms`;媒体/SEO/AI/站点&主题/成员=**恒显**。
- [ ] **当前 Site 的 modules 来源**:`/site/runtime-config` 或新增 `GET /admin/site` 字段返回 `modules`(由 Site.template.schemaJson.modules 解析);前端缓存,nav 与 /site 共用。
- [ ] **公开站点 `/site` 门控**:`SiteShell` 头/底导航与可达模块按 `modules` 显隐(无 `products` 不出产品入口/产品路由 404 友好;无 `blog` 不出博客)。
- [ ] **落地引擎**:复用并升级 `applyThemePack(prisma, tenantId, packId)` → 拆成 `applyBlueprint(tenantId, blueprintKey)` + `applySkin(tenantId, skinId)`:
  - applyBlueprint:套 `nav` + 按 `pages` 建默认页(草稿,`tenantId+slug` upsert,**冲突保留租户的**)+ 设 Site.templateId + 应用 defaultSkin。
  - applySkin:写 ThemeConfig tokens + layout + **按 variantFamily 重排现有默认页的区块变体**(只改 variant/顺序,不动文案,复用已落地的 `restyle.util.ts`)。
- [ ] **验收 P0**:同一租户切不同 Blueprint,**后台侧栏模块 + 前台导航 + 默认页面**实测不同;换 Skin 整站 token + 版式实测变化、**文案/图不丢**;非法 module/skin 落默认不崩。

---

## 4. P1 — 三套行业蓝图(收敛 8→3 入口)

> 其余视觉预设降级为「皮肤」或平台下架,不再作行业入口。

- [ ] **① B2B 定制现货** `key=b2b-classic`
  - `modules`: `[products, quote, priceTier, customerGroup, blog, pages, forms]`
  - `pages`: 复用 theme-packs **Forge**,升级变体:features `stat-row`、加 `steps` 工艺流程、`banner` 询价条、testimonials `logo-quote`、productGrid `featured`。
  - nav:首页·产品·解决方案/案例·博客·关于·联系(询价)
  - defaultSkin:`pro-blue`
- [ ] **③ 博客 · 作品集** `key=blog-editorial`
  - `modules`: `[blog, portfolio, pages, forms]`(**无 products/quote/priceTier**)
  - `pages`: 复用 **Quill**(hero-minimal → blogList magazine → imageText → gallery 作品 → cta 订阅;+Work/About/Contact);`portfolio`=gallery/imageText 拼的 Work 页(无新模型)。
  - defaultSkin:`mono-ink`
- [ ] **④ 企业官网** `key=corp-clean`
  - `modules`: `[pages, blog, forms]`(products 可选作「服务展示」;**无 quote/priceTier**)
  - **新建 Corp 包**(theme-packs 把 **Nova 替换为 Corp**):Home(hero → features 服务 → `stats` 数字 → imageText 关于 → logoWall 客户 → testimonials → `steps` 流程 → cta 联系)+ About/Services/Cases(gallery)/News(blogList)/Contact(contactForm)。
  - defaultSkin:`corp-calm`
- [ ] **验收 P1**:三套 `modules` 集不同 + 导航不同 + 默认页面区块编排不同;切换实测分流。

---

## 5. P2 — 皮肤库 + 审美打磨(★ 本任务核心)

- [ ] **皮肤库 6 套**(完整设计语言,非仅主色;打到「代理级」基线):

| SkinId | 气质 | primary | bg(浅) | nav/hero/card |
|---|---|---|---|---|
| `pro-blue` | 专业蓝(B2B 默认) | `#2563EB` | `#F8FAFC` | split / split / bordered |
| `mono-ink` | 极简黑白(博客默认) | `#111111` | `#FFFFFF` | center / minimal / sharp |
| `corp-calm` | 沉稳企业(官网默认) | `#0F766E` | `#F7F9F9` | left / centered / soft |
| `warm-trust` | 暖色亲和 | `#C2410C` | `#FFFBF5` | center / card / soft |
| `tech-dark` | 科技深色 | `#6366F1` | `#0B0B0F` | center / fullbleed / bordered |
| `bold-studio` | 大胆现代 | `#DB2777` | `#FFFFFF` | split / fullbleed / soft |

- [ ] 每套 `variantFamily` 把 20 区块映到该气质的变体(如 mono-ink:hero=minimal、features=list-rows、gallery=masonry;bold-studio:hero=fullbleed、features=stat-row、stats=boxed)。
- [ ] 默认页编排用 `/high-end-visual-design` 方法论挑变体组合(eyebrow tag、py-24+ 留白节奏、双层卡、入场动效)。
- [ ] **占位内容/图体面**:行业相关图(占位图服务或预置 AI 图)+ 写实文案,开箱即完整。
- [ ] 每蓝图配默认皮肤;后台「站点&主题」可一键换皮肤(实时预览)。

### ★ 高级感验收基线(每套模板「开箱」必须全过,否则不合格)
1. **首屏**:hero 满幅/留白充分,有 eyebrow 标签 + 清晰主标题层级 + 主 CTA;无「裸标题贴边」。
2. **节奏**:区块 section 间距 ≥ py-16(桌面),不挤;卡片走 `site-card`/`site-lift`(柔和阴影,非 1px 灰边)。
3. **对比度**:正文/按钮文字对背景 **≥ WCAG AA(4.5:1)**;`text-soft` ≥ 3:1。任意品牌色下不翻车(用品牌派生而非硬编码)。
4. **版式多样**:首页至少用到 4 种不同区块、至少 2 种不同变体族,不是同一卡片重复。
5. **响应式**:`<768px` 单列不溢出、不挤压;hero 不被 dvh 截断。
6. **动效**:区块入场用 `Reveal`(渐显上移),无突兀闪现;无 `linear` 生硬过渡。
7. **暗色**:若皮肤是 tech-dark,深色模式成立;其余浅色皮肤切暗色也不破。
8. **零占位感**:无 "Lorem ipsum"、无 "示例文字 1/2/3"、无碎裂空图块。

---

## 6. P3 — 预览选型向导(★「对号入座 + 零门槛」真入口)

- [ ] 后台「站点&主题」新增「选择行业模板」:**画廊 + 向导**。
  - 步骤①「你的业务是?」→ 制造/外贸·供应商 / 博客·创作者·作品集 / 企业·机构·服务 → 推荐对应蓝图。
  - 步骤②**实时预览**:用 `BlockRenderer` 渲染该蓝图默认页缩略(桌面/手机切换),不是文字描述。
  - 步骤③选皮肤:6 套缩略,选中即预览换肤。
  - 步骤④一键应用 → 调 `applyBlueprint` + `applySkin`,**二次确认**「将创建默认页(草稿),不覆盖你已有页面」。
- [ ] 入口也给到 `/admin` 仪表盘「引导完成」与首次登录空站态。
- [ ] **验收 P3**:非技术用户**全程看着成品挑**;应用后后台/前台立即按所选蓝图×皮肤呈现;已有内容未被覆盖(草稿 upsert)。

---

## 7. P4 — 与 AI 建站收敛(同一质量基线)

- [ ] AI 建站(`ai-features.service.ts` 已产出 pages/blocks/variant)升级:先**自动选蓝图 + 皮肤**(据业务描述),再把内容填进同一 `pages[blocks{type,variant,props}]` 管线 → 与「选模板」产出同构、同审美基线。
- [ ] **验收 P4**:AI 建站结果与手选模板**质量基线一致**(过 §5 高级感 8 条);模块/导航随推荐蓝图一并设置。

---

## 8. 护栏(不要做)
- 不开放自由拖拽定位 / 任意 CSS / 原始 HTML;差异化只靠「蓝图 × 皮肤 × 变体 × 内容」的受控组合。
- `modules`/`SkinId`/区块 `type`/`variant` 一律白名单校验,非法落默认。
- 切蓝图/换皮肤建默认页 = **草稿态 + 按 slug upsert,绝不覆盖租户已有内容**;换皮肤只改 token+variant,**不动文案/图**。
- 改 `Template.schemaJson` 结构 / 新增 Skin 契约 **先回报 Commander**(本文件即回报)。
- 每阶段做完跑 typecheck/lint/build + 相关 e2e;每套模板**开箱过 §5 高级感 8 条基线**才算完成。

---

## 9. 总验收(头号标准)
1. **功能基线**:切蓝图 → 后台侧栏模块 + 前台导航/可达能力 + 默认页面**三者都不同**(只换色=不合格)。
2. **审美基线**:每套模板开箱**全过 §5 的 8 条高级感检查**(非设计师不调整也体面)。
3. **零门槛基线**:用户经 P3 向导,**3 步内**(业务→皮肤→应用)拿到成站,全程看预览、改不丑、不覆盖已有内容。
4. **一致性基线**:选模板 与 AI 建站 两条路产出同构、同审美基线。

## 一句话
v2 = v1 的模块门控(P0)+「皮肤解耦」(P2 审美中心化)+「预览选型向导」(P3 零门槛入口)+「AI 收敛」(P4)。**机制照做,重心和验收压在审美质量与选型体验上**,直击「不懂设计也能按业务拿到高级站」。
