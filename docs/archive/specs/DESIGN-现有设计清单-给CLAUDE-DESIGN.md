> **归档文档 · 📘 参考(基线已旧)** ·  归档于 2026-08-20
>
> 为外部设计工具准备的「现有设计现状」输入基线,基线日期早于视觉改版与后续多轮功能。作为设计语言的整体说明仍可读,但**文件清单与组件列表已与当前代码不符**,以代码为准。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# 现有设计文件清单与设计系统说明 — 给 Claude Design

> 用途:本文件供「Claude Design」读取,**全面了解项目现有的视觉/交互设计现状**,
> 作为对整个项目重新设计的输入基线。它既是「设计源文件索引」(告诉你该读哪些文件),
> 也是「设计系统说明」(把分散在代码里的设计语言抽成一份可读规范)。
>
> 项目:**Site-Builder SAAS** — B2B 建站 SaaS(多模板/主题 + B2B 商店 + 博客/SEO),
> 双层后台(平台总控 + 租户子后台)。技术栈:NestJS(后端 API)+ 独立 Next.js App Router(前端)
> + Prisma + PostgreSQL。前端样式:Tailwind(CSS 变量驱动)。
>
> 最后扫描时间:2026-06-20。

---

## 0. 如何使用本文件(给 Claude Design 的导航)

重设计前**至少精读**下列「设计真源」(single source of truth)文件,顺序如下:

| 优先级 | 文件路径 | 它定义了什么 |
|---|---|---|
| ★★★ | `apps/web/src/app/globals.css` | 全部设计令牌、明暗双轴、Soft-Structuralism 视觉层、阴影/圆角/动效 |
| ★★★ | `apps/web/tailwind.config.ts` | 颜色/圆角/字体/阴影如何映射到 Tailwind 工具类 |
| ★★★ | `apps/web/src/lib/theme/tokens.ts` | 租户主题 token → CSS 变量的**白名单校验**逻辑(可配色/字体/字号/间距/圆角) |
| ★★★ | `contracts/theme.contract.ts` | 主题/模板/布局变体/字体/模块的**枚举真源** |
| ★★☆ | `apps/web/src/lib/theme/layout.ts` | 结构性布局变体(nav/hero/card)解析 |
| ★★☆ | `packages/ui/components/*` | 跨后台复用的 UI 原语(Button/Card/Badge/Input/Select/Modal/Field/Textarea) |
| ★★☆ | `apps/web/src/components/site/blocks/sections.tsx` | 所有页面区块(block)的**变体**渲染实现 |
| ★★☆ | `apps/web/src/components/admin/blocks/block-catalog.tsx` | 区块库分类、图标字形 |
| ★☆☆ | `apps/web/src/app/admin/nav.ts` / `apps/web/src/app/platform/nav.ts` | 两层后台的导航信息架构 + 线性图标 SVG path |
| ★☆☆ | `apps/web/src/components/site/SiteShell.tsx` | 公开站点的外壳(头/尾导航、语言/明暗切换、粘性头阴影) |

**项目内已存在的相关设计/规格文档**(历史产物,可参考但以代码为准):
`UI-DESIGN-SPEC-给CLI.md`、`BLOCK-VARIANT-SYSTEM-方案.md`、`行业模板-4种-方案.md`、
`AI-功能建设意见.md`、`RESEARCH-AI-CMS-竞品调研与建议.md`、`REVIEW.md`、`PROGRESS.md`。

> ⚠️ 重要约束:本项目的样式被**严格分区**。`[data-skin-root]` 作用域 = 租户公开站点(`/site`)的
> 视觉层;后台(`/admin`、`/platform`)chrome **不受** Soft-Structuralism 影响,走更克制的工具类。
> 重设计时请分别对待这两套视觉语言。

---

## 1. 系统总览:三大前端域

整个产品的前端是**一个 Next.js App**(`apps/web`),按路由前缀分成三个相互独立的「域」,
各有独立的布局、导航与视觉气质:

