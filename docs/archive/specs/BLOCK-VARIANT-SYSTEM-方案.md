> **归档文档 · ✅ 已实施** ·  归档于 2026-08-20
>
> 区块变体系统的设计蓝图。现行事实以 `contracts/blocks.contract.ts` 为准(契约已同源化,API 侧不再手抄)。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# 区块变体系统 + AI 设计助手 方案

> 目标:让租户**几分钟、只填文字和图片**就搭出**风格不同、有高级感**的网页,全程不碰复杂参数。
> 路线:在现有区块架构上加「变体(variant)」层 + 「AI 设计助手」层 + 「零参数搭建 UX」。
> 锚定现有代码:`contracts/blocks.contract.ts`(BlockNode/BLOCK_REGISTRY)、`apps/web/src/components/site/blocks/BlockRenderer.tsx`(已有 hero 多布局 + cardLayout 分支)、主题 token(`lib/theme/tokens.ts`+`layout.ts`)、AI agent(`apps/api/src/ai/agent.tools.ts` 白名单工具模式)。

---

## 0. 核心理念(先读这个)

**用户不"设计",只提供内容;系统保证"天生好看";AI 负责"组装 + 换风格"。**

三件事各司其职,合起来既能差异化、又有护栏、又零门槛:

1. **变体(variant)= 内置好设计的"段落样式预设"。** 每种区块预先设计好 3–5 个**不同内部结构**的样子(features 可以是网格/清单/交替图文/统计条…)。用户**看缩略图选一个**,不调任何参数——高级感是设计在变体组件里的,不暴露成旋钮。
2. **主题 token = 风格皮肤。** 配色/字体/圆角/留白(你已有)给所有变体统一气质。
3. **AI 设计助手 = 组装工。** 用户填一句话或让 AI 读已有业务数据 → AI 选区块类型 + 选变体 + 写文案 + 配图;一键「换个风格」让 AI 跨整页重排变体。

> 关键洞察:**差异化 = 变体(结构) × token(风格) × 内容**。三者相乘,组合空间巨大,但每个维度都是**闭合枚举/受控输入**——所以 AI 可可靠生成、可安全渲染、可换肤。这正是你"带护栏的多租户 AI SaaS"该走的路,而不是 Webflow 式自由画布(差异化无上限但毁掉 AI 可控性与安全)。

---

## 0.5 现状证据:为什么必须做变体(逐行审读 `BlockRenderer.tsx` 实证)

**结论先行:除 hero 外,其余 15 种区块每种只有一个写死的内部版式;跨模板"换的"只是配色 / 字体 / 圆角 / 卡片皮肤,版式骨架不变。** 用户填字传图,但区域排布和视觉结构两个站完全一样。代码佐证:

- **`FeaturesBlock`**:永远 `grid sm:grid-cols-2 lg:grid-cols-3`——固定三栏、固定卡片内边距、固定"标题在上/描述在下"。无任何布局分支。
- **`GalleryBlock`**:永远 2/3/4 列方形网格。`ImageTextBlock`:永远左右两栏(仅 `imageSide` prop 能左右翻转)。
- 这些区块**只接受 `props`(文字/图片)**,不接受任何"换版式"的输入。

**跨模板实际会变的只有四样(都不改版式骨架):**
1. 配色(token `primary`/`bg`) 2. 字体(`fontHead`/`fontBody`) 3. 圆角(`radius`) 4. **卡片皮肤**(`cardClass()` 按 `cardLayout` 出 soft 柔和阴影 / bordered 描边 / sharp 直角)。
另外**只有 hero 有 4 种真·布局**(`HeroBlock` 按 `heroLayout` 分 split/centered/fullbleed/minimal)。

**所以"换模板≈换皮肤"成立**:hero 之外的内容区块版式全固定,这就是"千篇一律"的根因。`HeroBlock` 的"一块多布局"已经证明了变体范式可行——本方案就是把它推广到全部 15 种区块,让版式**真的不同**,而不只是换色。

---

## 1. 数据契约改动(向后兼容,改动极小)

### 1.1 BlockNode 加可选 `variant`
```ts
export interface BlockNode {
  id: string;
  type: BlockType;
  variant?: string;          // ← 新增。缺省 = 该类型的默认变体,旧数据零影响
  props: Record<string, unknown>;
}
```

