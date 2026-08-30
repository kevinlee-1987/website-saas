# 生产部署、回滚与灾备 Runbook

## 目标与责任边界

- 初始 SLO：月可用性 99.9%，数据库 RPO 1 小时、RTO 4 小时。
- PostgreSQL、Redis、S3 兼容对象存储和 Cloudflare 使用托管服务；应用容器不保存业务数据。
- 托管 PostgreSQL 的 PITR/快照承担 1 小时 RPO；每日逻辑备份承担供应商故障、误操作和跨环境恢复。
- `RELEASE_SHA` 必须是构建镜像的完整 Git SHA，镜像不得复用可变 `latest` 标签。

## 首次上线前

1. 从 `.env.production.example` 建立密钥管理系统中的生产配置，不提交 `.env.production`。
   模板内所有 `replace-*` 都是 fail-fast 占位值，任何一个未替换都会阻断生产启动。
2. 将 `JWT_SECRET`、`METRICS_TOKEN`、平台初始密码和供应商密钥生成为独立随机值。
3. 开启托管 PostgreSQL 自动备份与 PITR，并把备份复制到不同账号或区域。
4. S3 bucket 开启版本控制、生命周期和最小权限；生产环境不允许回退到本地 `uploads/`。
5. Cloudflare/LB 只把 `/metrics` 暴露到监控网络；抓取时发送 `Authorization: Bearer <METRICS_TOKEN>`。
6. 将 `monitoring/prometheus.yml` 与 `monitoring/alerts.yml` 接入现有 Prometheus/Alertmanager，并配置真实通知接收人。

API 在 `NODE_ENV=production` 下会检查关键配置，缺少域名、HTTPS 来源、持久存储、Cloudflare、代理、监控 token 或发布 SHA 时拒绝启动。

## 生产库的初始数据(seed 分层)

生产**必须**灌平台级数据,否则新租户开通时没有模板可选:

```bash
NODE_ENV=production PLATFORM_ADMIN_PASSWORD='<强口令>' npx prisma db seed
```

`NODE_ENV=production` 时 seed 只灌 **平台超管 + 8 套模板**,并**自动跳过 demo 示范站**。
跳过的原因:demo 站的 OWNER 是源码里写死的 `owner@demo.com / demo1234`,
一旦进生产库就是一个人尽皆知的弱口令后门,且它是某租户的 OWNER(能改站点、看该租户买家 PII)。

- 非生产环境(本地 / CI)照旧灌完整 demo 站,e2e 依赖它。
- 要在生产给客户看演示,请正常开通一个租户并设强口令,**不要**复用 demo 账号。
- 跑完确认:`SELECT count(*) FROM "User" WHERE email='owner@demo.com';` 应为 **0**。

## 前端构建的 mock 护栏

`NEXT_PUBLIC_USE_MOCK` 是 **构建期** 变量,会被编译进产物、运行时改不了。
若误带 `1` 上线:登录页预填 demo 凭据、全站走内存假数据 —— 等同于公开后台,
而且页面看起来一切正常,冒烟测试很难发现。API 侧的生产 fail-fast 管不到 web 构建期变量,
因此护栏放在 `apps/web/next.config.mjs`:**生产构建时检测到 `=1` 直接构建失败**。

确需构建离线演示版时显式设 `ALLOW_MOCK_BUILD=1`(构建日志会打印醒目警告)。

## 标准发布

以下命令在仓库根目录执行；Compose 的变量插值文件要显式传入：

```sh
export RELEASE_SHA="$(git rev-parse HEAD)"
docker compose --env-file .env.production -f docker-compose.production.yml build
docker compose --env-file .env.production -f docker-compose.production.yml up -d migration
docker compose --env-file .env.production -f docker-compose.production.yml up -d api web
```

发布顺序固定为：构建不可变镜像 → 执行 forward-only migration → migration 成功后启动 API → readiness 通过后启动 Web。`migration` 非零退出会阻断 API 更新。

发布后检查：

```sh
curl -fsS https://api.example.com/health
curl -fsS https://api.example.com/health/ready
curl -fsS -H "Authorization: Bearer $METRICS_TOKEN" https://api.example.com/metrics
```

验收要求：`/health` 的 `release` 等于本次 SHA；`/health/ready` 同时返回 `db=up`、`migration=up` 和预期的 `requiredMigration`；登录、建站、公开站点和表单提交各做一次 smoke test。

## 数据库变更纪律