| 域 | 路由前缀 | 受众 | 视觉气质 | 布局文件 |
|---|---|---|---|---|
| **公开站点 Site** | `/site/**` | 终端访客(租户的客户) | 品牌化、富视觉、Soft-Structuralism(柔和阴影 + 品牌色 mesh + 滚动揭示动效) | `app/site/layout.tsx` + `components/site/SiteShell.tsx` |
| **租户后台 Admin** | `/admin/**` | 租户运营者(OWNER/ADMIN/EDITOR/VIEWER) | 克制、信息密度高的管理界面(侧栏 + 顶栏 + 卡片) | `app/admin/layout.tsx`(Sidebar + Topbar) |
| **平台总控 Platform** | `/platform/**` | 平台员工(SUPER_ADMIN/SALES/BILLING) | 与 Admin 同构、更精简的运营后台 | `app/platform/layout.tsx` |
| 入口/登录 | `/`、`/login`、`/site/portal/login` | — | 全屏认证页 | `app/layout.tsx`、`app/login/page.tsx` |

另有 **`/site/portal/**`** = 租户的 **B2B 买家门户**(买家登录后看产品/询价单),
有独立 `PortalChrome` 外壳,视觉介于 Site 与 Admin 之间。

---

## 2. 页面清单(完整路由 → 页面)

### 2.1 公开站点 `/site`(对终端访客)
| 路由 | 页面 | 说明 |
|---|---|---|
| `/site` | 首页 | 由区块(blocks)拼装的着陆页 |
| `/site/pages` · `/site/pages/[slug]` | 自定义页面 | 区块化 CMS 页面 |
| `/site/products` · `/site/products/[slug]` | 产品列表 / 详情 | 产品卡片网格 + 画廊详情 |
| `/site/blog` · `/site/blog/[slug]` | 博客列表 / 文章 | PostCard 列表 + Markdown 正文 |
| `/site/forms/[slug]` | 公开表单 | 线索/询价表单渲染 |
| `/site/portal/login` | 买家登录 | B2B 门户认证 |
| `/site/portal` | 买家门户首页 | 登录后概览 |
| `/site/portal/products` | 门户产品(含会员价) | 阶梯价/客户分组价 |
| `/site/portal/quotes` · `/site/portal/quotes/[id]` | 我的询价单 / 详情 | 询价生命周期 |

### 2.2 租户后台 `/admin`(运营者)
| 路由 | 页面 | 分组(侧栏) |
|---|---|---|
| `/admin` | 仪表盘 | (独立) |
| `/admin/products` · `/new` · `/brands` · `/categories` | 产品管理 / 发布 / 品牌 / 分类 | 内容 |
| `/admin/posts` · `/new` · `/categories` | 文章管理 / 发布 / 分类 | 内容 |
| `/admin/pages` | 页面(区块编辑器入口) | 内容 |
| `/admin/forms` | 表单 | 内容 |
| `/admin/media` | 媒体库 | 内容 |
| `/admin/seo` | 搜索优化 | 内容 |
| `/admin/site` | 站点 & 主题(主题控制台) | 外观 |
| `/admin/domains` | 域名 | 外观 |
| `/admin/quotes` | 询价订单 | 商务 |
| `/admin/customer-groups` | 客户分组 | 商务 |
| `/admin/customers` | 买家账号 | 商务 |
| `/admin/price-tiers` | 阶梯价目表 | 商务 |
| `/admin/ai-generate` | AI 建站(整站生成向导) | AI |
| `/admin/ai-agent` | AI 助手(对话式后台操作) | AI |
| `/admin/ai-credits` | AI 额度 | AI |
| `/admin/members` | 成员(仅 OWNER) | 设置 |

### 2.3 平台总控 `/platform`(平台员工)
| 路由 | 页面 | 可见角色 |
|---|---|---|
| `/platform` | 用户管理(租户列表) | 全部平台角色 |
| `/platform/ai-report` | 用量报表 | SUPER_ADMIN / BILLING |
| `/platform/topup-requests` | 充值申请审批 | SUPER_ADMIN / SALES / BILLING |
| `/platform/templates` | 模板上下架 | SUPER_ADMIN |
| `/platform/staff` | 员工管理 | SUPER_ADMIN |
| `/platform/ai-config` | API 配置(供应商密钥/模型) | SUPER_ADMIN |

> 后端控制器(`apps/api/src/**/*.controller.ts`)按 `platform-` / `admin-` / `site-` 前缀
> 与上述三域一一对应,可作为「每个页面背后有哪些数据/操作」的参照。