### 1.2 BlockDef 加 `variants`
```ts
export interface BlockVariantDef {
  id: string;                // 'grid' / 'list' / 'alternating' ...
  label: string;            // 编辑器里显示名
  thumb: string;            // 缩略图(静态资源或 data-uri),给用户"看图选样"
}
export interface BlockDef {
  type: BlockType;
  label: string;
  variants: BlockVariantDef[];   // ← 新增。第一个为默认
  fields: BlockFieldDef[];
}
```

- **向后兼容**:`variant` 可选,旧页面 `variant===undefined` → 渲染默认变体(即现有样子)。**不需要数据迁移。**
- 后端校验:variant 必须在该类型的 `variants` 白名单内,非法 → 落默认(沿用你"闭合枚举"安全风格)。
- ⚠️ 这是 contract 改动(blocks.contract 由 Commander 冻结)。**先回报 Commander。** schema 不变(blocks 仍是 Json)。

---

## 2. 变体目录(每区块 3–5 个,内置高级感)

> 原则:每个变体是一个**完整设计好**的内部布局,不是参数开关。缩略图让用户"看图选"。

| 区块 | 变体(首个为默认) |
|---|---|
| **hero** | `split`(图文左右) · `centered`(居中大字) · `fullbleed`(整图叠字) · `minimal`(极简留白) · `card`(卡片式带玻璃) — 把现有 heroLayout 的 4 种升级为块级变体 |
| **features** | `grid-3`(三栏) · `grid-2`(两栏大卡) · `list-rows`(图标+横排) · `alternating`(交替大图文) · `stat-row`(数字强调) |
| **imageText** | `image-right` · `image-left` · `overlap`(图片溢出叠层) · `stacked`(上图下文居中) |
| **testimonials** | `cards-3`(三卡) · `single-quote`(单条大引述) · `marquee`(横向滚动墙) · `logo-quote`(配客户 Logo) |
| **pricing** | `columns-3`(三栏) · `comparison`(对比表) · `single-highlight`(单一主推) |
| **gallery** | `grid` · `masonry`(瀑布) · `bento`(便当格) · `carousel-strip`(横滑条) |
| **cta** | `band`(整条居中) · `split-image`(配图分栏) · `boxed`(圆角大卡) · `inline`(极简单行) |
| **faq** | `accordion`(折叠) · `two-column`(双列) · `bordered-list`(描边清单) |
| **logoWall** | `row-grayscale`(灰阶横排) · `marquee`(滚动) · `grid` |
| **team** | `cards` · `circles`(圆头像横排) · `list` |
| **productGrid** | `grid` · `carousel` · `featured`(首个大卡+网格) |
| **blogList** | `cards` · `list` · `magazine`(首篇大图) |
| **carousel / video / richText / contactForm** | 各 1–2 个(变体收益低,保持简单) |

**新增几种"有辨识度"的区块**(进一步拉开差异,各自一个真组件):
`stats`(统计数字条) · `banner`(全宽强调横幅) · `steps`(流程步骤) · `bento`(混合内容便当格)。

> 仅"变体 + 新区块"两项,页面外观组合空间从"一种"变成几十种,且每种都是设计过的。

---

## 3. BlockRenderer 改造(把 hero 的做法推广到全部)

现有 `HeroBlock` 已按 `heroLayout` 分 split/fullbleed/minimal/centered 渲染——**这就是变体范式**,只需推广:

```tsx
// BlockSwitch 里把 variant 传进去(缺省取该类型默认)
case "features":
  return <FeaturesBlock {...asFeatures(p)} variant={block.variant ?? "grid-3"} card={layout.card} />;
```
- 每个 Block 组件内部 `switch (variant)` 渲染不同内部结构(就像 HeroBlock 现在做的)。
- token(color/font/radius/card)继续作用于所有变体 → 变体管"结构",token 管"风格",互不耦合。
- 变体组件内置:正确的间距节奏、对比度(WCAG AA)、滚动入场、响应式断点——**高级感封装在组件里,用户改不坏**。

---

## 4. AI 设计助手层(复用你现有 agent,这是"几分钟搞定"的引擎)

你的 agent 已是"LLM 只出计划 → 白名单工具 → execute 复用 Service"的安全模式。给它加几个**页面编排工具**即可,LLM 永远只输出"选哪个区块+哪个变体+什么文案",由后端校验落地(沿用现有护栏):

