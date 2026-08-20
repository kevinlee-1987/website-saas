> **归档文档 · ⛔ 已被取代** ·  归档于 2026-08-20
>
> **这是早期的 VPS + PM2 + Caddy 子域名部署清单,不要按它上线。**现行部署以 `docs/operations/deploy-runbook.md` 为准(容器镜像 + `docker-compose.production.yml`+ migration 阻断 + readiness + 备份恢复演练),自定义域名也早已不是「后置功能」。保留本文件仅为回溯早期部署形态。
>
> 文档索引见 [`docs/README.md`](../../README.md)。
>
> 正文里提到的其它 `.md` 也已一并归档到 `docs/archive/` 下(briefs / specs / research / history),按文件名去对应子目录找即可。
>
> 以下为原文,未作改动。

---

# 部署清单 — Site-Builder SAAS(VPS + PM2 + Caddy)

> 目标:子域名预览站上线(`{slug}.你的主域.com` 直接出客户站点)。线下付款、销售手动开通。
> 自定义域名(客户自有域名)是后置功能,本清单先把**子域名模式**跑通。

---

## 0. 架构拓扑(推荐:同源反代,免 CORS)

```
                          Caddy (443, 自动 TLS)
   domain / *.domain ──┬── /api/*  ──(去掉 /api 前缀)──▶ API   localhost:3001
                       └── 其余     ───────────────────▶ Web   localhost:3200
```

- **租户解析靠 Host**:访问 `acme.你的主域.com` → 中间件从 Host 取 `acme` → 命中租户(代码已支持,见 `tenant-resolve.middleware.ts`)。
- **同源**:前端 `NEXT_PUBLIC_API_BASE=/api`,浏览器请求 `acme.domain/api/...` 与页面同源 → **不触发 CORS**,无需维护跨域白名单。
- 平台总控在主域 `你的主域.com/platform`(无租户上下文);租户后台 `acme.你的主域.com/admin`;对外站点 `acme.你的主域.com/site`。

> 若你坚持 API 独立域名(如 `api.domain`),则前端 `NEXT_PUBLIC_API_BASE=https://api.domain`,且需把 `CORS_ORIGINS` 改成允许 `*.主域`(当前是精确匹配列表,通配子域名需把 `main.ts` 的 cors origin 改成函数判断 `endsWith('.主域')`)——比同源反代多一步,故推荐上面的同源方案。

---

## 1. 前置

- VPS(Ubuntu 22.04+),Node 20+,PostgreSQL 16(或用 docker-compose 里的 PG),Caddy 2。
- 一个主域名,DNS 可加**泛解析**记录。

## 2. DNS

```
A     你的主域.com        ▶ VPS_IP
A     *.你的主域.com       ▶ VPS_IP     # 泛解析:所有租户子域名
```

## 3. 泛域名 TLS 证书

Caddy 对**单层子域名** `*.你的主域.com` 需要 **DNS-01 验证**(HTTP 验证不支持通配)。用对应 DNS 商的 Caddy 插件(以 Cloudflare 为例):

```
# 用带 dns 插件的 Caddy(xcaddy build --with github.com/caddy-dns/cloudflare)
```

`/etc/caddy/Caddyfile`:

```caddy
{
    email you@your-domain.com
}

你的主域.com, *.你的主域.com {
    tls {
        dns cloudflare {env.CF_API_TOKEN}   # 泛证书走 DNS 验证
    }

    # API:去掉 /api 前缀转发到 NestJS(API 路由是裸路径 /auth /admin /site /platform)
    handle_path /api/* {
        reverse_proxy localhost:3001
    }

    # 上传的静态文件(可选:也可让 API 直接服务)
    # /uploads 由 API 提供,已含安全响应头,无需额外配置

    # 其余全部交给 Next.js
    handle {
        reverse_proxy localhost:3200
    }
}
```

> 子域名预览只需 `*.你的主域.com` **一张泛证书**;客户自有域名才需逐域名签证(后置功能)。

## 4. 环境变量(根 `.env`)

