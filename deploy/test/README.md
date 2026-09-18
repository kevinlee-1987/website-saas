# 测试环境部署(单机)

目标机:`43.161.195.248`(SSH 别名 `web-site`),Ubuntu 26.04,2 核 3.6GB。
**这是测试机,不是生产。** 真上线用仓库根的 `docker-compose.production.yml`。

## 与生产方案的差别,以及为什么

| 项 | 生产 | 测试机 | 原因 |
|---|---|---|---|
| PostgreSQL / Redis | 托管服务 | 同机容器 | 省账号;代价是没有时间点恢复 |
| 对象存储 | S3 兼容托管 | 不装,走本地 `uploads/` | 未配 S3 时 API 自动回退并经 `/uploads` 暴露 |
| `NODE_ENV`(API) | `production` | `staging` | 跳过生产硬校验,允许 AI 与邮件走 stub,不用开 Cloudflare/Resend/AI 账号 |
| 证书 | 泛证书 + DNS-01 | 逐主机名签发 | sslip.io 不提供 DNS API,签不了泛证书 |
| 镜像 | CI 构建 | 本地构建后传 tar | 2 核 3.6GB 跑 Next 生产构建会 OOM |

## 一个必须守住的点

`NODE_ENV=staging` 时 seed **不会**跳过 demo 示范站,而 demo 站的 OWNER 是源码里写死的
`owner@demo.com / demo1234`。公网机器上灌进去就是一个人尽皆知的后门。

**灌数据时必须显式用 `NODE_ENV=production` 跑 seed**,它只灌平台超管 + 模板。
跑完务必核对:`SELECT count(*) FROM "User" WHERE email='owner@demo.com';` 应为 `0`。

## 部署步骤

```bash
# 1. 本地构建并导出(RELEASE_SHA 必须是完整 40 位 git SHA)
SHA=$(git rev-parse HEAD)
RELEASE_SHA=$SHA DATABASE_URL=postgresql://placeholder/build \
  NEXT_PUBLIC_API_BASE=/api \
  NEXT_PUBLIC_DEMO_SITE_URL=https://demo.43.161.195.248.sslip.io/site \
  NEXT_PUBLIC_CONTACT_URL=mailto:kevin@kevinlee87.com \
  ENV_FILE=.env.production.example \
  docker compose -f docker-compose.production.yml build
docker save site-builder-{api,migration,web}:$SHA | gzip -1 > site-builder.tar.gz

# 2. 传到服务器
scp deploy/test/{docker-compose.yml,Caddyfile} web-site:/opt/site-builder/
scp -C site-builder.tar.gz web-site:/opt/site-builder/

# 3. 服务器上生成配置(密钥在本地生成,不经仓库)
ssh web-site '/opt/site-builder/gen-env.sh <SHA> 43.161.195.248.sslip.io kevin@kevinlee87.com'

# 4. 载入镜像并起服务
ssh web-site 'cd /opt/site-builder && gunzip -c site-builder.tar.gz | docker load && docker compose up -d'
```

## 传镜像时的坑

`scp` 传 300MB 级的包会被中断且**不报错**:文件大小看着差不多,`docker load`
才报 `invalid compressed data` / `short read`。2026-09-18 踩到一次,服务器上少了 52KB。
**传完必须比对 md5,不要只看文件大小**:

```bash
md5sum site-builder.tar.gz                      # 本地
ssh web-site 'md5sum /opt/site-builder/site-builder.tar.gz'   # 服务器
```

上行带宽有限时 300MB 要传十几分钟,等它真的结束再 `docker load`。

## 换成真实域名时

1. 域名 A 记录指向 `43.161.195.248`。
2. 重跑 `gen-env.sh <SHA> <新域名> <邮箱>`。
3. `NEXT_PUBLIC_DEMO_SITE_URL` 是**构建期**变量,换域名要重新构建 web 镜像。
   其余(canonical / sitemap / 结构化数据)读运行时的 `APP_PUBLIC_BASE`,不用重建。
4. 租户子域要逐个加进 `.env` 的 `SITE_HOSTS`(逗号分隔)后 `docker compose restart caddy`;
   真实域名可以改用泛证书 + DNS-01,就不必逐个列了。
5. **域名商那边要加泛解析**:主机名 `*`、类型 A、指向服务器 IP。
   这个产品按子域名分租户,没有泛解析则 `<租户>.域名` 全部解析不到。

## 关于收录

`SITE_INDEXABLE` 默认 `0`:robots.txt 整站 Disallow + 页面级 meta noindex 双保险。
测试部署跑在正式域名上,内容却是半成品(法律页草稿、Demo 链接占位、AI 走 stub),
这时被收录,真上线要处理重复内容和留在索引里的草稿条款。
**正式上线时改为 `1` 并重启 web。**

## 真上线前还缺的

- 隐私政策法务定稿(注册页采集 PII,发布清单把它列为阻塞项;法律页目前是 noindex)
- Cloudflare 令牌(租户自定义域名要用)、Resend 密钥、AI 服务商密钥
- 托管 PostgreSQL + PITR + 异地备份
- 轮换平台超管口令
