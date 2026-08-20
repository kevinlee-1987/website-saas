# 性能基线(节点 7 验收)

> 由 `apps/api/scripts/perf-baseline.ts` 采样生成。**这是本机开发环境的相对基线,
> 不是生产容量结论** —— 用途是改动前后对比同一套口径,判断变快还是变慢。
>
> 重跑:`cd apps/api && npx tsx scripts/perf-baseline.ts --out ../../docs/operations/perf-baseline.md`

| 场景 | 样本 | p50 (ms) | p95 (ms) | max (ms) | 错误 | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| 公开产品列表(热缓存) | 60 | 4.9 | 5.8 | 10.2 | 0 | 同一 URL 重复打,应几乎全部命中 |
| 公开产品列表(冷缓存) | 60 | 12.1 | 16.3 | 21.7 | 0 | 每次唯一 query,强制回源查库 |
| 公开产品详情(热缓存) | 60 | 3.6 | 5.2 | 5.6 | 0 |  |
| runtime-config(热缓存) | 60 | 3.3 | 4.0 | 5.0 | 0 | 每个前台页面都要读,是最热的端点 |
| runtime-config(冷缓存) | 60 | 5.1 | 6.6 | 7.0 | 0 |  |
| sitemap.xml(冷缓存) | 60 | 9.5 | 13.1 | 19.9 | 0 | 聚合三类内容,是最重的公开读 |
| /health(基线下限) | 60 | 0.6 | 0.9 | 1.1 | 0 |  |
| 公开产品列表(并发 20) | 200 | 18.4 | 31.8 | 33.6 | 0 | 并发 20 × 10 轮 |
| runtime-config(并发 50) | 300 | 24.4 | 36.3 | 40.4 | 0 | 并发 50 × 6 轮 |
| 前台首页 SSR | 60 | 19.1 | 22.7 | 40.6 | 0 | Next 服务端渲染整页 |
| 前台产品列表 SSR | 60 | 7.2 | 10.5 | 12.5 | 0 | Next SSR + 调用 API |

## 缓存收益

- 公开产品列表:冷 p50 12.1ms → 热 p50 4.9ms(**2.5×**)
- runtime-config:冷 p50 5.1ms → 热 p50 3.3ms(**1.5×**)

## 采样环境

- 采样时间:见本文件的 git 提交时间
- Node:v24.14.1
- API:http://localhost:3001;Web:http://localhost:3200;租户:demo
- 本机开发环境(API/Web/PostgreSQL/Redis 同机),限流已关闭(`THROTTLE_DISABLED=1`)。
- **Web 必须跑生产构建**(`npm run build:web` 后 `npm --prefix apps/web run start`):
  dev 模式 SSR 每次请求都要编译,首页 p50 约 136ms,是生产构建(约 19ms)的 7 倍,拿它当基线会完全跑偏。
- API 同样跑编译产物(`node apps/api/dist/main.js`),不要用 tsx 直接跑源码。
