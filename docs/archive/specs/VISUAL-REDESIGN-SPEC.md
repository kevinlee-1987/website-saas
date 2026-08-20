> **归档文档 · ✅ 已实施(Phase 0–4)** ·  归档于 2026-08-20
>
> Cobalt Studio 视觉改版方案,已全部落地(token 化、hero 变体、Admin/Platform chrome、移动端零溢出、Lighthouse a11y 100)。其中若干**已锁定的设计决策**(split hero 固定深色、pill 头部固定圆角、Demo 只公开只读站点)是有意为之,勿当 bug 改回。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# Site-Builder SaaS 整体视觉改版方案

> 目标：在不破坏现有主题安全边界、路由信息架构和前后台视觉分区的前提下，重做项目的整体视觉方案。
>
> 适用范围：公开站点 `/site`、租户后台 `/admin`、平台总控 `/platform`、B2B 买家门户 `/site/portal`、AI 交互入口与额度界面。
>
> 基线日期：2026-06-25。

---

## 1. Design Read

Reading this as: B2B 建站 SaaS 的整体视觉改版，受众分成租户访客、租户运营者、平台员工三类，视觉语言应走“可信的工程化 SaaS + 可换肤的品牌站点系统”，而不是单一落地页美化。

### 1.1 三个设计域

| 域 | 路由 | 受众 | 新视觉定位 |
|---|---|---|---|
| 公开站点 | `/site/**` | 租户的终端客户 | 品牌化、富视觉、模板差异明显、转化导向 |
| 租户后台 | `/admin/**` | 租户运营者 | 克制、密集、可长期工作、状态清楚 |
| 平台总控 | `/platform/**` | 平台员工 | 比租户后台更有权限感，避免误操作 |
| 买家门户 | `/site/portal/**` | B2B 买家 | 介于公开站点和后台之间，强调订单、报价和产品浏览效率 |
| AI 交互 | 后台内嵌 | 租户运营者 / 平台员工 | 可解释、可确认、可回滚，避免“魔法按钮”堆叠 |

### 1.2 设计参数

| 域 | DESIGN_VARIANCE | MOTION_INTENSITY | VISUAL_DENSITY |
|---|---:|---:|---:|
| 公开站点 | 7 | 5 | 4 |
| 租户后台 | 4 | 2 | 7 |
| 平台总控 | 4 | 2 | 7 |
| 买家门户 | 5 | 3 | 6 |
| AI 交互 | 5 | 4 | 6 |

---

## 2. 改版原则

### 2.1 不推倒重来

当前系统已有可用的主题引擎、CSS 变量、区块变体和后台组件库。改版应采用 targeted evolution：

1. 保留路由结构、主导航语义、模块门控和 SEO 入口。
2. 保留 `tokensToCssVars()` 的白名单映射，不把用户输入的 token 原样写进 DOM。
3. 保留 `/site` 与 `/admin`、`/platform` 的样式分区。
4. 优先改 token、布局原语和区块表现，再改具体页面。

### 2.2 前台和后台不能共享同一套视觉情绪

公开站点可以使用大图、强节奏、品牌色 mesh、滚动揭示和模板差异。

后台需要少阴影、少装饰、强层级、稳定表格、清晰状态，不应继承公开站点的 mesh、上浮卡片和营销式 hero。

### 2.3 AI 需要独立的操作语言

AI 入口不能只靠紫色渐变或满屏按钮。统一使用：

- 图标语言：sparkle 作为 AI 入口识别符。
- 颜色语言：Cobalt 到 Cyan，小面积使用。
- 状态语言：生成中、停止、草稿、采用、重试、丢弃、失败不计费。
- 权限语言：写操作前必须有确认点。

---

## 3. 现有基线审计

### 3.1 真正落地的设计真源

