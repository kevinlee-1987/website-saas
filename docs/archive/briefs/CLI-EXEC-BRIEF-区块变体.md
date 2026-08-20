> **归档文档 · ✅ 已实施** ·  归档于 2026-08-20
>
> 区块变体系统已上线(见 `contracts/blocks.contract.ts` 的 `BLOCK_REGISTRY` 与各 variants)。保留作当时的设计取舍记录。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# CLI 执行指令 — 区块变体系统 + AI 设计助手

> 配套蓝图:`BLOCK-VARIANT-SYSTEM-方案.md`(读它拿变体目录、UX 细节、设计理念)。本文件是按 Phase 拆的可执行清单。
> 目标:让租户**几分钟、只填字和图**搭出风格各异、有高级感的页面;并打通"AI 一句话/向导生成"也能编排区块+变体。
> 锚定:`contracts/blocks.contract.ts`、`apps/web/src/components/site/blocks/BlockRenderer.tsx`(已有 hero 多布局范式)、`apps/api/src/ai/`(agent 白名单 + generate-site)、主题 token(`lib/theme/tokens.ts`/`layout.ts`)。

---

## 🛑 Commander 关卡(动手前必读)
- **Phase 0 改 `contracts/blocks.contract.ts`(Commander 冻结的契约)→ 必须先回报 Commander 批准**,不得自行改契约。schema(prisma)不变,`blocks` 仍是 Json。
- Phase 2 改 `generate-site` 输出 schema 属 AI 契约面,**也先同步 Commander**。
- 每个 Phase 内,前端只动 `apps/web`,后端 AI 只动 `apps/api/src/ai/` + 必要的 page 模块;不越界。

---

## Phase 0 — 契约(CMD 串行,先回报)
- [ ] `BlockNode` 加可选 `variant?: string`(缺省=默认变体,**旧数据零影响、无迁移**)。
- [ ] `BlockDef` 加 `variants: {id,label,thumb}[]`(首个为默认);为每种区块填变体枚举(见方案 §2)。
- [ ] 后端 page 模块校验:`variant` 必须在该 type 的 variants 白名单内,非法→落默认(沿用闭合枚举安全风格)。
- [ ] 验收:旧页面(无 variant)渲染不变;非法 variant 被兜底;typecheck 绿。

## Phase 1 — 变体渲染 + 零参数 UX(前端 apps/web)
- [ ] **推广 hero 范式**:每个 Block 组件内部 `switch(variant)` 渲染不同内部结构(参照现有 `HeroBlock`)。优先级:features / imageText / testimonials / pricing / gallery / cta / faq,再补 logoWall / team / productGrid / blogList。
- [ ] **新增区块**:stats / banner / steps / bento(各一个组件 + 注册 + 进 BLOCK_REGISTRY)。
- [ ] **零参数编辑 UX**(方案 §5):① 版块库画廊按用途分组、展示变体缩略图;② 已插入区块顶部一排变体缩略图切换;③ 字段旁 ✦ AI(沿用现有 sparkle 草稿态:采用/重试/丢弃);**全程不暴露数值参数**。
- [ ] **页面级"风格"入口**:几个气质缩略图,点一下 = 切主题 token + 调 `restyle_page`(Phase 2 提供;Phase 1 先做切 token 部分)。
- [ ] 变体组件内置:字阶/留白/对比度(WCAG AA)/响应式/入场动效——高级感封装在组件里。
- [ ] 验收:同一份内容切不同变体/token 渲染明显不同且都美观;移动端正常;旧页面零回归;typecheck/lint/build 绿。

## Phase 2 — AI 设计助手 + 打通 AI 生成区块(后端 apps/api/src/ai/ + 前端)
- [ ] **agent 白名单加工具**(挂 `agent.tools.ts`,LLM 只出计划→execute 校验落地→走 AiGateway 计量):
  - `compose_section`(一句话/读业务数据 → 一段 `{type,variant,props}` 追加)
  - `restyle_page`(整页 blocks + 风格意图 → **只重排 variant + 顺序,不改文案**)
  - `generate_page`(一句话 → 整页区块编排)
  - `fill_images`(空图槽 → AI 生图/图库占位,复用现有生图)
- [ ] **打通 generate-site(方案 §8.5,关键)**:输出 schema 加 `pages:[{title,slug,blocks:[{type,variant,props}]}]`;blocks 的 type/variant 走白名单、props 走 sanitize、逐块 try/catch 建 Page(复用"LLM 输出全程不可信"防御)。
- [ ] **轻 RAG**:compose/generate 注入该租户产品/分类/已发布文章(复用客服已有模式),让生成贴本店。
- [ ] 验收:① 一句话生成 → 出带变体的整页区块(非仅产品+文章);② 一键 restyle → 整页变样、**文字图片不丢**;③ AI 配图入对象存储;④ 跨租户额度隔离 + 计量正确;⑤ 非法 type/variant 被白名单拦。

## Phase 3 — 打磨 + 首页打通(可选)
- [ ] 变体缩略图资源、占位内容质量、AA 对比度复检、入场动效统一。
- [ ] (可选,独立任务)`HomeClient` 改为可渲染"指定页区块",让 AI 生成/手动搭的 landing 能当**真正首页**(否则只挂 `/site/pages/<slug>`)。

---

## 护栏(不要做)
- ❌ 不开放自由拖拽定位 / 任意 CSS / 原始 HTML —— 差异化只靠"变体 × token × 内容"的受控组合,保住 AI 可生成、换肤可控、渲染安全、多租户隔离。
- ❌ variant/type 一律白名单校验,非法落默认,绝不把原始串注入 DOM/class。
- ❌ AI 产物先草稿态(采用/重试/丢弃),不直接覆盖用户内容。

## 一句话
变体让积木"天生好看",AI 当组装工+造型师,用户只填字和图;并让"一句话/向导生成"从"只出商品文章"升级到"出有版式的整页"。