- Prisma migration 只前进，不在生产执行 `migrate dev`、`db push` 或 `migrate reset`。
- 使用 expand/contract：先增加可空列/新表并保持旧版本可运行，再发布双读/双写或回填，最后在后续版本删除旧结构。
- 每次新增生产必需 migration 时，API `prebuild` 会从 `prisma/migrations` 自动生成 readiness 的迁移头；如部署显式设置 `REQUIRED_MIGRATION`，则仍需同步到新头。
- 大表回填拆成可重入批次，不把长时间数据搬运塞进启动 migration。

## 回滚

触发条件：5xx 持续超过 2%、关键流程失败、错误率持续升高，或 readiness 在发布后两分钟内不能恢复。

1. 停止继续扩容或滚动发布，记录当前/上一版本 SHA、告警时间和 request ID。
2. 如果 migration 未开始或失败，修复 migration 后前进；禁止直接修改 Prisma migration 历史。
3. 如果 migration 已成功且向后兼容，把 API/Web 镜像标签切回上一 SHA，再验证 `/health/ready` 和 smoke test。
4. 如果变更不向后兼容，不回滚应用；发布修复版本或 forward-fix migration。
5. 只有数据破坏事故才从 PITR/备份恢复；先恢复到隔离数据库验证，再按事故流程切换，不能覆盖仍在写入的生产库。

## 备份与恢复演练

每日逻辑备份：

```sh
DATABASE_URL="$DATABASE_URL" \
BACKUP_DIR=/var/backups/site-builder \
BACKUP_RETENTION_DAYS=14 \
sh scripts/ops/backup-postgres.sh
```

脚本先写 `.partial`，通过 `pg_restore --list` 后才原子提升为正式备份，并写 SHA-256。备份目录应由独立备份代理加密上传到异地对象存储，生产主机本地副本不算灾备。

每周恢复演练：

```sh
ADMIN_DATABASE_URL="postgresql://backup_verifier:***@db:5432/postgres?sslmode=require" \
REQUIRED_MIGRATION="20260822010000_add_domain_txt_prevalidation" \
sh scripts/ops/verify-postgres-backup.sh /var/backups/site-builder/sitebuilder-YYYYMMDDTHHMMSSZ.dump
```

恢复脚本只创建随机命名的临时数据库，校验 checksum、archive、关键表和必需 migration，最后强制删除临时库。演练结果、耗时、备份时间点和数据计数要进入运维记录；失败即告警，不能等到事故时再验证。

Windows 本地验收可运行：

```powershell
powershell -ExecutionPolicy Bypass -File scripts/ops/verify-local-backup.ps1
```

## 监控与告警

- 外部探测 `/health`；编排器使用 `/health/ready`，迁移落后或 DB 不通时停止接流量。
- Prometheus 抓取 `/metrics`，标签只含 method 与 status class，避免把 URL、租户或用户写进高基数标签。
- 默认规则：连续 2 分钟不可抓取为 critical；10 分钟 5xx >2% 或平均延迟 >1s 为 warning。
- Sentry/日志采集需以 `requestId`、`release`、租户 ID 串联；日志不得写 JWT、密码、供应商 key 或完整表单 PII。
- 每条告警必须有值班接收人、升级路径和处置记录；仓库规则文件本身不等于告警已经送达。

## 缓存与图片管线（节点 7.3）

- **必须配 `REDIS_URL`。** 多实例部署下没有 Redis，公开读缓存退化成每个实例各自的进程内缓存：
  A 实例发布只失效 A 的缓存，B 实例最长还会返回 `PUBLIC_CACHE_TTL` 秒的旧内容。启动日志会打印
  当前形态（`Redis(多实例一致失效)` / `进程内回退`），上线后先确认这一行。
- 失效是**按租户代际号**做的（`INCR sb:gen:{tenantId}`），不扫键不删键。Redis 掉线时读写退化为
  「TTL 缓存」，不会串租户，也不会让业务报错；恢复后自动继续。
- Redis 可以随时清空（`FLUSHDB`）：缓存无持久价值，最坏结果是一轮回源。
- `PUBLIC_CACHE_TTL` 默认 60 秒，是「失效漏喊」的兜底上限，不是主要新鲜度手段；
  真正的新鲜度靠写后失效。要临时排障可设 `PUBLIC_CACHE_DISABLED=1` 整体关掉。
