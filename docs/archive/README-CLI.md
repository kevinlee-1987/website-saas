> **归档文档 · ⛔ 已被取代** ·  归档于 2026-08-20
>
> 这份「给 CLI 的文档索引」把行业模板与区块变体标成「🟢 当前任务」,而它们**都已上线**,分组也已过时。
> 现行索引见 [`docs/README.md`](../README.md) —— 其中保留了本文件里仍然有效的「通用纪律」。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# README-CLI — 文档索引(给 CLI / 协作者)

> 本仓库根目录有多份规划文档,**按任务分组**。CLI 接活前先看本索引,**只读对应任务的文件,别读已废弃的**,避免跑偏。
> 图例:🟢 当前要做 / 📘 参考(已完成或背景) / ⛔ 已废弃别读

---

> 两个当前任务**互补**:**A 行业模板** = 让模板按业务线"功能/结构"不同;**B 区块变体** = 让页面"版式视觉"不同。合起来才彻底告别"模板没区别"。建议先做 A 的 Phase 0/1,再上 B。

## 🟢 当前任务 A:3 套行业模板(按业务线真正区分)

把"只换色、彼此无区别"的模板,升级为按业务线不同的 3 套(B2B展示 / 博客作品集 / 企业官网);切模板后**功能模块 + 导航 + 默认页面都不同**。**商城暂搁置。**

**CLI 读这两份(按顺序):**
1. **`CLI-EXEC-BRIEF-行业模板.md`** ← 从这份入手。机制(让 Template 门控模块)+ 3 套定义 + 验收 + Commander 关卡。
2. **`行业模板-4种-方案.md`** ← 蓝图(模块/导航/页面定义 + 商城为何搁置)。

**会动到的代码:** `Template.schemaJson`(扩 modules/nav/pages,Commander 先回报)、`prisma/seed.ts`、`prisma/theme-packs.ts`(B2B/博客默认区块)、租户后台侧边导航 + `/site` 导航(按 modules 门控)。

---

## 🟢 当前任务 B:区块变体系统 + AI 设计助手

让租户几分钟、只填字和图就搭出风格各异、有高级感的页面;并打通"AI 一句话/向导生成"也能编排区块。

**CLI 读这两份(按顺序):**
1. **`CLI-EXEC-BRIEF-区块变体.md`** ← 从这份入手。按 Phase 拆好的执行清单 + 验收 + Commander 关卡 + 护栏。
2. **`BLOCK-VARIANT-SYSTEM-方案.md`** ← 蓝图。brief 引用它拿:变体目录(§2)、零参数 UX(§5)、§0.5 现状证据、§8.5 打通 AI 生成。

**会动到的代码(CLI 自行精读):**
- `contracts/blocks.contract.ts`(加 `variant`,Commander 冻结 → 先回报)
- `apps/web/src/components/site/blocks/BlockRenderer.tsx`(变体渲染,参照现有 `HeroBlock`)
- `apps/web/src/components/admin/blocks/`(编辑器零参数 UX)
- `apps/api/src/ai/agent.tools.ts` + `ai-features.service.ts`(AI 工具 + 打通 generate-site 输出 schema)

---

## 📘 参考文档(背景 / 已完成,按需查阅,非本次执行项)

- **`RESEARCH-AI-CMS-竞品调研与建议.md`** — 20+ 竞品调研 + 对项目的差距分析与建议。做产品决策时翻。
- **`AI-功能建设意见.md`** — AI 模块商用化评估 + 改进路线。**顶部「实施状态」标注 ①②③ 已大部分落地**;余 P2 长期项。查 AI 现状/欠账时看。
- **`prisma/theme-packs.ts`** — 三套(B2B/SaaS/博客)纯数据主题内容包(token+区块页+导航)。可选灌库,需要开箱内容时用;注意首页是写死的 HomeClient(见文件内说明)。

---

## ⛔ 已废弃,不要读(会误导)

- **`UI-DESIGN-SPEC-给CLI.md`**(部分废弃)、**`CLI-EXEC-BRIEF-UI.md`**(已废弃) — 当初的 Cobalt 设计语言 + 五套换肤方案。**未按此落地**,文件顶部已标废弃。
- **`packages/ui/tokens.css`、`packages/ui/site-themes.css`** — 已作为死文件删除(可能已不存在)。
- 前台实际的视觉系统是 `apps/web/src/app/globals.css` 的 `[data-skin-root]` + `SiteShell` + `BlockRenderer`(品牌色派生),**不是**那套 `--ui-*`/`--site-*`。改前台视觉以现有代码为准。

---

## 通用纪律(所有任务)
- 改 `contracts/**` 或 `prisma/schema.prisma` → **停下回报 Commander**,不得自行迁移(见 PROGRESS.md)。
- 受控输入走白名单/枚举校验,非法落默认,绝不把原始串注入 DOM/class。
- AI 产物先草稿态(采用/重试/丢弃),不直接覆盖用户内容。
- 每个任务做完跑 typecheck/lint/build + 相关 e2e,确认无回归。
- **慎用 `prisma migrate reset` / reseed**:会清空 `AiUsage` / `AiCreditTxn` 审计流水(用量与成本记录就此消失)。要保留审计就别重置库;权威账本以供应商(Gemini 等)控制台为准。核账用 `cd apps/api && npm run ai:audit`(只读,支持 `--days/--feature/--tenant`)。
- **AI key 只走 DB(平台 AI 配置)或 env;每项目用独立 key + 供应商侧预算告警/配额上限;CI/eval 永不配真 key**(eval 跑 `--skip=image,site_gen` 避免烧生图额度)。