```dotenv
# 数据库(生产建议独立 PG 实例/账号)
DATABASE_URL="postgresql://user:pass@127.0.0.1:5432/sitebuilder?schema=public"

# 认证:必须 >=32 字符高强度随机值,否则 API 启动期 fail-fast 拒绝启动
# 生成: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
JWT_SECRET="<48字节随机串>"
JWT_EXPIRES_IN="7d"

# 多租户:子域名 = {slug}.{ROOT_DOMAIN}
ROOT_DOMAIN="你的主域.com"

# 平台超管(首个账号,seed 用;销售账号后续在 /platform/staff 里建)
PLATFORM_ADMIN_EMAIL="you@your-domain.com"
PLATFORM_ADMIN_PASSWORD="<强口令>"

# CORS:同源反代方案下用不到(留默认即可);仅独立 API 域名方案才需配
CORS_ORIGINS="https://你的主域.com"

# 反代限流:生产在 Caddy/nginx/CDN 之后必须设(常用 1 = 信任最近一层反代),
# 否则限流按反代 IP 计桶,所有访客共享一个桶(公开询价 10/min 会被合法流量打满)。
# 本地直连开发不要设,避免客户端伪造 X-Forwarded-For 绕过限流。
TRUST_PROXY="1"
```

前端 `apps/web/.env.local`(或同名环境变量):

```dotenv
# 同源反代:指向 /api,免跨域
NEXT_PUBLIC_API_BASE="/api"
# 走真实后端(=1 才是离线 mock)
NEXT_PUBLIC_USE_MOCK="0"
```

## 5. 构建

```bash
npm ci                      # 根 + 各 workspace 依赖(如未用 workspaces,分别在 apps/api、apps/web 装)
npm run build               # 根脚本:build:seo → build:api → build:web(一键)
```

## 6. 数据库迁移 + 初始化超管

```bash
npx prisma migrate deploy   # 生产用 deploy(应用已有迁移,不会重置数据)
npx prisma db seed          # 建平台超管 + 2 模板 + 示例租户/内容
```

> 生产首发若不想要示例 demo 租户/产品,可精简 `prisma/seed.ts` 只保留「平台超管 + 模板」。

## 7. PM2 起服

`ecosystem.config.js`(放仓库根):

```js
module.exports = {
  apps: [
    {
      name: 'sb-api',
      cwd: './apps/api',
      script: 'dist/main.js',
      env: { NODE_ENV: 'production', PORT: '3001' },
    },
    {
      name: 'sb-web',
      cwd: './apps/web',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3200',
      env: { NODE_ENV: 'production' },
    },
  ],
};
```

```bash
pm2 start ecosystem.config.js
pm2 save && pm2 startup     # 开机自启
sudo systemctl reload caddy
```

## 8. 验收冒烟(上线后)

1. `https://你的主域.com/platform` → 超管登录 → 开通一个租户 `acme`(销售也可,用 SALES 账号)。
2. (我们或客户)在 `https://acme.你的主域.com/admin` 配模板/主题、建产品上架、发文章。
3. 客户访问 **`https://acme.你的主域.com/site`** 确认视觉 + 功能(产品浏览、询价提交、博客)。
4. `https://acme.你的主域.com/site/sitemap.xml` 正常,`robots.txt` 正常。

## 9. 运维须知

- **健康检查**:`GET /health`(liveness,进程存活即 200,免鉴权/免限流)、`GET /health/ready`
  (readiness,探 DB,不通 → 503)。PM2 `max_restarts` / Caddy 上游探活 / uptime 监控指向 `/health`;
  接流判定用 `/health/ready`。
- **错误上报**:未捕获 5xx 会记结构化堆栈日志(`[Exception]` + `[HTTP]` 同 `reqId` 串联)。
  接 Sentry:`cd apps/api && npm i @sentry/node`,并在 `.env` 填 `SENTRY_DSN`(留空则仅日志、不上报)。
- **访问日志**:4xx/5xx 恒输出结构化 JSON(reqId/method/path/status/ms/租户);`LOG_HTTP=1` 打全部请求
  (接入日志采集/ELK 时开)。每个响应带 `x-request-id`,便于工单排障串联。
- **JWT_SECRET 轮换**会使所有已登录会话失效(需重新登录)——生产轮换需提前通知。
- **登录限流** 5 次/分钟/IP;批量自动化测试用 `THROTTLE_DISABLED=1`(仅测试环境,生产勿设)。
- **媒体上传**落 `apps/api/uploads/{tenantId}/`;生产建议挂独立磁盘卷或接对象存储(后置)。
- **备份**:定期 `pg_dump` + `uploads/` 目录。
- **安全基线**:REVIEW.md 的 P0/P1/P2 已全部修复;详见该文件。

