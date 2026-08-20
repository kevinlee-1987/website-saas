> **归档文档 · ⛔ 已废弃** ·  归档于 2026-08-20
>
> 同 `briefs/CLI-EXEC-BRIEF-UI.md`:这套 `--ui-*` / `--site-*` 设计语言**未落地**,按它改会与现有视觉系统冲突。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

> ⚠️ **部分废弃(2026-06)。** 本规范里的 `packages/ui/tokens.css`(Cobalt `--ui-*`)+ 五套 `site-themes.css`(`--site-*`)+ §8 后台组件重构 / 新 AI 组件清单**未按此落地**;`tokens.css`、`site-themes.css` 已作为死文件删除。
> 前台对外站点的高级感升级实际在 `apps/web/src/app/globals.css` 的 `[data-skin-root]` + `SiteShell` + `BlockRenderer` 完成(品牌色派生)。后台仍为现有 `packages/ui` 组件。本文留作设计调研/方向参考。

# UI 设计方案（交给 CLI 实施）

> 目标：为 Site-Builder SaaS 制定一套**全新设计语言**，覆盖三个界面层——① 后台管理（平台总控 + 租户子后台）② AI 交互 ③ 租户对外站点主题体系。
> 本文是给 CLI 多 agent 的**可落地实施规范**：含具体 design token 数值、组件规范、布局规范、主题契约、以及分批执行清单。
> 技术栈锚定：Next.js 14 App Router + Tailwind + `packages/ui` 自有组件库 + 主题引擎（runtime-config 按子域名返回 tokens）。基于 2025–2026 竞品视觉调研（Linear / Vercel Geist / Stripe / Shopify Polaris / shadcn / Wix / Squarespace / Framer + v0 / Sidekick / Notion AI）。

---

## 0. 三条最重要的决策（先读这个）

1. **产品 chrome（后台 + AI 界面）= 一套固定设计系统，绝不被租户主题影响；只有"租户对外站点"才可换肤。** 这是必须先厘清的边界——你现在 runtime-config 的 tokens 是给"对外站点"的，后台/AI 界面应走 `packages/ui` 里写死的产品级 token，两套互不污染。

2. **品牌主色从 Indigo `#4F46E5` 换成 Cobalt（钴蓝）`#2A4FDD` 系。** 原因：调研明确指出 `indigo-500` 紫蓝渐变已是"AI slop（AI 泔水）/紫色监狱"的识别特征——AI 生成站点千篇一律的紫，正在被设计圈嘲笑。你既然做"AI 建站"，更要主动避开这个观感。Cobalt 更"工程可信"、更 B2B，且与一众 AI 产品拉开距离。**AI 触点的渐变用 蓝→青(cyan) 而非紫**，同样为避雷。

3. **设计气质 = Linear/Vercel 的克制工程感（subtle 边框、暖中性灰、单一主色、紧凑密度、token 工程化）+ Polaris 的友好（略大圆角、清晰语义色、可访问性），做到"专业但不冷、密集但不挤"。** 这是 2025–2026 B2B 后台的高级共识。

---

## 1. 设计原则（所有界面共享）

- **Token 驱动，组件零硬编码颜色。** 所有颜色/间距/圆角走 CSS 变量语义 token（`--bg`、`--fg`、`--primary`、`--border`…），组件只引用语义名。`:root` + `.dark` 双套值。
- **4px 基准 / 8px 主栅格。** 行高也对齐 4px 倍数。
- **中性灰为底，单一主色只出现在交互与数据上。** 不用纯黑 `#000` / 纯白 `#fff`。
- **1px subtle 边框 + 低对比分隔线，取代重阴影。** 暗色用"更亮表面叠加"表达层级。
- **数据密度优先但留呼吸感。** 单屏核心元素 5–9 个。
- **动效服务于反馈，不炫技。** 150–250ms ease，全程支持 `prefers-reduced-motion`。
- **可访问性是信任信号。** 正文对比度默认 WCAG AA（≥4.5:1），focus ring 永远可见。

---

## 2. 核心 Design Tokens（产品级 · 写进 `packages/ui`）

> 以 hex 为权威值（与你 runtime-config 现有的 hex 白名单一致，迁移成本最低）。OKLCH 作为可选升级方向（2025 shadcn v4 已转 OKLCH，色域更广、暗色更准）见 §7。

### 2.1 中性色阶（Cool Slate，11 级）

