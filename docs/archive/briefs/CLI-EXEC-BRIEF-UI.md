> **归档文档 · ⛔ 已废弃** ·  归档于 2026-08-20
>
> 当初的 Cobalt 设计语言换肤方案,**未按此落地**。前台实际视觉系统是 `apps/web/src/app/globals.css` 的 `[data-skin-root]` + `SiteShell` + `BlockRenderer`(品牌色派生)。改前台视觉以现有代码为准,不要按本文件做。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

> ⚠️ **已废弃(2026-06)。** 本 brief 描述的"`@import` 引入 `packages/ui/tokens.css` + `site-themes.css`、前台改用 `--site-*`"方案**未执行**;那两个 css 已作为死文件删除。
> 前台实际的高级感视觉升级走的是**真正渲染的系统**:`apps/web/src/app/globals.css` 的 `[data-skin-root]` 作用域 token + `SiteShell` + `BlockRenderer`(品牌色派生阴影/渐变、squircle、display 字体、滚动入场)。本文仅作历史记录。

# CLI 执行指令 — UI 接线（限定范围版）

> Kevin 拍板范围：**① 前台接五套可换肤主题 ② 后台配色升级为 Cobalt（不重构组件）**。
> 配套文件：`UI-DESIGN-SPEC-给CLI.md`（蓝图）、`packages/ui/tokens.css`、`packages/ui/site-themes.css`。
> 本指令优先级高于 SPEC §8 的批次清单——**SPEC §8 的"后台组件重构 / AI 新组件"本次不做。**

---

## ✅ 要做的（IN SCOPE）

### A. 后台配色升级为 Cobalt（不碰组件结构）
1. 在 `apps/web/src/app/globals.css` 中 **`@import` 引入 `tokens.css`**。
   - ⚠️ **必须放在现有 `:root` / `:root.dark` 定义之后**（同特异性，后者覆盖前者），否则 Cobalt 不生效。
2. 把 `tokens.css` 文件末尾注释里的 `colors / borderRadius / fontFamily` 块合并进 `apps/web/tailwind.config.ts` 的 `theme.extend`。
3. **不改任何组件代码**——后台靠向后兼容别名（`--brand` 等）自动变 Cobalt。
4. 已知且已接受的副作用：① 后台主色 Indigo→Cobalt 变蓝；② 暗色表面从旧 Dark Slate（`#0F172A`）切到新四级表面（`#0B1220…`）。这是预期的"配色升级"，不是 bug。

### B. 前台接五套可换肤主题
5. `@import` 引入 `site-themes.css`（同样放在 base 之后）。
6. `/site` 公开页根节点加 `data-skin-root` + `data-theme="pro-blue"`（SSR 首屏兜底）。
7. 用 `next/font` 按所选主题动态加载对应 Google Font（Plus Jakarta Sans / Playfair Display / Poppins / Lora / Sora / Archivo / Inter）。
8. `/site` 组件取色改用 `--site-*`（不是 `--ui-*`）；CTA/卡片可复用 `site-themes.css` 里的 `.site-cta` / `.site-card` 绑定。
9. 扩展 `/site/runtime-config` 返回的 theme token：新增 `font`（字体枚举）、`radius`（圆角档）、`accentGradient`，并能注入 `--site-*` 覆盖兜底值实现租户换肤。

---

## ⛔ 不要做的（OUT OF SCOPE）

- ❌ 不重构后台组件（Button / Input / Table / Badge / Card / Drawer 等保持现状）。
- ❌ 不做 SPEC §8 批次一/二的 chrome 重构、不新建 AI 界面组件（抽屉 / cmd+K / 生成向导等）。
- ❌ 不给后台做多主题——后台是固定 chrome，只有亮/暗两模式。

---

## 🛑 必须先回报 Commander 的事（不得自行执行）

- 第 9 步扩 runtime-config 的 token **白名单**：当前只允许 hex，要扩到「hex + 枚举字体名 + 受限圆角数值」。**这涉及改校验/可能动 schema → 按 PROGRESS.md 纪律，停下回报 Commander，不得自行迁移。** 扩白名单时务必沿用现有 sanitize 防护（XSS / CSS 注入 / 原型污染）。

---

## 🔍 验收（做完必须跑）

1. `typecheck` + `lint` + `build` 全绿。
2. 浏览器冒烟：
   - 后台登录 → 主色为 Cobalt 蓝、无破图、亮/暗切换正常、语义色（草稿/已发布/下架徽章）正确。
   - `/site` 切换 5 套 `data-theme` → 换肤生效、字体跟随、无白屏、对比度可读。
   - 平台总控 vs 租户子后台视觉可辨（暗色 chrome + 角色徽章）。
3. 确认后台**组件文件零改动**（git diff 只应出现 globals.css / tailwind.config.ts / tokens 引入 / site 页面与 runtime-config，不应有 Button 等组件 diff）。