## 10. 自定义域名(Cloudflare for SaaS)—— 代码已就绪,需配 CF

应用层已实现:`/admin/domains` 绑定页 + Domain CRUD + `CloudflareService`(调 CF Custom Hostnames API)+ 中间件 Host→租户反查。生效需在 Cloudflare 侧配置:

1. **平台主域名托管到 Cloudflare**(建 zone),开通 **Cloudflare for SaaS / Custom Hostnames**(付费 add-on,按自定义域名计费)。
2. 在该 zone 配 **Fallback Origin** = 指向本服务器的一个主机名(如 `origin.你的主域.com`,A 记录到 VPS),供 CF 回源。
3. 建一个 **API Token**(权限:该 zone 的 SSL and Certificates / Custom Hostnames 编辑),填入根 `.env`:
   ```dotenv
   CF_API_TOKEN="<token>"
   CF_ZONE_ID="<zone id>"
   CF_FALLBACK_ORIGIN="origin.你的主域.com"   # 展示给客户做 CNAME 目标
   ```
   (三者留空 → 后端 stub 模式,不调 CF,仅本地开发用。)
4. 客户流程:租户后台「域名」添加 `www.acme.com` → 按页面提示把该域名 **CNAME 指向 `CF_FALLBACK_ORIGIN`** → CF 自动签发证书 → 后台点「刷新状态」变「已生效」→ 该域名访问即命中此租户站点。
5. **回源 Host 透传**:CF 回源时保留原始 Host(默认),本服务中间件按 Host 反查 `Domain`(status=ACTIVE)→ 租户。无需额外反代改动(Caddy 那段 `*.主域` 配置照旧服务子域名;自定义域名流量经 CF 边缘进来)。

> 注:本地/无 CF 时,自定义域名功能走 stub(可演示 UI 与 Host 路由,但不会有真证书)。真实签证与访问需上面 1-3 配好。

## 11. 对象存储 + CDN(任意 S3 兼容)—— 代码已就绪,需配凭证

媒体上传抽象为 `StorageService`,**支持任意 S3 兼容服务**(Cloudflare R2 / AWS S3 / DigitalOcean Spaces / Backblaze B2 / Vultr / Linode / 自建 MinIO / 阿里 OSS / 腾讯 COS 等,**含很多 VPS 自带/赠送的对象存储**)。配齐 `S3_*` 用对象存储,否则回退本地磁盘。

1. 在你选的服务商建 **桶** + **Access Key/Secret**。
2. 桶开**公开读**,最好绑一个自定义域名(如 `media.你的主域.com`)并挂 CDN → 即得边缘缓存(CDN 那一环)。
3. 根 `.env` 填(各家 endpoint 见 `apps/api/src/media/storage.service.ts` 顶部注释):
   ```dotenv
   S3_ENDPOINT="<厂商 endpoint>"      # AWS S3 可空;R2: https://<acct>.r2.cloudflarestorage.com
   S3_REGION="auto"                   # AWS 填具体 region
   S3_ACCESS_KEY_ID="<key>"
   S3_SECRET_ACCESS_KEY="<secret>"
   S3_BUCKET="sitebuilder-media"
   S3_PUBLIC_BASE="https://media.你的主域.com"
   S3_FORCE_PATH_STYLE=""             # 自建 MinIO 等需要时填 1
   ```
   (留空 → 本地磁盘回退,仅本地/开发。)
4. 切换后:新上传直接进对象存储,`MediaAsset.url` 存绝对 CDN url;老 `/uploads` 本地文件如需迁移写个一次性脚本搬到桶里(MVP 可新老并存)。
5. **换厂商零改码**:只改 `.env` 的 `S3_ENDPOINT`/凭证即可(代码 S3 兼容、endpoint 可配)。VPS 赠送的对象存储一般给你 endpoint + key/secret + bucket,照填即可。

## 12. 其余后置项
- 平台「改套餐」、邮件通知、图片实时裁剪/压缩(Cloudflare Images 或 Worker)、页面 ISR/边缘缓存、sitemap index 分片(超大租户)。
