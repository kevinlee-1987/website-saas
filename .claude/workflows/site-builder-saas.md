# Workflow: Site-Builder SAAS (B2B 多模板建站平台 MVP)

> 调起方式: 在项目根目录运行 `/workflows site-builder-saas`
> 形态: 层级编排 (Commander = lead agent,fan-out 给专家 sub-agent)
> 目标: 一次性产出可运行的 MVP,覆盖 多模板/主题系统 + B2B 商店 + 博客SEO 三大模块

---

## 架构铁律 (所有 agent 必须遵守)

1. **数据契约单点来源**: 只有 Commander 在 Phase 0 能改 `prisma/schema.prisma` 和 `contracts/` 下的 API 契约。Phase 1 之后任何 agent 要改 schema,必须停下来回报 Commander,不得自行迁移。
2. **共享文件系统,隔离目录**: 每个专家 agent 只在自己负责的目录写代码,不跨目录修改他人文件。跨模块调用一律走 `contracts/` 里定义的接口。
3. **模板系统是耦合高发区**: 主题文件 schema (ThemeConfig / TemplateRegistry) 必须在 Phase 0 冻结,商店和博客都依赖它渲染,绝不能并行乱动。
4. **每个 Phase 结束必须产出可验证物**: 编译通过 + 该模块的最小冒烟测试通过,才进下一 Phase。

---

## Phase 0 — 数据契约与骨架冻结 (Commander 独占,串行)

**唯一执行者: Commander**,不 fan-out,避免数据模型撞车。

产出物:
- `prisma/schema.prisma` — 含以下核心模型:
  - 多租户: `Tenant`, `User`, `Membership`(B2B 角色: OWNER/ADMIN/EDITOR/VIEWER)
  - 站点与模板: `Site`, `Template`, `ThemeConfig`, `TemplateRegistry`
  - 商店: `Product`, `ProductVariant`, `Category`, `Quote`, `QuoteItem`, `Order`, `OrderItem`
  - 博客: `Post`, `PostCategory`, `Tag`, `SeoMeta`
- `contracts/` — 每个模块对外暴露的 NestJS DTO + OpenAPI 草案 (theme.contract.ts / shop.contract.ts / blog.contract.ts / tenant.contract.ts)
- `ARCHITECTURE.md` — 模块边界图、依赖方向 (前端 → BFF → 各 NestJS 模块)
- `PROGRESS.md` — 12 项任务清单,标记每项归属哪个专家

完成判定: `npx prisma migrate dev` 成功 + `contracts/` 全部通过 tsc 类型检查。

---

## Phase 1 — 并行实现 (Commander fan-out → 4 专家)

Commander 验证 Phase 0 产出后,并行 dispatch 以下 4 个 sub-agent。
各自独立 session,共享文件系统,只写各自目录。

### Sub-agent A — NestJS Backend Expert · 多租户 + 主题引擎核心
- 目录: `apps/api/src/tenant/`, `apps/api/src/theme/`
- 任务:
  - 多租户中间件 (子域名/header 解析 tenant,注入 Prisma 作用域)
  - RBAC 守卫 (基于 Membership 角色)
  - 主题引擎: ThemeConfig CRUD、TemplateRegistry 注册/切换、主题文件 (JSON tokens + 资源引用) 的存取与版本化
- 依赖: contracts/theme.contract.ts, tenant.contract.ts
- 验证: tenant 隔离单测 + 主题切换 e2e (切换后渲染数据正确)

### Sub-agent B — NestJS Backend Expert · B2B 商店系统
- 目录: `apps/api/src/shop/`
- 任务:
  - Product/Variant/Category CRUD
  - B2B 报价流: Quote → QuoteItem(可复用你 OEM Sales Agent 的 Incoterms 计价思路)→ 转 Order
  - 订单状态机 (draft/submitted/confirmed/shipped)
- 依赖: contracts/shop.contract.ts;调用 tenant 作用域但不改 tenant 代码
- 验证: 报价转订单 e2e + 价格计算单测

### Sub-agent C — Next.js Full-stack Expert · 独立前端 + 模板渲染
- 目录: `apps/web/`
- 任务:
  - 前端独立工程 (Next.js,消费 NestJS API,SSR/ISR)
  - 模板渲染层: 读 ThemeConfig + TemplateRegistry 动态换肤 (Dark Slate + Indigo 作为默认主题,light/dark toggle)
  - 站点管理后台壳 + 商店前台页 + 博客前台页 (页面骨架,数据接 mock contract 先跑通)
- 依赖: 全部 contracts/;**不直连数据库,只走 API**
- 验证: 三类页面在默认模板下渲染通过 + 换肤无白屏

### Sub-agent D — AI Product Expert · 博客 + SEO 内容引擎
- 目录: `apps/api/src/blog/`, `packages/seo/`
- 任务:
  - Post/Category/Tag CRUD + 草稿/发布状态
  - SeoMeta 模块 (title/description/og/结构化数据 JSON-LD)
  - sitemap.xml / robots 生成器 (复用你 elandmake.com SEO 整治经验:多语言重复防护、301 映射钩子)
- 依赖: contracts/blog.contract.ts
- 验证: 发布一篇文章 → sitemap 含该 URL + meta 字段完整

---

## Phase 2 — 集成与收口 (Commander + Code Reviewer)

- Commander: 把前端从 mock contract 切到真实 API,跑通三大模块端到端
- Code Reviewer: 全量审查 — 多租户越权、SQL 注入、N+1、主题文件 XSS、报价计算边界
- 产出: 一个能本地 `docker compose up` 起来的完整 MVP + README 部署说明 (目标 VPS + PM2,非 Vercel)

完成判定: 三条主链路冒烟全过
1. 新建租户 → 选模板 → 换肤 → 站点可访问
2. 后台建商品 → 前台询价 → 生成报价 → 转订单
3. 写博客 → 发布 → sitemap/SEO meta 正确

---

## Commander 中途检查点 (防跑偏)

- Phase 1 每个 sub-agent 启动后 30% / 70% 进度时,Commander 抽查其是否动了不属于自己的目录或 schema
- 发现任一 agent 试图改 prisma/schema.prisma → 立即暂停该 agent,人工确认后再续
