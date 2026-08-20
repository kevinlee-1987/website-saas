# 文档索引

> 更新于 **2026-08-20**。
>
> 判断优先级:**代码 > 本索引 > 归档文档**。归档里的方案写的是"当初打算怎么做",
> 现行事实永远以代码和下面这几份活文档为准。

---

## 活文档(会持续更新,请信任)

| 文件 | 作用 | 什么时候看 |
| --- | --- | --- |
| [`../TODO.md`](../TODO.md) | **待办与现状的唯一事实来源** | 接手项目、决定下一步做什么 |
| [`../README.md`](../README.md) | 项目概览、目录结构、本地启动 | 第一次跑起来 |
| [`../CONTEXT.md`](../CONTEXT.md) | 平台 / 渠道 / 客户的身份与归属边界 | 碰商业模型、多租户归属时 |
| [`commercialization-workflow.md`](commercialization-workflow.md) | 商业化各节点的**验收记录** | 想知道某个能力"验收过没有、验了什么" |
| [`adr/`](adr/) | 架构决策记录 | 想知道某个结构"为什么是这样" |

## 运维(上线相关,全部是活文档)

| 文件 | 作用 |
| --- | --- |
| [`operations/deploy-runbook.md`](operations/deploy-runbook.md) | **现行部署与运维手册**(容器镜像、发布、回滚、备份演练、监控、缓存与图片管线、删除权处理) |
| [`operations/release-checklist.md`](operations/release-checklist.md) | 商业发布签署单:门禁项 + 必须人工执行的项 + 已知缺口 |
| [`operations/authz-matrix.md`](operations/authz-matrix.md) | 权限矩阵(**自动生成**,勿手改;由 `apps/api/scripts/authz-matrix.ts` 导出) |
| [`operations/perf-baseline.md`](operations/perf-baseline.md) | 性能基线(采样脚本生成,用于改动前后对比) |

## 归档([`archive/`](archive/))

已完成或已废弃的方案、执行说明、调研与历史记录。**每份文件顶部都有状态标注**
(✅ 已实施 / 📘 参考 / ⛔ 已废弃或已被取代),读之前先看那一行。

- [`archive/briefs/`](archive/briefs/) — 一次性执行说明(行业模板、区块变体、营销页、自定义 HTML 模板、已废弃的 UI 换肤)
- [`archive/specs/`](archive/specs/) — 设计与系统方案(区块变体、行业蓝图、视觉改版、已废弃的 UI 设计语言)
- [`archive/research/`](archive/research/) — 竞品调研、AI 模块建设意见
- [`archive/history/`](archive/history/) — MVP 进度台账、早期安全审查报告、**已被取代的旧部署清单**

> ⚠️ 归档里有两类**会误导**的文件,已在其顶部明确标注,这里再点一次名:
> - `archive/history/DEPLOY.md` — 早期 VPS + PM2 + Caddy 部署,**不要按它上线**,现行看 `operations/deploy-runbook.md`。
> - `archive/specs/UI-DESIGN-SPEC-给CLI.md` 与 `archive/briefs/CLI-EXEC-BRIEF-UI.md` — 那套 `--ui-*` / `--site-*` 设计语言**从未落地**,按它改前台视觉会与现有系统冲突。

---

## 通用纪律(仍然有效)

- 改 `contracts/**` 或 `prisma/schema.prisma` → **先回报 Commander**,不要自行迁移。
- 新增 Prisma 迁移后确认**时间戳排在最后**:本仓已有迁移的时间戳晚于本机时钟,
  新迁移常会排到前面,导致 fresh deploy 顺序错乱(改名 + 同步 `_prisma_migrations`)。
- 改过 `contracts/` 要跑 `npm run build:contracts`:API 侧类型与运行时值从 `contracts/dist` 再导出,
  不重新编译就会读到旧产物。
- 受控输入一律走白名单/枚举校验,非法落默认,绝不把原始串注入 DOM / class。
- AI 产物先草稿态(采用 / 重试 / 丢弃),不直接覆盖用户内容。
- 每个任务做完跑 typecheck / lint / build + 相关 e2e,确认无回归。
- **慎用 `prisma migrate reset` / reseed**:会清空 `AiUsage` / `AiCreditTxn` 审计流水
  (用量与成本记录就此消失)。核账用 `cd apps/api && npm run ai:audit`(只读)。
- **AI key 只走 DB(平台 AI 配置)或 env**;每项目独立 key + 供应商侧预算告警;
  CI / eval 永不配真 key(eval 跑 `--skip=image,site_gen` 避免烧生图额度)。

## 本地跑全量 e2e 的前提

缺任一项都会出现"大面积套件失败"的假象,先核这五条再怀疑代码:

1. 用**编译产物**起 API:`npm run build:api` 后 `node apps/api/dist/main.js`
   (`tsx src/main.ts` 不产 `emitDecoratorMetadata`,Nest DI 会崩)。
2. 测试进程要带根 `.env`(缺 `PLATFORM_ADMIN_*` 则超管登录 401,连锁拖垮大半套件)。
3. AI 相关套件要**清空真实 provider key** 走 stub。
4. `commercial-domain` 套件需 web 起在 `:3200`。
5. 改过 `contracts/` 先 `npm run build:contracts`。
