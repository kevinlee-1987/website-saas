# apps/web — Site Builder 前端 (Next.js App Router)

独立前端工程。承载：
- `app/admin/**` 租户子后台（仪表盘 / 站点&主题；其余模块占位）
- `app/site/**` 对外站点渲染 + 换肤层
- `app/platform/**` 平台后台占位（后续批次实现）

## 运行

```bash
npm install
npm run dev        # http://localhost:3200
npm run typecheck  # tsc --noEmit
npm run lint
npm run build
```

演示登录（mock）：`owner@demo.com` / `demo1234`，租户 slug=`demo`。

## Mock → 真实后端 一键切换

API 客户端集中在 `src/lib/api/`：
- `mock.ts` 内存假后端（契约形状），状态存 localStorage 以便跨页持久
- `real.ts` 真实 fetch 客户端（Bearer JWT + `X-Tenant-Slug`，路由逐字对齐 contracts）
- `index.ts` 通过 `NEXT_PUBLIC_USE_MOCK` 选择实现，**全应用只从这里 import `api`**

切到真实后端：编辑 `apps/web/.env.local`

```
NEXT_PUBLIC_USE_MOCK="0"
NEXT_PUBLIC_API_BASE="http://localhost:3001"
```

然后重启 `npm run dev`。组件代码零改动。

## 换肤（主题）层

- 租户主题色来自 `GET /site/runtime-config` 的 `theme.tokens`（`primary`/`bg`）。
- token 经 `src/lib/theme/tokens.ts` **白名单校验**（仅 hex，防 CSS 注入/XSS），转 RGB 通道注入 CSS 变量 `--brand` / `--tenant-bg`。
- light/dark 模式独立于租户主题色，由 `<html>` 的 `.dark`/`.light` 控制 surface ramp（`ColorModeProvider` + 防闪脚本）。
- 切换 `activeThemeId` 后页面颜色实时变、无白屏（CSS 变量过渡 + 局部 `data-skin-root`）。