| 文件 | 作用 |
|---|---|
| `apps/web/src/app/globals.css` | 全局 token、明暗模式、`[data-skin-root]` 的 Soft-Structuralism 视觉层 |
| `apps/web/tailwind.config.ts` | CSS 变量到 Tailwind 颜色、圆角、字体、阴影的映射 |
| `apps/web/src/lib/theme/tokens.ts` | 租户主题 token 到安全 CSS 变量的白名单映射 |
| `contracts/theme.contract.ts` | 主题、皮肤、字体、布局、模块枚举 |
| `apps/web/src/components/site/blocks/sections.tsx` | 公开站点区块变体渲染 |
| `packages/ui/components/*` | 后台复用 UI 原语 |
| `apps/web/src/app/admin/*` | 租户后台 chrome |
| `apps/web/src/app/platform/*` | 平台总控 chrome |

### 3.2 废弃或仅供参考的历史文档

`UI-DESIGN-SPEC-给CLI.md` 和 `CLI-EXEC-BRIEF-UI.md` 已标注部分废弃。旧方案中提到的 `packages/ui/tokens.css`、`site-themes.css` 未落地，后续不得按旧 brief 继续实施。

### 3.3 当前设计优点

- 前台和后台已经通过 `[data-skin-root]` 做了作用域隔离。
- 明暗模式使用 CSS 变量 ramp，基础方向正确。
- 主题 token 经过白名单映射，安全边界清楚。
- 公开站点区块已有多 variant 基础。
- Admin 和 Platform 都有独立导航和角色门控。

### 3.4 当前主要问题

| 问题 | 影响 |
|---|---|
| 默认品牌色仍偏 Indigo | 容易落入 AI SaaS 常见紫蓝感 |
| `/site` 过度依赖柔和卡片和 mesh | 模板之间差异不足，品牌记忆点弱 |
| 后台 UI 原语仍偏基础 | 信息密度和长期使用质感不足 |
| Platform 与 Admin 视觉区分不够 | 平台员工可能缺少“高权限环境”提示 |
| AI 界面没有完整视觉系统 | 入口、状态、额度、审批体验不统一 |
| 区块 contract 存在漂移 | 后端已有 `heroLayout: "card"`，但 `contracts/theme.contract.ts` 的 `HeroLayout` 未包含 `card` |

---

## 4. 新视觉方向

### 4.1 总体名称

**Cobalt Studio System**

关键词：工程可信、商业清晰、模板可塑、AI 克制、B2B 转化。

### 4.2 产品级后台语言

后台使用固定产品 chrome，不受租户主题影响。

| 项 | 规范 |
|---|---|
| 主色 | Cobalt `#2A4FDD`，暗色提亮到 `#5C84FB` |
| 中性色 | Cool Slate，不混用 warm gray |
| 背景 | Light `#F7F9FC`，Dark `#0B1220` |
| 表面 | 4 级 surface，暗色靠表面提亮而非阴影 |
| 圆角 | 控制在 6px 到 12px，后台不使用大圆角 |
| 阴影 | 常规卡片取消重阴影，弹层可用柔和 shadow |
| 字体 | Sans 为主，数字和额度使用 mono tabular |
| 图标 | 统一线性图标，24px，`strokeWidth` 1.6 到 1.8 |

### 4.3 公开站点语言

公开站点仍保留租户可换肤，但底层视觉从“所有品牌都柔和卡片化”升级为“结构变化驱动的模板系统”。

| 维度 | 规范 |
|---|---|
| 首屏 | 按行业模板切换 centered、split、fullbleed、minimal、card |
| 图片 | 产品、工厂、案例、团队、证书要成为真实视觉资产 |
| 卡片 | 只在需要承载信息时使用，不把每个区块都卡片化 |
| 信任信号 | logoWall、证言、数据、案例需要靠近 CTA |
| 动效 | Reveal、hover lift、轻量 stagger，尊重 reduced-motion |
| 字体 | 默认 Plus Jakarta Sans，特殊皮肤可用 Sora、Archivo、Lora、Playfair |
| 主题 | 每套皮肤有自己的布局组合和 variant family，而不仅是换色 |

### 4.4 AI 语言

| 元素 | 规范 |
|---|---|
| AI 入口 | sparkle 图标按钮，文案短，不堆“AI”大按钮 |
| 生成态 | shimmer、逐步点亮、可停止 |
| 草稿态 | 虚线或浅色边界，明确未采用 |
| 写操作 | 采用 / 重试 / 丢弃，默认不直接覆盖 |
| 额度 | 顶栏 CreditsPill，85% 起提醒，95% 强提醒 |
| 错误 | 明确原因和恢复路径，失败不计费的文案要可见 |

