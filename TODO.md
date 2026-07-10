# TODO / 现状快照

> 单一事实来源的待办清单 + 项目现状交接。更新于 **2026-07-10**。
> 详细设计/历史见 `VISUAL-REDESIGN-SPEC.md`、`DEPLOY.md`、`REVIEW.md`。

---

## 现状快照（记忆 / 交接）

**定位**：两层白标转售 + AI 按量计费的 **B2B 展示 + 询价**建站底座（不做购物车/在线支付）。
NestJS API(`apps/api`) + Next 16 App Router web(`apps/web`) + 共享 `contracts/` + Prisma/Postgres 的 monorepo。

**最近完成**：
- 视觉改版 Phase 0–4（Cobalt Studio）：token 化、hero 变体、Admin/Platform chrome、移动端零溢出、Lighthouse a11y 100。
- 全仓 project-audit（6 维度）：总评 **B**；安全维度硬（验 15+ 方法**无跨租户泄漏**），缺的是上线运营基建。
- **审计 Top 5 全部修复**（均带 e2e/活体验证，tsc/lint/build 全绿）：
  - `45c96a7` 计费成本泄漏 → 额度**预留制**
  - `2f7a2e8` 可观测性 → health 端点 + 全局异常过滤器 + 结构化日志 + Sentry(门控)
  - `e93c63d` CI 漏跑核心 e2e + 测试凭据去硬编码
  - `5f69398` 充值 reject 原子化（消除 approve/reject 竞态双发）
  - `938a7ff` 合规面 → 法律页 + 数据导出 + 买家 PII 删除
  - `62ad641` 前端接入 vitest（19 例，覆盖 CSS 注入白名单）

**已锁定设计决策**（勿当 bug 改回）：split hero 固定深色、pill 头部固定圆角、Demo 只公开只读站点。见 `apps/web` 内注释与记忆 `design-decisions-locked`。

---

## 🔴 上线前必办（人工，我做不了）

- [ ] **轮换平台超管口令 `kevinlee`** —— 旧口令进过 git 历史（测试文件），代码已清、历史仍在。
- [ ] **法律页 `/legal/*` 是模板草稿** —— 填占位 `[公司主体名称]/[联系邮箱]/[主体所在地]` + 法务审定后发布。
- [ ] **生产构建 `USE_MOCK=false`** —— 为真时登录预填 demo 凭据且全站走假数据（变相公开后台）。
- [ ] **反代限流** 设 `TRUST_PROXY=1`（否则限流按反代 IP 计桶，合法流量互相打满）。
- [ ] **媒体公开 URL** 配 `S3_PUBLIC_BASE`（未配则媒体外链失效）。
- [ ] （可选）错误上报：`cd apps/api && npm i @sentry/node` + 填 `SENTRY_DSN`（留空则仅结构化日志）。
- [ ] DB 备份策略落地：定时 `pg_dump` + `uploads/` 异地留存 + 恢复演练（DEPLOY.md 仅一行提及）。

## 🔵 进行中：自定义 HTML 模板 / 仿站能力

方案 `CLI-EXEC-BRIEF-自定义HTML模板.md`;Commander 已批契约(有条件 GO)。
- [x] **P0 已完成**(commit 3c3e76a 后端 + 81f9c2e 前端):Page.renderMode(blocks|custom)
  + customHtml/customCss;消毒器(16 攻击向量单测)+ 双消毒 + ADMIN+ 拦;整页接管渲染
  (隐藏 SiteShell 头尾);后台「自定义 HTML」编辑模式。端到端实测通过。
- [x] **`/security-review` 已通过(P0 可上线)**:① 发现并修复 1 CRITICAL(customCss
  `</style>` 逃逸存储型 XSS,a2f11e4);② 补齐 CSP —— custom 页走**无 JS 独立渲染路径**
  (route handler /site/render + middleware rewrite,URL 不变)返回独立文档 + `script-src 'none'`
  等严格 CSP(cfbe9a9)。三重防御(消毒 + 无逃逸 + CSP)活体验证通过。Commander 三前置
  (ADMIN+ 写入 / 消毒白名单 / CSP)全部满足。
- [ ] 素材 content-type 放开(image/css/font)—— 属 P3 素材管线,P0 未引入上传端点,无当前风险。
- [x] **P1a 动态插槽(展示型)已完成**(commit 5d39c47):`data-sb-block` 空 div 占位 →
  服务端渲染静态 HTML(无 JS,兼容 CSP)。支持 `productGrid`/`blogList`(真实数据、全转义、
  每页 ≤20、未知类型清空)。架构调整:因 P0 安审改无 JS 独立文档,插槽用专用静态渲染器
  (custom-slots.ts)而非 BlockRenderer(异步/client 组件不适配无 JS 文档)。
- [x] **P1b 表单类插槽已完成**(commit daa1fa9):contactForm/quoteForm(formSlug 驱动)渲染
  原生 <form> + web route handler `/site/forms/[slug]/submit-native`(form-encoded → 复用
  api.submitForm → PRG 303 回跳 ?sb_sent/?sb_err),无 JS 可提交。零后端契约改动;safeNext
  防开放重定向。活体验证通过。
- [ ] **P2 可复用 CustomTemplate 模型**(assign 多站,仿站量产)—— 需再走一次 Commander 关卡。

## 🟠 已搁置（需 Kevin 定方向后再动）

- [ ] **支付网关** —— 全库无 Stripe/支付宝/微信;充值走人工审批,套餐限额未强制。需先定商务(哪家)+ 定价敲定(现为建议价)。属销售驱动模型的有意现状,非缺陷。
- [ ] **Prisma `$extends` 结构化租户隔离** —— 138 处手写 `where tenantId`,无结构防护。**当前无实际泄漏**(已验),属防未来;retrofit 风险高(AsyncLocalStorage + 大量非租户查询要 allowlist),需单独设计评审,勿顺手改。

## 🟡 产品 / 功能缺口

- [ ] **定价数字敲定** —— 营销页现为建议价(入门¥299/专业¥899/旗舰¥2999 + AI 资源包),`page.tsx` 的 `tiers`/`packs` 数组直接改。
- [ ] **portfolio 模块无后台页** —— 枚举里有、前台能渲染、蓝图带它,但无 admin 管理页 + 无 API。补页或从蓝图暂摘除。
- [ ] **AI 内容审核真实 API 未接** —— `ai/safety.ts` 的 `callRealModeration()` 恒返 null,生产仅启发式关键词兜底。
- [ ] **营销页「客户分组多价目表 即将上线」是过期文案** —— 该功能其实已完整实现,应删「即将上线」。

## 🟢 技术债 / 测试（非阻塞）

- [ ] 契约 **7 处手抄副本漂移** —— API 侧手抄 `contracts/`(如 `contract.types.ts` 的 SiteDto 缺字段);建议把 `contracts/` 提为 workspace 包同源 import。
- [ ] **组件/集成测试**(jsdom + testing-library)—— 覆盖 SiteShell 移动导航、区块渲染、门户价格展示;当前仅纯函数单测。
- [ ] **孤儿 User 清理** —— 移除末位 membership 后 User(邮箱/口令)仍留;GDPR 擦除待补。
- [ ] **表单提交自由字段 PII 精细擦除** —— `FormSubmission.data` 是自由 JSON,当前删除权未覆盖。
- [ ] **god 文件拆分** —— `ai-features.service.ts`(1100)、`sections.tsx`(1145)、`products/page.tsx`(1239)、`mock.ts`(3407)。
- [ ] **根目录文档归档** —— 17 个规划 .md 堆在根,部分过期;归 `docs/` 或标注时效。