```
--neutral-0:   #FFFFFF
--neutral-50:  #F8FAFC
--neutral-100: #F1F5F9
--neutral-200: #E2E8F0   /* 边框/分隔线主力 */
--neutral-300: #CBD5E1
--neutral-400: #94A3B8   /* 占位符/禁用文字 */
--neutral-500: #64748B   /* 次要文字 */
--neutral-600: #475569
--neutral-700: #334155
--neutral-800: #1E293B
--neutral-900: #0F172A   /* 正文/标题 */
--neutral-950: #020617
```

### 2.2 品牌主色（Cobalt，base = 600）

```
--brand-50:  #EEF3FF
--brand-100: #D9E4FF
--brand-200: #B6CBFF
--brand-300: #8AAAFF
--brand-400: #5C84FB
--brand-500: #3A63F0
--brand-600: #2A4FDD   /* ← 主色：实心按钮/链接/选中/focus ring */
--brand-700: #2240B4
--brand-800: #1E368C
--brand-900: #1B2F6E
```

### 2.3 语义色（每色含 fg / bg / border 三档）

```
/* success */  --success-fg:#15803D  --success-bg:#DCFCE7  --success-border:#86EFAC
/* warning */  --warning-fg:#B45309  --warning-bg:#FEF3C7  --warning-border:#FCD34D
/* danger  */  --danger-fg: #B91C1C  --danger-bg: #FEE2E2  --danger-border: #FCA5A5
/* info    */  --info-fg:   #0E7490  --info-bg:   #CFFAFE  --info-border:   #67E8F9   /* cyan，刻意区别于品牌蓝 */
```

### 2.4 语义别名（组件只用这一层，对齐 shadcn 命名）

```
--bg:        var(--neutral-0)     /* 页面底 */
--bg-subtle: var(--neutral-50)    /* 次级面板底 */
--surface:   var(--neutral-0)     /* 卡片 */
--fg:        var(--neutral-900)   /* 正文 */
--fg-muted:  var(--neutral-500)   /* 次要文字 */
--border:    var(--neutral-200)
--input:     var(--neutral-300)
--ring:      var(--brand-600)     /* focus ring */
--primary:        var(--brand-600)
--primary-fg:     #FFFFFF
--primary-hover:  var(--brand-700)
```

### 2.5 暗色模式（`.dark` 覆盖：四级表面，不反色）

```
--bg:        #0B1220   /* base */
--bg-subtle: #0E1626
--surface:   #121A2B   /* card */
--surface-2: #1A2438   /* elevated/hover */
--overlay:   #222D44   /* popover/modal */
--fg:        #E6EBF4
--fg-muted:  #93A1B8
--border:    rgba(255,255,255,0.08)
--input:     rgba(255,255,255,0.14)
--primary:        #5C84FB   /* 暗色下提亮一档保证对比 */
--primary-hover:  #8AAAFF
--ring:           #5C84FB
/* 暗色语义色统一降饱和提亮：fg 用 -300/-400 档，bg 用 10–15% 透明同色 */
```

### 2.6 排版

```
--font-sans: "Inter var", Inter, system-ui, "PingFang SC", "Microsoft YaHei", sans-serif;
--font-mono: "Geist Mono", "JetBrains Mono", ui-monospace, monospace;  /* 数字/ID/credits，开 tabular-nums */

字号阶梯(px)：12 / 13 / 14(正文默认) / 16 / 18 / 20 / 24 / 30 / 36
字重：400(正文) / 500(强调正文·按钮) / 600(小标题) / 700(标题)
行高：紧凑 1.2(标题) / 常规 1.5(正文)，均对齐 4px 倍数
后台正文基准 = 14px / 500；表格数字列用 --font-mono + tabular-nums + 右对齐
```

### 2.7 间距 / 圆角 / 阴影 / 动效

```
间距：4px 基准（Tailwind 默认）。容器 padding 16/24；卡片内 16/20；section 间距 32–48
圆角：--radius-sm 4(徽章) / --radius-md 6(按钮·输入) / --radius-lg 8(卡片·弹层) / --radius-xl 12(大卡/模态)
阴影：克制。--shadow-sm: 0 1px 2px rgba(15,23,42,.06)；--shadow-md(弹层): 0 8px 24px rgba(15,23,42,.12)
       暗色下弹层不用阴影，用 --surface-2/--overlay 提亮 + 1px 亮边
动效：--ease: cubic-bezier(.2,.8,.2,1)；时长 150(hover)/200(展开)/250(抽屉)。@media (prefers-reduced-motion) 全部关闭
```

---

## 3. 后台管理界面规范