---

## 3. 设计令牌(Design Tokens)— 真源:`globals.css`

设计系统建立在**两条相互独立的轴**上,全部用「空格分隔的 RGB 通道」表达,
以便 Tailwind `rgb(var(--x) / <alpha>)` 透明度合成。

### 3.1 轴一:明/暗模式(surface ramp,由 `<html>` 上 `.dark` 类驱动)
| Token | Light | Dark | 含义 |
|---|---|---|---|
| `--canvas` | `248 250 252`(slate-50) | `15 23 42`(slate-900) | 页面底色 |
| `--surface` | `255 255 255` | `30 41 59`(slate-800) | 卡片/面板表面 |
| `--surface-2` | `241 245 249`(slate-100) | `51 65 85`(slate-700) | 次级表面/输入底 |
| `--border` | `226 232 240`(slate-200) | `51 65 85` | 描边 |
| `--text` | `15 23 42` | `241 245 249` | 主文字 |
| `--text-soft` | `100 116 139`(slate-500) | `148 163 184`(slate-400) | 次要文字 |

### 3.2 轴二:租户品牌 token(运行时注入,覆盖默认)
| Token | 默认 | 含义 |
|---|---|---|
| `--brand` | `79 70 229`(#4F46E5 Indigo-600) | 品牌主色 |
| `--brand-fg` | `255 255 255` | 品牌色上的前景(按亮度自动选黑/白) |
| `--tenant-bg` | `#0F172A`(Dark Slate) | 租户背景色 token |

> 切换主题时,`body` 与 `[data-skin-root]` 对 color/background/border 做 **240ms ease 过渡**,
> 避免白闪。

### 3.3 字体
- 默认 `--font-sans`:`ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`。
- 可选字体族(枚举,见 `theme.contract.ts` 的 `FontId`):
  Plus Jakarta Sans、Inter、Sora、Poppins(无衬线);Playfair Display、Lora(衬线);Archivo(超粗无衬线)。
- 通过 `next/font` 加载,映射成固定字体栈(`tokens.ts` 的 `FONT_STACK`),**绝不把原始串写进 DOM**。
- 标题(`h1/h2/h3`)在 `[data-skin-root]` 内使用 `--site-font-head`,`letter-spacing: -0.018em`。

### 3.4 Tailwind 暴露(`tailwind.config.ts`)
- 颜色工具类:`brand` / `brand-fg` / `canvas` / `surface` / `surface-2` / `border` / `text` / `text-soft`(全部 CSS 变量驱动)。
- 圆角扩展:`rounded-xl = 0.875rem`、`rounded-2xl = 1.125rem`。
- 阴影:`shadow-card = 0 1px 2px rgb(0 0 0/.04), 0 8px 24px -12px rgb(0 0 0/.25)`(后台卡片用)。
- `darkMode: "class"`。

---

## 4. Soft-Structuralism — 公开站点(`/site`)视觉层

仅作用于 `[data-skin-root]` 作用域(后台不受影响)。全部从 `--brand` + surface ramp **计算**得出,
任何品牌色在明/暗下都保持协调。租户**只能**改 `--brand`,以下是派生量(不暴露):

- **圆角阶梯**:`--site-r-sm:14px` / `--site-r-md:20px` / `--site-r-lg:28px`(可被主题 `radius` token 钳制覆盖,范围 0–28)。
- **缓动**:`--site-ease: cubic-bezier(0.32, 0.72, 0, 1)`(高级感,**禁用 linear / ease-in-out**)。
- **发丝描边**:`--site-ring: rgb(var(--text)/0.06)`、`--site-ring-brand: rgb(var(--brand)/0.12)`(取代扁平 1px 灰边)。
- **品牌色分层柔和阴影**:`--site-shadow` / `--site-shadow-lg`(暗色下降亮度、扩散更广)。
- **品牌 mesh 背景** `.site-mesh`:三处 radial-gradient 品牌色低透明度晕染,明/暗各一套。
- **卡片原语** `.site-card`:`--site-r-md` 圆角 + surface 底 + 柔和阴影 + `outline 1px ring`;`.site-lift:hover` 上浮 4px、换大阴影。
- **滚动揭示** `.site-reveal`:进入视口时 opacity 0→1、translateY 24px→0,700ms。
- **粘性头阴影**:`[data-site-header][data-scrolled="true"]` 才加阴影。
- **可调密度令牌**(主题控制台驱动,默认值保持当前观感 1:1):
  `--site-type-scale`(compact .92 / normal 1 / relaxed 1.12)、`--site-space`(tight .85 / cozy 1 / roomy 1.2)。
  text-* 工具类在 skin root 内被重写为 `em`,使字号随 scale 级联;仅大结构留白(`py-20`/`sm:py-28` 等)随 `--site-space` 缩放。
- `::selection` = 品牌色 28% 透明;后台滚动条 thin + border 色。
- 全程尊重 `prefers-reduced-motion`(关闭过渡/位移/揭示动画)。

---

## 5. 结构性布局变体 — 真源:`theme.contract.ts` + `lib/theme/layout.ts`

模板不仅换色,还能换**结构**。三段布局枚举存进 `ThemeConfig.tokens`,由 SiteShell/BlockRenderer 按值切换 DOM:

| 维度 | 枚举值 | 标签 | 默认 |
|---|---|---|---|
| `navLayout` | `left` / `center` / `split` | 导航靠左 / 居中 / 靠右 | `split` |
| `heroLayout` | `centered` / `split` / `fullbleed` / `minimal` | 居中 / 左右分栏 / 全幅图叠加 / 极简左对齐 | `centered` |
| `cardLayout` | `soft` / `bordered` / `sharp` | 柔和阴影 / 描边扁平 / 直角编辑感 | `soft` |

主题控制台(`/admin/site`)可调 token:`primary`、`bg`、`fontHead`、`fontBody`、
`typeScale`、`spacing`、`radius`、`navLayout`、`heroLayout`、`cardLayout`。

行业模板还带 **模块门控** `ModuleId`(products/quote/priceTier/customerGroup/blog/portfolio/pages/forms)
与 **推荐皮肤** `SkinId`(pro-blue/mono-ink/corp-calm/warm-trust/tech-dark/bold-studio)。
模块关闭时,前台导航入口与后台侧栏入口同时隐藏(前端隐藏 + 后端 404 双保险)。

---

## 6. 区块(Block)系统 — 页面拼装单元

### 6.1 区块库分类(`block-catalog.tsx`,Elementor 风左侧块库)
| 分类 | 区块类型 |
|---|---|
| 版式 layout | hero、carousel、imageText、cta、banner |
| 内容 content | richText、features、faq、stats、steps、bento |
| 媒体 media | gallery、video |
| 动态列表 dynamic | productGrid、blogList、contactForm |
| 口碑展示 social | testimonials、logoWall、team、pricing |

每个区块类型配一个 20×20 线性 SVG 图标字形(`stroke=currentColor`, `strokeWidth 1.6`)。

### 6.2 区块变体(`components/site/blocks/sections.tsx`)
每个区块支持多个 `variant`,变体逻辑只写一处(站点与编辑器预览共用,避免分叉)。当前已实现的变体 id 包括:
- **hero**:centered / split / fullbleed / minimal
- **features**:grid-3 / grid-2 / list-rows / alternating / stat-row
- **cta**:band / inline / boxed / split-image
- **faq**:accordion / two-column / bordered-list
- **testimonials**:cards-3 / single-quote / marquee / logo-quote
- **gallery**:grid / masonry / bento / carousel-strip
- **pricing**:single-highlight / comparison
- **stats / steps / team / logoWall** 等亦有各自变体(circles / list / vertical / stacked / overlap / image-left|right 等)

> 详见 `BLOCK-VARIANT-SYSTEM-方案.md`(变体系统设计稿)与 `CLI-EXEC-BRIEF-区块变体.md`。

### 6.3 渲染管线
- 站点端:`components/site/blocks/BlockRenderer.tsx` + `sections.tsx` + 专用区块组件
  (`BlockProductGrid` / `BlockBlogList` / `BlockContactForm` / `BlockCarousel`)。
- `types.ts` 用 narrow 帮手把松散 `Record<string,unknown>` props 收成强类型并给安全缺省。
- 编辑器端:`components/admin/blocks/`(`BlockEditor` / `BlockPreview` / `BlockPropsForm` /
  `MediaPickerInput` / `VariantThumb` / `defaults.ts`)。

---

## 7. 共享 UI 原语 — `packages/ui`(后台 chrome 主力)

CSS-变量驱动、明暗自适应。`cn()` 合并类名。

| 组件 | 关键样式 / 变体 |
|---|---|
| **Button** | 变体 `primary`(品牌底+品牌阴影+hover brighten)/`secondary`(surface-2+border)/`ghost`(text-soft→text)/`danger`(red-600);尺寸 `sm`(h-8)/`md`(h-10);`rounded-xl`;active 下移 1px;`loading` 转圈;focus ring = brand/60。 |
| **Card** | `rounded-2xl border-border bg-surface shadow-card`;`inset` 加 p-5。 |
| **Badge** | 语义色调 `neutral / brand / success(emerald) / warning(amber) / danger(red) / info(sky)`;11px、`rounded-md`、`border + bg/15 + 文字色`。用于发布状态、询价/订单生命周期。 |
| **Input** | `h-10 rounded-xl border-border bg-surface-2`;focus 时 `border-brand + ring brand/40`。 |
| **Select / Textarea / Field / Modal** | 同体系(Field 负责 label+错误,Modal 为对话框外壳)。 |

`index.ts` 统一导出;`lib/cn.ts` 为类名合并工具。

---

## 8. 信息架构 / 导航(后台)

### 8.1 Admin 侧栏(`app/admin/nav.ts`)
分组 + 角色门控 + 模块门控。角色:`OWNER > ADMIN > EDITOR > VIEWER`。
- **(独立)** 仪表盘
- **内容**:产品(子:发布新产品/产品管理/品牌/分类)、文章(子:文章发布/管理/分类)、页面、表单、媒体库、搜索优化
- **外观**:站点 & 主题、域名
- **商务**:询价订单、客户分组、买家账号、阶梯价目表
- **AI**:AI 建站、AI 助手、AI 额度
- **设置**:成员(仅 OWNER)

每项带:`href`、`label`、`icon`(线性 SVG path key,见 `ICONS`)、`minRoles`、`enabled`、可选 `children`、可选 `module`。
布局:`Sidebar` + `Topbar(title)` + `<main p-6 overflow-y-auto>`,外层 `bg-canvas`;
包裹 `AdminGuard`(鉴权)+ `OnboardingGate`(引导门)。

### 8.2 Platform 侧栏(`app/platform/nav.ts`)
角色 `SUPER_ADMIN / SALES / BILLING`,`navForRole()` 过滤。
项:用户管理、用量报表、充值申请、模板上下架、员工管理、API 配置。
图标 path key 在 `PLATFORM_ICONS`(与 admin 同绘制风格:线性、currentColor)。

> 图标体系:全部内联 SVG path,24×24 视框,`stroke=currentColor`,线性极简,无填充。
> 重设计若换图标库,需同步替换 `ICONS` / `PLATFORM_ICONS` / `block-catalog` 的 GLYPH。

---

## 9. 公开站点外壳 `SiteShell.tsx`

- 读取租户 runtime-config,经 `tokensToCssVars` 校验后把主题 token 注入 skin root 的 CSS 变量。
- 渲染:品牌名/Logo + 头部导航(后台可配 `headerNav`,按模块过滤;缺省回退 产品/博客)
  + 语言切换器(多语言 `SiteLangProvider`)+ 明暗 `ModeToggle`。
- 粘性头:哨兵 + IntersectionObserver(不挂 scroll 监听),离开顶部时玻璃头加阴影。
- 模块门控:`MODULE_ROUTES` 把 `/site/products|blog|forms|pages|portal` 路由前缀映射到模块,关模块即隐藏入口。
- 内置 `ChatWidget`(站点 AI 客服浮窗)。
- 站点端组件其余:`PostCard`、`ProductCard`、`ProductGallery`、`PublicForm`、`QuoteForm`、
  `SiteCTA`、`Reveal`(滚动揭示)、`Markdown`、`JsonLd`(SEO 结构化数据)。

B2B 买家门户外壳:`components/portal/PortalChrome.tsx` + `PortalAuthProvider.tsx`。

---

## 10. 重设计建议关注点(给 Claude Design)

1. **保持两套视觉分区**:`/site`(Soft-Structuralism,富表现)与 `/admin`+`/platform`(克制管理界面)
   不要混用。重设计可以分别给两套语言,但别让后台继承 site 的 mesh/上浮动效。
2. **令牌优先,组件次之**:所有颜色/圆角/阴影/字体都走 CSS 变量。若要改视觉,**先改 `globals.css`
   的令牌与 `tailwind.config.ts` 的映射**,大多数页面会自动跟随。
3. **明暗双轴 + 品牌单色**约束不可破:租户只控 `--brand`,其余皆派生。新增可配项需走
   `tokens.ts` / `layout.ts` 的**白名单校验**(安全:防 CSS 注入/XSS),不可把原始字符串写进 DOM。
4. **变体系统是核心卖点**:重设计区块时,务必为每个 block 的全部 `variant` 出稿(见 §6.2),
   且站点端与编辑器预览共用同一份实现(`sections.tsx`)。
5. **无障碍/动效**:沿用 `prefers-reduced-motion` 兜底与 `--site-ease`;focus ring 用品牌色。
6. **图标统一**:线性、24×24、currentColor、无填充;换库需同步三处 GLYPH/ICONS 表。
7. **多语言 + RTL 隐患**:站点支持多语言(`SiteLangProvider`),重设计排版需预留较长文案与潜在 RTL。

---

## 附录 A:设计相关文件树(精简,排除 node_modules/.next)

```
contracts/
  theme.contract.ts            # 主题/模板/布局/字体/模块 枚举真源
apps/web/
  tailwind.config.ts           # 令牌→工具类映射
  src/app/globals.css          # 设计令牌 + Soft-Structuralism 视觉层
  src/app/
    layout.tsx  page.tsx  login/page.tsx
    site/        (公开站点:layout + page + blog/products/pages/forms/portal)
    admin/       (租户后台:layout/Sidebar/Topbar/nav.ts + 18 个页面)
    platform/    (平台总控:layout + nav.ts + 6 个页面)
  src/lib/theme/
    tokens.ts                  # token→CSSvar 白名单校验(色/字体/字号/间距/圆角)
    layout.ts                  # nav/hero/card 结构变体解析
    ColorModeProvider.tsx      # 明暗模式 provider
  src/components/
    site/        (SiteShell, ChatWidget, PostCard, ProductCard, ProductGallery,
                  PublicForm, QuoteForm, SiteCTA, Reveal, Markdown, JsonLd,
                  blocks/ = BlockRenderer + sections.tsx + 专用区块 + types.ts)
    admin/       (PageHeader, SeoPanel, ThemeConsoleCard, Toast, RichTextArea,
                  TranslationEditor, NavEditorCard, RoleGate, ...,
                  blocks/ = BlockEditor/BlockPreview/BlockPropsForm/VariantThumb/
                  block-catalog.tsx/defaults.ts, products/ = ProductImagesInput/Preview)
    portal/      (PortalChrome, PortalAuthProvider, status.ts)
    ModeToggle.tsx  SitePreview.tsx
packages/ui/
  components/   Button Card Badge Input Select Textarea Field Modal
  lib/cn.ts  index.ts
```

## 附录 B:历史设计/规格文档(项目根)

| 文件 | 内容 |
|---|---|
| `UI-DESIGN-SPEC-给CLI.md` | 既有 UI 设计规格(给 CLI 执行) |
| `BLOCK-VARIANT-SYSTEM-方案.md` | 区块变体系统设计稿 |
| `CLI-EXEC-BRIEF-UI.md` / `CLI-EXEC-BRIEF-区块变体.md` / `CLI-EXEC-BRIEF-行业模板*.md` | 各执行简报 |
| `行业模板-4种-方案.md` | 4 种行业模板方案 |
| `AI-功能建设意见.md` / `RESEARCH-AI-CMS-竞品调研与建议.md` | AI 功能与竞品调研 |
| `REVIEW.md` / `PROGRESS.md` | 评审记录 / 12 项任务进度 |
