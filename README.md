# Site-Builder SAAS — 多 Agent 编排工程

B2B 建站 SAAS:多模板/主题系统 + B2B 商店(询价/报价/订单)+ 博客/SEO,
两层后台(平台总控 + 租户子后台)。技术栈:NestJS 后端 + 独立 Next.js 前端 + Prisma + PostgreSQL。

**仓库(私有):** https://github.com/kevinlee-1987/website-saas

## 一键启动 (Windows)

根目录已备好两个脚本,无需手敲命令、不弹前台窗口:

- **`start.bat`** — 双击启动:起 PostgreSQL + Redis(docker),后台静默拉起后端(:3001)与前端(:3200),日志写入 `_api.log` / `_web.log`。
- **`stop.bat`** — 双击停止:按端口结束前后端进程,并 `docker compose stop` 容器(数据保留)。

启动后访问 http://localhost:3200 。首次运行需先完成下方「启动 (Phase 0 → T0.3)」里的 `.env`、`npm i`、数据库迁移与种子。

## 目录结构

```
.
├── .claude/
│   ├── workflows/
│   │   ├── site-builder-saas.md        # 主编排 (用 /workflows 调起)
│   │   └── admin-feature-matrix.md     # 两层后台功能分工
│   └── agents/
│       └── saas-builder-constraints.md # 各 sub-agent 目录边界约束
├── contracts/                          # Phase 0 冻结的 API 契约 (tsc 通过)
│   ├── tenant.contract.ts
│   ├── theme.contract.ts
│   ├── shop.contract.ts
│   └── blog.contract.ts
├── prisma/
│   ├── schema.prisma                   # 冻结的数据模型
│   └── seed.ts                         # T0.3 种子数据
├── apps/
│   ├── api/                            # NestJS 后端 (A/B/D 在此各占子目录)
│   └── web/                            # Next.js 前端 (C: platform/admin/site)
├── packages/                           # 共享包 (seo / ui 等)
├── docker-compose.yml                  # PostgreSQL + Redis
├── .env.example
├── TODO.md                             # 待办与现状的唯一事实来源
└── docs/                               # 文档:活文档 + archive/(已归档,带时效标注)
    └── README.md                       # 文档索引,从这里进
```

## 启动 (Phase 0 → T0.3)

```bash
cp .env.example .env          # 按需改密码/域名
docker compose up -d          # 起 PG + Redis,等 healthcheck 通过
npm i                         # 装依赖 (含 prisma / tsx / bcryptjs)
npx prisma migrate dev --name init
npx prisma db seed            # 写入 1 平台管理员 + 2 模板 + demo 租户
```

种子完成后:平台管理员见 .env;租户 OWNER = owner@demo.com / demo1234。

## 两种运行模式

### Claude Code CLI (主场,推荐用于实际开发)
真正的多 agent 并行编排在这里。Phase 0 完成后:
```bash
/workflows site-builder-saas
```
Commander 会按 `docs/archive/history/PROGRESS.md`(MVP 阶段台账,已归档)先 fan-out 批次一 (A+C),验证主链路后再放批次二 (B+D)。
当前待办以 `TODO.md` 为准。
用 `claude agents` 打开 dashboard 监控各并行 session。
注意 Max 5x 配额:批次内并行 2–3 session,勿一次全开。

### Claude Cowork (辅助)
Cowork 适合:读 `TODO.md` 跟进度、生成部署文档、处理跨文件零散任务、当"项目经理"看板。
但 Cowork 没有 CLI 的多 session fan-out 编排能力,实际并行建站仍走 CLI。
两者共享同一套文件,Cowork 改的进度 CLI 能读到,反之亦然。

## 部署目标
VPS + PM2 (非 Vercel)。Phase 2 收口后产出 docker compose 生产配置 + PM2 ecosystem。
```