### 3.1 整体布局

- **侧边栏** 宽 248px（折叠 64px，仅图标）。背景 `--bg-subtle`，右侧 1px `--border`。分组：仪表盘 / 内容（页面·文章·导航·表单·媒体）/ 商店（产品·分类·询价订单）/ SEO / AI / 设置（成员·域名·主题）。二级项可折叠。**按角色门控**（沿用你现有 nav 角色逻辑）。
- **顶栏** 高 56px：左=面包屑/页面标题，右=`✦ credits pill` + 全局搜索(cmd+K) + light/dark 切换 + 用户菜单。
- **主区** 最大宽 1200–1280px 居中，padding 24/32；卡片化分区，CSS Grid。

### 3.2 平台总控 vs 租户子后台的视觉区分（关键）

两层后台要**一眼可辨身处哪一层**，避免误操作：

- **租户子后台**：标准 Cobalt 主色 + 亮色为默认。
- **平台总控**：顶栏加一条 **深色 chrome 条（`--neutral-900` 底）** + 左上角"平台运营"徽标 + 一个区别色点缀（建议 `--info` 青色作平台层标识）。SALES/BILLING/SUPER_ADMIN 角色在顶栏显示角色徽章。这样平台层和租户层在视觉上立刻分流。

### 3.3 组件规范（`packages/ui`）

| 组件 | 规范 |
|---|---|
| **Button** | 4 态：primary(实心 `--primary`/白字) · secondary(1px `--input` 边框/`--fg`) · ghost(无边框/hover `--bg-subtle`) · danger(`--danger-fg`)。高度 sm32/md36/lg40；圆角 6;字重 500;focus 2px `--ring` offset2。loading 态左侧 spinner + 文案不跳动 |
| **Input/Select/Textarea** | 高 36（textarea 自适应）;1px `--input`;聚焦 border→`--ring` + 2px ring;占位 `--neutral-400`;错误态 border `--danger-border` + 下方红字 |
| **Table** | 默认行高 48（提供"紧凑 40"开关）;**仅水平分隔线 `--border`**，无竖线无斑马纹;表头 `--bg-subtle` + `--fg-muted` 13px 600;hover 行 `--bg-subtle`;首列可加粗/带缩略图;数字列 mono+tabular+右对齐;行尾操作用 ghost 图标按钮 |
| **Card** | `--surface` + 1px `--border` + radius-lg;暗色用 `--surface` 不加阴影;标题区 16px 600 + 下 1px 分隔 |
| **Badge/Tag** | 浅底+同色深字（语义色 bg+fg 组合）;radius-sm;12px 500;状态机用：草稿=neutral · 定时=info · 已发布=success · 下架=warning · 归档=neutral |
| **Modal/Drawer** | 居中 modal 最大宽 520/640，radius-xl，`--overlay` 遮罩 rgba(2,6,23,.5);抽屉右侧滑入 250ms;ESC/点遮罩关闭 |
| **Tabs** | 下划线式，激活项 `--primary` 2px 下边;非激活 `--fg-muted` |
| **Toast** | 右上/右下;语义色左边条;自动消失 4s;含撤销操作时延长 |
| **空状态** | 居中插画/图标 + 一句引导 + 主 CTA;贯穿"建产品/写文章/建表单"等首次场景 |

### 3.4 发布状态机的视觉语言（统一到所有内容类型）

Post / Product / Page 共用一套状态徽章 + 操作按钮配色（见上表 Badge）。状态切换按钮只显示**合法跃迁**（沿用你后端状态机），非法跃迁置灰。定时发布显示倒计时/目标时间。

---

## 4. AI 交互界面规范

> 总纲（来自调研的七条铁律）：① 对话流 ≠ 活动流 ② 人在回路·写操作前留批准点 ③ 流式用骨架屏 shimmer 不用 spinner ④ AI 产物先"待确认草稿态" ⑤ AI 命令走隔离入口 ⑥ 额度在 85–90% 提前提醒 + 宽限区 + 友好 402 ⑦ 留 sparkle、弃套路紫、渐变克制。

### 4.1 AI 助手（后台智能助手 / 整站微调 Agent）