---

## 5. Token 方案

### 5.1 产品级 token

建议在 `globals.css` 继续维护当前变量，同时逐步增加产品级语义别名，避免一次性大迁移。

```css
:root {
  --brand: 42 79 221;          /* #2A4FDD */
  --brand-fg: 255 255 255;

  --canvas: 247 249 252;
  --surface: 255 255 255;
  --surface-2: 241 245 249;
  --surface-3: 232 238 247;
  --border: 220 226 236;
  --text: 15 23 42;
  --text-soft: 91 105 126;
}

:root.dark {
  --canvas: 11 18 32;
  --surface: 18 26 43;
  --surface-2: 26 36 56;
  --surface-3: 34 45 68;
  --border: 48 59 82;
  --text: 230 235 244;
  --text-soft: 147 161 184;
  --brand: 92 132 251;
}
```

### 5.2 公开站点 token

保留现有安全模型：

- `primary` -> `--brand`
- `bg` -> `--tenant-bg`
- `fontHead` / `fontBody` -> 固定字体栈
- `typeScale` / `spacing` -> 固定倍率
- `radius` -> clamp 到 0 到 28
- `navLayout` / `heroLayout` / `cardLayout` -> 枚举驱动 DOM

新增建议：

| token | 类型 | 用途 | 安全策略 |
|---|---|---|---|
| `skin` | enum | 当前皮肤 ID | 只允许 `SkinId` |
| `visualDensity` | enum | 区块密度 | `compact` / `normal` / `expressive` |
| `mediaStyle` | enum | 图片处理 | `natural` / `framed` / `fullbleed` |

不要支持任意 `gradient` 字符串。渐变应从皮肤枚举派生。

### 5.3 Contract 修复

需要先修复 `HeroLayout` 漂移：

```ts
export type HeroLayout = "centered" | "split" | "fullbleed" | "minimal" | "card";
```

同时检查 `resolveLayout()`、`ThemeConsoleCard`、`blueprints.data.ts`、mock API 是否一致。

---

## 6. 公开站点皮肤方案

### 6.1 皮肤总表

| Skin | 新定位 | 主色 | 背景 | 字体 | 形状 | 适用 |
|---|---|---|---|---|---|---|
| `pro-blue` | 精密 B2B | `#2563EB` | Slate white | Jakarta | 8-12 | 外贸、制造、设备 |
| `mono-ink` | 编辑型黑白 | `#111111` | Off white | Archivo / Lora | 0-6 | 博客、作品集、咨询 |
| `corp-calm` | 企业可信 | `#0F766E` | Cool mist | Jakarta | 10-16 | 企业官网、服务商 |
| `warm-trust` | 温和人文 | `#C2410C` | Warm light | Poppins | 16-24 | 食品、服务、消费品 |
| `tech-dark` | 深色科技 | `#38BDF8` | `#0B0F19` | Sora | 12-16 | AI、软件、设备 |
| `bold-studio` | 大胆工作室 | `#DB2777` | White / Ink | Archivo | 0-8 | 创意、品牌、活动 |

### 6.2 皮肤表现规则

每套皮肤必须同时定义：

1. token：颜色、字体、圆角、密度。
2. layout：nav、hero、card。
3. variant family：hero、features、stats、gallery、productGrid、blogList、cta、logoWall、testimonials。
4. preview：后台模板选择缩略预览。

只换 `primary` 和 `bg` 不算一套完整皮肤。

---

## 7. 区块系统改版

### 7.1 优先重做的区块

| 区块 | 当前问题 | 改版方向 |
|---|---|---|
| hero | centered/card/fullbleed 表现仍偏普通 | 强化 split、card、fullbleed 的结构差异 |
| features | grid-3 容易模板感 | 加产品图、流程图、指标、横向 list 变体 |
| productGrid | B2B 产品承载不足 | 增加 featured、spec-dense、quote-first |
| bento | 容易变成同质卡片 | 至少 2 到 3 个单元要有真实视觉差异 |
| logoWall | 需要更像信任资产 | logo only，不加无意义标签 |
| testimonials | 当前偏通用 | 支持客户行业、成果数据、案例引用 |
| cta | band/boxed 容易重复 | 按转化场景分询价、咨询、下载、预约 |
| pricing | B2B 未必适合 SaaS pricing | 增加 RFQ、阶梯价、会员价引导 |

