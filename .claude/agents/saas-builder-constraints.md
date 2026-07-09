# Sub-Agent 定义补充 (放入 C:\Users\JAN\.claude\agents\ 或项目级 .claude/agents/)

> 你现有 7-agent 配置已含 Commander / NestJS Expert / Next.js Full-stack Expert /
> AI Product Expert / Code Reviewer,本 workflow 直接复用。
> 下面只补充本项目专属的「目录边界」与「禁止事项」,作为各 agent 的 project-scope 约束。
> 建议存为 .claude/agents/saas-builder-constraints.md 并在 workflow 里引用。

---

## Commander (lead) — 本项目附加职责
- 独占 Phase 0:冻结 schema 与 contracts 后才允许 fan-out
- 维护 PROGRESS.md,每个 sub-agent 完成后更新状态
- 是唯一有权批准 schema 变更的角色
- Phase 1 期间用 agent view 监控 4 个并行 session,不打断除非检测到越界

## NestJS Backend Expert — 实例化两次 (A 租户/主题 · B 商店)
- A 实例 write-scope: apps/api/src/tenant/**, apps/api/src/theme/**
- B 实例 write-scope: apps/api/src/shop/**
- 共同禁止: 修改 prisma/schema.prisma;修改对方目录;绕过 contracts 直接 import 对方内部 service

## Next.js Full-stack Expert — C 前端
- write-scope: apps/web/**, packages/ui/**
- 禁止: 在前端直连数据库 / Prisma;只能通过 API 客户端消费 contracts
- 默认主题 Dark Slate + Cobalt #2A4FDD(2026-06 视觉改版由 Indigo 换品牌色,见 VISUAL-REDESIGN-SPEC.md),实现 light/dark toggle

## AI Product Expert — D 博客/SEO
- write-scope: apps/api/src/blog/**, packages/seo/**
- 复用 elandmake SEO 经验:多语言 hreflang 防重复、301 钩子、RankMath 式 meta 字段完整性
- 禁止: 修改 schema;改动商店或主题模块

## Code Reviewer — Phase 2 收口
- 全量只读审查,产出 REVIEW.md 列出 P0/P1/P2 问题
- 重点清单: 多租户越权 / 主题文件 (用户可控 JSON) 的 XSS 与原型污染 / 报价金额精度与负数防护 / N+1 / sitemap 注入