- **形态 = 右侧抽屉**（宽 400px），**不遮挡侧边栏**（对标 Sidekick 2025 全屏不挡导航）。开启时主区收窄而非被盖。
- **对话流与活动流分离**：抽屉上半=对话气泡（用户设目标），下半/内联卡片=**"活动面板"**展示 AI 正在执行的步骤（计划可见 → 工具调用披露 → 多步进度 → 结果/错误恢复）。
- **每个写操作前留"批准/取消"按钮**，可回滚；AI 复用你已有 Service 执行 CRUD（你 `generate-site` 已具雏形）。
- 配 **cmd+K 命令面板**作指令式加速入口（"生成一节关于…/翻译本页/优化这段"）。

### 4.2 整站生成 = 全屏向导（升级你现有 generate-site）

三步：**① Prompt 输入**（业务描述，支持贴参考网址）→ **② 流式生成**：左侧"已生成区块清单"逐项点亮（hero→关于→产品→文章→联系），右侧预览随之逐块淡入（骨架→实体）→ **③ 结果页**。
- **多方案选择**（对标 Framer/店匠）：先并排给 **2–3 个风格候选卡**（缩略图 + 一句风格描述），点选再细化落地。
- 流式区用 **shimmer 骨架**（宽度递减的微光占位行），降约 40% 感知等待，绝不用转圈 spinner。

### 4.3 内嵌 AI 触点（编辑器/表单里的 生成·优化·翻译·生图）

- **入口**：字段右上角/行尾轻量 **sparkle(✦) 图标按钮**，hover 显"AI 生成 / 优化 / 翻译"。不要满屏堆"AI 按钮"，融入既有动作。
- **状态机**：`生成` →（生成中）按钮就地变 `停止` → 结果以**草稿态**（虚线框/浅底）预览 → 底部固定 **采用✓ / 重试↻ / 丢弃✕**。绝不直接覆盖用户内容。
- **翻译**：原文/译文左右对照，逐字段采用。
- **生图**：一次出 2–4 张缩略图网格供选 + 单张重生成。

### 4.4 计量 / 额度展示（把你已有的计量内核产品化）

- **顶栏 credits pill**：`✦ 1,240`（mono+tabular），hover 弹迷你看板：本期已用 / 剩余 / 重置日 + 一条进度条，**绿(安全)/黄(接近)/红(告急)** 三色。
- **用量看板页**：按功能维度拆消耗（整站/内容/SEO/翻译/生图/客服），环形或柱状 + 历史趋势 + topFeature。复用你 `usage-summary` / `ai-report` 端点。
- **分级告警**：到 **85–90%** 即黄条提示升级（不是等撞上限，转化率 3–5 倍）；95% 红条 + CTA。
- **友好 402**：余额耗尽**不弹"你没钱了"**，而是半阻断卡片——"本期 AI 额度已用完，[充值加油包] 或 明日重置"，并给**宽限**（如再生成 1 次）。告警文案多版本轮换防"提示失明"。
- **失败不计费**：平台 bug / 明显错误结果不扣额度（避免 Hostinger Horizons 被骂的"犯错也扣分"）。

### 4.5 访客端 AI 询价聊天挂件

- 右下角圆形气泡 → 展开 360px 卡片窗口（可选受控玻璃拟态，但保证文字对比度）。
- **主动询价钩子**：访客滚到产品页弹"需要报价吗？"+ 快捷回复按钮（获取报价 / 产品咨询 / 起订量）。
- AI 答复用**卡片**承载（产品卡、报价表），留显眼"转人工/留资"出口，把对话沉淀成询盘线索。

### 4.6 AI 视觉符号语言

保留 **sparkle(✦)** 作 AI 入口符号（认知成本最低）；**渐变只用品牌 蓝→青(`--brand-600`→`--info-fg`)**，小面积点缀于 AI 按钮/状态，**严禁整页紫渐变**；生成时 sparkle 轻脉冲、结果淡入，遵循 reduced-motion。

---

## 5. 公开站点主题体系（租户可换肤）

### 5.1 架构：共享底座 + 可换 token

- **共享结构底座**（所有皮肤共用，不随主题变）：大留白（section 垂直 96–160px）、Bento 卡片网格、全宽大图、克制微动效（150–300ms）、WCAG AA 对比度、变量字体、**B2B 信任信号固定 section**（Logo 墙 / 证言 / 案例 / RFQ 询盘表单——这是 B2B 视觉刚需，作模板固定位而非可选装饰；每个主 CTA 视野内都要有一个信任信号）。
- **可换 token（皮肤只切这几组）**：主色 / 中性色板 / 字体对 / 圆角 / 渐变。
- **token 契约**：扩展你 runtime-config 返回的 token 集，新增 `font`（字体对枚举）、`radius`（圆角档）、`accentGradient` 等字段；**注意你当前白名单只允许 hex**——需把校验扩展到"枚举字体名 + 受限圆角数值 + hex 渐变"，仍要清洗防 XSS/CSS 注入（沿用你 sanitizeAssets 思路，扩白名单不破防护）。