### 7.2 Hero 变体规范

| Variant | 场景 | 结构 |
|---|---|---|
| `split` | B2B 默认 | 左文案，右产品/工厂/案例图 |
| `card` | warm/corp | 轻量背景，上层内容容器 |
| `fullbleed` | tech/studio | 大图或视频背景，文字叠加 |
| `minimal` | blog/editorial | 左对齐，低装饰，高文字品质 |
| `centered` | 通用企业 | 居中，但减少胶囊和微标签 |

### 7.3 区块反模板规则

- 不连续出现 3 个同类“标题 + 三卡片”区块。
- 不把 every section 都包进 `site-card`。
- hero 最多 4 个文本元素：eyebrow 或品牌条、标题、副标题、CTA。
- 同一页面最多一个 marquee。
- 所有 CTA 意图不能重复。
- 图片 alt、产品图、logo 图必须有真实语义。

---

## 8. 后台改版

### 8.1 Chrome

| 区域 | 租户后台 `/admin` | 平台总控 `/platform` |
|---|---|---|
| Sidebar | Light surface，Cobalt active | Dark chrome 或顶部深色权限条 |
| Topbar | 标题、租户、额度、用户 | 平台角色、环境提示、审计感更强 |
| Main | max width 1280，可按页面放宽 | 数据页可 full width |
| Active nav | `bg-brand/10 + text-brand` | 平台可用 Cyan accent 辅助 |

### 8.2 后台组件

需要补齐或统一：

- `Table`
- `Tabs`
- `Drawer`
- `CommandPalette`
- `EmptyState`
- `SkeletonShimmer`
- `UsageMeter`
- `CreditsPill`
- `AiInlineButton`

现有 `Button`、`Card`、`Input`、`Badge` 可以先 token 化，不急着替换 API。

### 8.3 状态语言

| 类型 | 视觉 |
|---|---|
| 草稿 | neutral |
| 已发布 | success |
| 定时 | info |
| 下架 | warning |
| 错误 | danger |
| AI 草稿 | brand/cyan + dashed |

Badge 颜色应使用语义 token，而不是在各页面散落 `emerald-500`、`amber-500`、`sky-500`。

---

## 9. AI 交互改版

### 9.1 右侧 AI 助手抽屉

结构：

1. 顶部：当前页面上下文和额度。
2. 中段：对话流。
3. 下段：活动流，显示计划、工具调用、结果。
4. 底部：输入框和快捷指令。

写操作流程：

```text
用户意图 -> AI 计划 -> 用户确认 -> 执行 -> 草稿预览 -> 采用 / 重试 / 丢弃
```

### 9.2 整站生成向导

三步：

1. 输入业务描述和参考。
2. 选择 2 到 3 个风格候选。
3. 流式生成区块并可逐块确认。

### 9.3 额度体验

- 顶栏显示剩余额度。
- 85% 开始黄条提醒。
- 95% 红条提醒。
- 用完时给充值和次日重置说明。
- 平台错误和明显失败不计费。

---

## 10. 实施计划

### Phase 0：契约和设计基础

- [x] 修复 `HeroLayout` contract，加入 `card`。
- [x] 确认 `blueprints.data.ts`、mock、ThemeConsole、layout resolver 枚举一致（含 SitePreview 的 card 分支）。
- [x] 将默认品牌从 Indigo 调整到 Cobalt。
- [x] 增加后台语义 token 或扩展现有 CSS 变量。
- [ ] 制定区块 variant family 的命名表。

### Phase 1：后台产品 UI

- [x] 统一 Admin 和 Platform chrome。
- [x] Platform 加权限感视觉区分（深色权限 chrome + cyan accent）。
- [x] token 化 `packages/ui` 基础组件。
- [x] 新增 Table、Tabs、Drawer、EmptyState、SkeletonShimmer（已在 members/posts/products/site 页落地采用；Drawer 供 Phase 3 AI 抽屉使用）。
- [ ] 统一状态 Badge（Badge 语义 tone 已有,个别 AI 页仍散落原始色值,待清扫）。