### 4.1 新增 agent 工具(挂进 `agent.tools.ts` 白名单)
- **`compose_section`**:输入一句话意图(或 AI 读租户产品/文章数据)→ 输出 `{type, variant, props}` 一段区块,追加到页面。文案 AI 写、图片槽位标记待填/AI 配图。
- **`restyle_page`**:输入当前页面 blocks + 风格意图("更大胆"/"更编辑感"/"更科技")→ 只重排 **variant 分配 + 区块顺序**(不改用户文案),返回新 blocks。**这是"一键换风格"——用户点一下整页变样,文字图片都不动。**
- **`generate_page`**:一句话业务描述 → 整页区块编排(类型+变体+文案+图片建议),复用你 `generate-site` 思路但产出带 variant。
- **`fill_images`**:把页面里空图片槽位用 AI 生图(你已有生图能力)或图库占位批量填上。

校验:variant/type 走白名单,文案走 sanitize + 限长,图片走对象存储——全部复用现有防护。计量:走 AiGateway 照常扣 credits(贴合你"AI 消耗赢利"模型,且这些功能真有用户会乐意花)。

### 4.2 与"设计 agent 能力"的结合点
- **读业务数据(轻 RAG)**:compose/generate 时注入该租户的产品/分类/已发布文章(你客服已有此模式),让生成"贴这家公司"而不是通用八股。
- **变体智能选择**:AI 按内容特征选变体(产品多→`featured`/`carousel`;证言长→`single-quote`;卖点少→`grid-2`)。
- **风格意图→token+变体联动**:restyle 同时建议主题 token(配色/字体/圆角)+ 变体族,一次到位。

---

## 5. 零参数搭建 UX(用户的核心诉求:几分钟、只填字和图)

### 5.1 加段落 = 看图选,不配置
点「+ 添加版块」→ 弹出**版块库**(按用途分组:开头 / 卖点 / 信任 / 价格 / 内容 / 联系)→ 每个版块直接展示**变体缩略图画廊** → 点一个 → 插入时已带占位文案和示意图。用户**只换文字和图片**。

### 5.2 切换样式 = 一排缩略图,不调参数
每个已插入区块,编辑区顶部一排**变体缩略图**(当前高亮),点另一个即切换内部布局。**没有任何数值/参数旋钮**——所有"调"都被收敛成"选一个设计好的样子"。

### 5.3 内容字段旁的 AI(沿用你 sparkle 范式)
每个文字框旁 ✦:`AI 写一段 / 改短 / 改专业`;每个图片槽:`AI 生图 / 换一张`。生成结果是**待确认草稿态**(采用/重试/丢弃),不直接覆盖。

### 5.4 页面级"风格"= 一个入口,不是一堆开关
顶部「风格」按钮 → 给几个**整体气质缩略图**(专业蓝 / 极简黑白 / 暖色 / 科技深色 / 大胆)→ 点一下 = 切 token + AI `restyle_page` 重排变体。**用户一次点击,整页换装,文字图片全保留。**

### 5.5 两条上手路径(都几分钟)
- **AI 起步**:一句话描述业务 → `generate_page` 出整页(区块+变体+文案+配图)→ 用户改字换图 → 发布。
- **手动起步**:从版块库挑几个版块 → 填字传图 → 需要时点变体缩略图换样式 / 点「风格」整页换装 → 发布。

---

## 6. 高级感怎么保证(不靠用户审美)

- **设计封装在变体组件里**:正确的字阶、留白节奏、对比度、阴影/圆角(品牌色派生)、滚动入场——都是写死的好默认,用户碰不到也改不坏。
- **token 统一气质**:同一页所有变体共享配色/字体/圆角,天然协调。
- **占位内容也好看**:每个变体自带高质量占位文案 + picsum 占位图,空状态不塌。
- **AI 兜底**:文案空、图片缺,AI 一键补;比例/数量不合理(如 features 填了 1 项),变体自动降级到合适布局。

---

## 7. 分批实施(给 CLL,向后兼容,按序)

**Phase 0 — 契约(CMD 串行,先回报 Commander)**
- [ ] blocks.contract 加 `BlockNode.variant?` + `BlockDef.variants[]`;每区块定义变体枚举 + 后端 variant 白名单校验。向后兼容(无 variant=默认),无 schema 迁移。