### 5.2 五套主题方向（默认①）

| # | 主题 | 气质定位 | 主色 | 中性底 | 字体对 | 圆角 |
|---|---|---|---|---|---|---|
| **① 专业B2B蓝（默认）** | 可信·专业·产品导向，外贸/制造通吃 | 科技蓝 `#2563EB` | slate 冷灰(`#0F172A`/`#F8FAFC`/`#E2E8F0`) | Plus Jakarta Sans + Inter | 8–12 |
| **② 现代极简黑白** | 高端·编辑感·内容为王 | 近黑 `#111111` + 单一克制点缀 | 升级白 `#FAFAFA`(非纯白) | 高对比衬线 Display(Playfair) + Satoshi | 2–6(近直角) |
| **③ 暖色信任感** | 温暖·人文·亲和，服务/消费品/食品 | 陶土橙 `#C2613F` | 暖中性 sand `#F5EFE6`/stone | Poppins + 人文衬线正文 | 16–24(柔和) |
| **④ 科技深色** | 前沿·技术力，dark-first | 电光蓝/青 `#38BDF8` | 深 mood 底 `#0B0F19`/`#1A2030` | Satoshi/General Sans + Inter | 12–16，受控玻璃拟态 |
| **⑤ 大胆个性(可选)** | 创意·记忆点，Neo-Brutalist 克制版 | 高饱和撞色(明黄+纯黑) | 纯白/纯黑 | 超粗几何无衬线 Display | 0–4 + 硬边框/offset 阴影 |

- 中性色统一倾向 **zinc/slate(冷)** 或 **sand/stone(暖)**，避刺眼纯白/纯黑；每套仅一个强调色，集中在 CTA/链接/数据高亮。
- 把"会过时的"（霓虹、重渐变、Neumorphism、Cute-alism）隔离在可选皮肤；"不会过时的"（大留白、Bento、克制动效、AA、变量字体）放进共享底座。

---

## 6. 落地架构（贴合你的 repo）

- **`packages/ui`**：新建 `tokens.css`（§2 全部 CSS 变量，`:root`/`.dark` 双套）+ 重构现有 Button/Input/Table/Select/Badge/Modal/Textarea 全部改用语义别名 token，移除硬编码色值。新增组件：Drawer、CommandPalette(cmd+K)、CreditsPill、UsageMeter、AiInlineButton（sparkle 状态机）、SkeletonShimmer、Tabs、Toast、EmptyState。
- **产品 chrome vs 站点主题隔离**：后台/AI 界面只引 `packages/ui` 的产品 token；`/site` 公开页才注入 runtime-config 的租户主题 token（两套 CSS 变量命名空间分开，如产品级 `--ui-*` vs 站点级 `--site-*`，防串味）。
- **字体**：Inter var + Geist Mono 自托管（`next/font/local`），避免 CLS；公开主题字体按皮肤 `next/font` 动态加载。
- **暗色**：产品 chrome 走 class 策略 `.dark`（你已有 light/dark toggle，扩展即可）；站点主题的 light/dark 独立于租户主题色（你已实现，保持）。
- **runtime-config 白名单扩展**：从"仅 hex"扩到"hex + 枚举字体 + 受限圆角档 + 渐变"，复用现有 sanitize 防护，新增枚举校验。**改 schema 需回报 Commander**（按你 PROGRESS.md 纪律）。

---

## 7. 可选升级：OKLCH

2025 起 shadcn v4 / Tailwind v4 已转 OKLCH（更广色域、暗色更线性可控、易程序化生成色阶）。若要上：把 §2 hex 改写为 `oklch(L C H)`，runtime-config 白名单同步支持 `oklch()` 语法校验。**非必须**——hex 方案已完整可上线，OKLCH 列为 Phase 后续优化。

---

## 8. 给 CLI 的分批执行清单（仿你 PROGRESS.md 节奏）

> 建议 Phase 0 串行定 token 契约，Phase 1 分两批 fan-out（产品 chrome / AI 界面），Phase 2 上站点主题。每批改 `packages/ui` 由单一 agent 独占避免撞车；改 runtime-config token schema 必须回报 Commander。