- CDN：公开读响应带 `s-maxage` / `stale-while-revalidate` 与 `Vary: Host`。**边缘必须按 Host 分桶**，
  否则会把 A 租户的页面发给 B 租户的域名。边缘缓存不参与发布失效，故 `s-maxage` 与本层同为短 TTL；
  要「发布即刷边缘」需接 CDN 的 purge API（尚未接入）。
- 媒体文件（`/uploads/**` 与对象存储同 key）带 `max-age=31536000, immutable`：文件名是 UUID，
  内容永不原地改写，改图即新 key。**不要**在对象存储里原地覆盖同名文件，否则 CDN 会长期返回旧图。
- 图片派生（THUMB/MEDIUM/LARGE 三档 WebP）走后台任务队列：上传只入队不阻塞。
  后台「任务」页可见 `media.derivatives` 的失败与重试；媒体库里转码中显示「转码中…」，
  重试耗尽显示「转码失败」，此时前台自动回退原图，不影响可用性。
- 换对象存储 / 换 CDN 域名后，历史 `MediaAsset.url` 与派生图 url 是写死的绝对地址，需要批量改写或保留旧域名解析。

## 删除权处理(GDPR 第 17 条 / PIPL 第 47 条)

数据主体来信要求删除时,由租户 OWNER 在后台执行。**先预览、再执行**,两步都留在
`/admin/compliance` 下,且只有 OWNER 有权限。

```
GET  /admin/compliance/erasure-preview?email=<邮箱>   # 只读,看会动到哪些数据
POST /admin/compliance/erase { email, confirmEmail }  # 执行;confirmEmail 必须一致
```

执行后返回各类数据的处理条数,**请把这个报告留档**——它是"确实处理过该请求"的证据。

### 会被删除/抹除的

| 数据 | 处理方式 | 说明 |
| --- | --- | --- |
| 买家账号 Customer | 整行删除 | 账号本身即个人数据;软停用(DISABLED)不满足删除权 |
| 询价 Quote | `buyerName`/`buyerEmail` 洗成 `[已删除]` | 单据与金额是商业记录,保留行、只抹人 |
| 表单提交 FormSubmission | `data` 整体清空 + 打 `erasedAt` | 自由 JSON,任何键都可能是 PII,只能整体清 |
| CRM 线索 Lead | 姓名/邮箱/公司/电话抹除 | **这是最容易漏的一处**:线索是前两者的派生副本,不抹就是假删除 |
| 线索流水 LeadActivity | 仅清空**正文里确实出现该邮箱**的那几条 | 无差别清空会把"何时联系、谈到哪一步"一并抹掉,属于过度删除 |

匹配一律**限定在当前租户内**且不区分大小写;表单 `data` 是递归扫描所有字符串值,
因为邮箱可能落在任何自定义键(`email` / `contact_email` / `邮箱` …)甚至嵌套层里。

### 有意**不**删除的(需在隐私政策里写明)

- **审计日志 AuditEvent**:只追加、不可改删是这套系统的安全前提(节点 6.2)。
  其中的 `actorEmail` 属于安全审计的合法利益/法律义务例外。
  **必须在隐私政策里声明其保留期限**,并按期清理,否则"永久保留"本身站不住。
- **订单与金额 Order**:商业与税务记录,不含姓名邮箱,不属于删除范围。
- **备份**:历史备份里仍含被删数据,按备份轮换周期自然过期。
  收到删除请求时应记录时间,若期间发生恢复演练/真实恢复,需重跑一次擦除。

### 成员离开时的孤儿账号

移除 membership 后,若该 User 在**任何租户与渠道**都不再有归属,User 行(邮箱 + 口令哈希)
与其 MFA 恢复码会一并删除 —— 否则会留下一条无法登录任何工作区、却仍可识别到自然人的记录。
接口回传 `orphanUserRemoved` 标明是否发生了这一步。
该用户在 CRM 里的历史归属(负责人/操作人)会置空,不影响业务数据完整性。

## 每月检查

- 恢复演练在 RTO 内完成，PITR 最早恢复点满足 RPO。
- 无 pending migration，生产 `requiredMigration` 与代码一致。
- 随机抽查一个旧 SHA 能被重新拉取，回滚步骤仍可执行。
- 检查 TLS、域名验证、S3 生命周期、数据库容量、Redis 内存和告警通知链路。
- 审计日志按隐私政策声明的保留期限清理(见「删除权处理」);核对期间的删除请求是否都留了处理报告。