**Phase 1 — 变体渲染(前端)**
- [ ] 推广 hero 范式:每个 Block 组件内部按 variant `switch` 渲染;补齐 §2 目录的高优先变体(features/imageText/testimonials/pricing/gallery/cta/faq 先行)。
- [ ] 编辑器:版块库画廊(缩略图)+ 区块顶部变体缩略图切换。**不暴露参数。**
- [ ] 新增 stats/banner/steps/bento 区块(各一个组件 + 注册)。
- [ ] 验收:同一份内容切不同变体/token,渲染明显不同且都美观;旧页面零回归。

**Phase 2 — AI 设计助手(后端 + 前端)**
- [ ] agent 白名单加 `compose_section / restyle_page / generate_page / fill_images`(LLM 只出计划,execute 校验落地,走 AiGateway 计量)。
- [ ] 前端:页面级「风格」一键换装、字段旁 ✦ AI、版块库的「AI 生成这一段」。
- [ ] 注入租户业务数据(产品/分类/文章)做轻 RAG,生成贴合本店。
- [ ] 验收:一句话生成整页(带变体)、一键 restyle 整页变样且内容不丢、AI 配图入库;跨租户隔离 + 计量正确。

**Phase 3 — 打磨**
- [ ] 变体缩略图资源、占位内容质量、移动端断点、入场动效、对比度 AA 复检。

---

## 8. 边界与护栏(重要)

- **不做自由画布**:不开放任意拖拽定位 / 任意 CSS / 原始 HTML。差异化靠"变体 × token × 内容"的受控组合,保住 AI 可生成、换肤可控、渲染安全、多租户隔离。
- **首页问题**:本方案的区块页渲染在 `/site/pages/<slug>`;若要让搭出的页当**真正首页**,需让 `HomeClient` 改为渲染指定页区块(小改组件,独立任务)。
- **AI 计量**:compose/restyle/generate/生图都走 AiGateway 扣 credits——和你"AI 消耗赢利"模型一致,且是用户真正愿意付费的高价值动作。
- **改 contract 必须回报 Commander**(Phase 0)。

---

## 8.5 现状:AI 一句话/向导生成 **尚不含区块** —— 打通方案(关键)

**审读结论(`apps/api/src/ai/ai-features.service.ts`):** 当前 `generate-site`(一句话生成和向导走同一后端)给 LLM 的输出 schema 写死只有 `{theme:{primary,bg}, products:[…], posts:[…]}`——**只建主题色 + 产品 + 文章,不产出任何 blocks、不带 variant、不建 Page**。所以 AI 生成出来的"站"是:换了配色 + 几个商品 + 几篇文章,首页仍是写死的 `HomeClient`。

**也就是说:你那 16 种区块 + 本方案的变体,和 AI 生成目前是两个互不相通的世界——AI 碰不到区块。** 这是必须打通的断层,否则"一句话出整站"做不出"有版式的页面"。

**打通三步(并入下方 Phase 2):**
1. **扩 generate-site 输出 schema**:加 `pages:[{title, slug, blocks:[{type, variant, props}]}]`,让 LLM 直接编排区块 + 选变体 + 写文案。
2. **校验落地**:blocks 的 `type`/`variant` 走白名单(§1 闭合枚举防护),`props` 走 sanitize,逐块 try/catch 建 Page(复用现有"LLM 输出全程不可信"防御)。
3. **注入业务上下文(轻 RAG)**:生成时喂该租户产品/分类,让 AI 选的区块/变体/文案贴合本店(产品多→`productGrid` 的 `carousel`;卖点少→`features` 的 `grid-2`)。

**连带项**:即便 AI 能生成区块页,要让它当**真正首页**,仍需 `HomeClient` 小改(渲染指定页区块),否则生成页只能挂 `/site/pages/<slug>`(独立小任务)。

---

## 9. 一句话总结

**变体让"积木"变成"设计好的积木",AI 设计助手当"组装工 + 造型师",用户只管填字和图。** 这一步把你的前台从"摆固定积木、千篇一律"提升到"几分钟搭出风格各异、有高级感的页面"——而且全程在护栏内,不牺牲 AI 可控性、换肤一致性和多租户安全。