**Phase 0 — token 契约冻结（CMD 串行）**
- [ ] T-U0.1 `packages/ui/tokens.css`：落地 §2 全部 CSS 变量（light + dark），产品级命名空间 `--ui-*`
- [ ] T-U0.2 站点主题 token 契约：扩展 runtime-config 字段（font/radius/accentGradient）+ 白名单校验扩展（hex+枚举+受限数值，保留 XSS/注入防护）；改 schema 回报 CMD
- [ ] T-U0.3 字体自托管接入（Inter var + Geist Mono via next/font/local）

**Phase 1 批次一 — 产品 chrome（agent C1）**
- [ ] 重构 Button/Input/Select/Textarea/Badge/Modal/Table 全改语义 token，移除硬编码色
- [ ] 新增 Drawer / Tabs / Toast / EmptyState / CommandPalette(cmd+K)
- [ ] 后台布局：248px 侧栏 + 56px 顶栏 + 主区栅格；平台层 vs 租户层视觉区分（深色 chrome 条 + 角色徽章）
- [ ] 表格规范化（48/40 行高开关、水平分隔、mono 数字列）；统一状态机徽章
- [ ] 验收：typecheck/lint/build 绿；light/dark 双模过；平台/租户两层视觉可辨

**Phase 1 批次二 — AI 界面（agent C2）**
- [ ] CreditsPill + UsageMeter（绿黄红 + 85–90% 告警 + 友好 402 + 宽限）
- [ ] AiInlineButton（sparkle 状态机：生成→停止→草稿态→采用/重试/丢弃）；接内容/SEO/翻译/生图
- [ ] AI 助手右侧抽屉（对话流 / 活动流分离 + 写操作批准点）
- [ ] 整站生成全屏向导（prompt→多方案卡→shimmer 流式→结果）
- [ ] 访客询价聊天挂件（卡片式 + 主动钩子 + 转人工出口）
- [ ] 验收：sparkle 不用套路紫；shimmer 无 spinner；reduced-motion 生效；402 友好

**Phase 2 — 站点主题体系（agent C3 + D）**
- [ ] 共享结构底座（大留白 / Bento / 信任信号固定 section / AA 对比 / 微动效）
- [ ] 5 套皮肤 token 包（默认①）+ 后台选主题 UI + runtime-config 注入 `--site-*` 命名空间
- [ ] 站点 light/dark 独立于主题色（保持现状）
- [ ] 验收：切主题实时换肤无白屏；产品 chrome 不受站点主题影响；5 套 AA 达标

---

## 来源（设计调研）

后台/设计系统：[Vercel Geist](https://vercel.com/geist/introduction) · [Linear 重设计](https://linear.app/now/how-we-redesigned-the-linear-ui) · [shadcn theming](https://ui.shadcn.com/docs/theming) · [Stripe 设计](https://www.designmd.co/d/stripe) · [Polaris 间距](https://legacy.polaris.shopify.com/design/spacing) · [polaris-tokens](https://github.com/Shopify/polaris-tokens) · [数据表格指南](https://www.halo-lab.com/blog/the-ultimate-guide-to-designing-data-tables) · [暗色设计系统](https://muz.li/blog/dark-mode-design-systems-a-complete-guide-to-patterns-tokens-and-hierarchy/)

站点美学趋势：[2026 UI 趋势/Bento](https://writerdock.in/blog/bento-grids-and-beyond-7-ui-trends-dominating-web-design-2026) · [Web 设计趋势 2026](https://line25.com/articles/web-design-trends-2026/) · [B2B 落地页设计](https://genesysgrowth.com/blog/designing-b2b-saas-landing-pages) · [配色趋势 2026](https://www.recursion.agency/blog/ui-color-trends-2026) · [字体搭配](https://www.landingpageflow.com/post/google-font-pairings-for-websites)

AI 交互范式：[Shopify Sidekick](https://www.shopify.com/sidekick) · [AI Agent UX 2026](https://fuselabcreative.com/ui-design-for-ai-agents/) · [骨架屏 shimmer](https://www.groovyweb.co/blog/ui-ux-design-trends-ai-apps-2026) · [ShapeofAI 图标](https://www.shapeof.ai/patterns/iconography) · [HubSpot Credits](https://www.hubspot.com/products/artificial-intelligence/credits) · [用量提醒时机](https://userpilot.com/blog/upselling-examples-saas/) · [紫色 AI slop 问题](https://prg.sh/ramblings/Why-Your-AI-Keeps-Building-the-Same-Purple-Gradient-Website) · [2026 平静/透明 AI](https://elements.envato.com/learn/ux-ui-design-trends)