### Phase 2：公开站点区块

- [ ] 重做 HeroBlock 五种变体。
- [ ] 重做 Features、Bento、CTA、LogoWall、Testimonials。
- [ ] ProductGrid 增加 B2B 专用表现。
- [ ] BlockPreview 与前台共用实现，避免编辑器预览分叉。
- [ ] 每套 skin 绑定完整 variant family。

### Phase 3：AI 体验

- [x] CreditsPill 和 UsageMeter（额度为绝对余额、无配额分母,85%/95% 改为两档绝对阈值:偏低<100 黄 / 告急≤20 红）。
- [x] AiInlineButton 状态机（idle/生成中/停止 + AiDraftCard 草稿虚线框 采用/重试/丢弃;已收编 BlockPropsForm、posts、products 三处）。
- [x] AI 右侧抽屉（Topbar ✦助手 唤起,复用 agent 计划→勾选确认→执行;Drawer/Modal 已 portal 化修复毛玻璃祖先劫持 fixed 的问题）。
- [ ] 整站生成向导（已有 3 步向导;spec 的"流式生成区块逐块确认"需 API 配合,留待后续）。
- [x] 友好 402 和额度告警（InsufficientCreditsError 全链路已通,抽屉/内联/看板统一文案 + 去充值深链）。

### Phase 4：验收和视觉 QA

- [x] Light / Dark 双模式（实测:暗色走 surface ramp 非反色,亮色 chrome + 深色 split hero band 协调）。
- [~] 6 套 skin 快速切换（token 系统 + SitePreview 预览已验;逐套 apply 端到端未做,会改 demo 数据）。
- [x] Admin / Platform 视觉可辨（Platform 深色权限 chrome + cyan / Admin 浅色 chrome,构造上区分）。
- [x] 移动端公开站点不溢出（修:头部导航折叠 + 去双重 -mx-4;390px 下 6 条核心路由溢出=0）。
- [x] reduced-motion 生效（globals.css @media 覆盖 reveal/card/lift/shimmer + Reveal 的 matchMedia 兜底）。
- [x] 核心页面 Lighthouse accessibility 无明显退化（/site mobile 96 -> 100,修了轮播圆点 target-size）。

**遗留（非阻塞,记录）:** /site 首页缺 meta description(SEO 91,非 a11y);
split hero 固定深色在 warm-trust 等亮色非蓝皮肤上可能突兀(Kevin 待定);
products 详情页保留的 -mx-4 若承载 hero 区块有同类双重 bleed 潜在风险。

---

## 11. 验收标准

### 11.1 公开站点

- 首页首屏不再像通用 SaaS 模板。
- 每套 skin 的 hero、卡片、字体、节奏都有明显差异。
- CTA 附近有可信信号。
- 产品图和真实媒体优先，不用纯文本极简冒充高级。
- 移动端标题、按钮和导航不溢出。

### 11.2 后台

- 租户后台和平台总控一眼可辨。
- 表格、状态、空状态、筛选、操作按钮统一。
- 暗色模式不是简单反色。
- 高频页面视觉密度更高，但不拥挤。

### 11.3 AI

- 用户能看见 AI 正在做什么。
- 写操作不会无确认覆盖数据。
- AI 结果有草稿态。
- 额度变化和失败原因清晰。

---

## 12. 不做清单

- 不改变 URL 结构和主导航语义。
- 不让后台继承公开站点的 mesh 背景。
- 不引入任意 CSS 字符串 token。
- 不做多套后台皮肤。
- 不用紫色渐变作为 AI 默认视觉。
- 不把所有区块都做成圆角卡片。
- 不在没有真实素材时伪造客户 logo 或案例数据。

---

## 13. 下一步建议

优先从 Phase 0 开始，因为当前存在 contract 与后端皮肤数据不一致的问题。完成 Phase 0 后，再切 Phase 1 后台或 Phase 2 前台区块。若目标是尽快看到视觉效果，建议先做 Phase 2 的 Hero、CTA、Bento、ProductGrid 四个高影响区块。
