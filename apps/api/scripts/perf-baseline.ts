// 性能基线采样(节点 7 验收)。
//
// 目的不是压测极限,而是**留一组可复现的基线数字**:以后改了缓存/查询/渲染,
// 能对着同一套口径判断是变快还是变慢。
//
// 口径:
//   - 每个场景先热身(丢弃),再采样 N 次,报 p50 / p95 / max。
//   - 公开读分「冷缓存」(每次带唯一 query 强制未命中)与「热缓存」(同一 URL 重复打)两组,
//     这样缓存收益是可量化的,而不是一句"加了缓存"。
//   - 并发档用来看排队行为,不代表容量结论(本机跑,不是生产机型)。
//
// 用法:cd apps/api && npx tsx scripts/perf-baseline.ts [--n 60] [--out ../../docs/operations/perf-baseline.md]
import * as fs from 'node:fs';

const BASE = process.env.API_BASE ?? 'http://localhost:3001';
const WEB_BASE = process.env.WEB_BASE ?? 'http://localhost:3200';
const SLUG = process.env.PERF_TENANT_SLUG ?? 'demo';

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

const SAMPLES = Number.parseInt(arg('--n', '60')!, 10) || 60;
const OUT = arg('--out');

interface Stat {
  name: string;
  n: number;
  p50: number;
  p95: number;
  max: number;
  errors: number;
  note?: string;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

async function timeOnce(url: string, headers: Record<string, string>): Promise<number | null> {
  const t0 = performance.now();
  try {
    const res = await fetch(url, { headers });
    await res.arrayBuffer();
    if (res.status >= 500) return null;
    return performance.now() - t0;
  } catch {
    return null;
  }
}

// urlFor(i) 让「冷缓存」场景每次换一个 query,强制未命中。
async function sample(
  name: string,
  urlFor: (i: number) => string,
  headers: Record<string, string> = {},
  note?: string,
): Promise<Stat> {
  // 热身 5 次,吃掉首次连接/JIT/连接池建立
  for (let i = 0; i < 5; i++) await timeOnce(urlFor(-i - 1), headers);

  const times: number[] = [];
  let errors = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const ms = await timeOnce(urlFor(i), headers);
    if (ms === null) errors++;
    else times.push(ms);
  }
  times.sort((a, b) => a - b);
  return {
    name,
    n: times.length,
    p50: percentile(times, 50),
    p95: percentile(times, 95),
    max: times.length ? times[times.length - 1] : 0,
    errors,
    note,
  };
}

// 并发档:同时打 c 个请求,重复 rounds 轮,统计单请求耗时分布。
async function sampleConcurrent(
  name: string,
  url: string,
  headers: Record<string, string>,
  concurrency: number,
  rounds: number,
): Promise<Stat> {
  for (let i = 0; i < 3; i++) await timeOnce(url, headers);

  const times: number[] = [];
  let errors = 0;
  for (let r = 0; r < rounds; r++) {
    const batch = await Promise.all(
      Array.from({ length: concurrency }, () => timeOnce(url, headers)),
    );
    for (const ms of batch) {
      if (ms === null) errors++;
      else times.push(ms);
    }
  }
  times.sort((a, b) => a - b);
  return {
    name,
    n: times.length,
    p50: percentile(times, 50),
    p95: percentile(times, 95),
    max: times.length ? times[times.length - 1] : 0,
    errors,
    note: `并发 ${concurrency} × ${rounds} 轮`,
  };
}

async function main(): Promise<void> {
  const tenantHeaders = { 'x-tenant-slug': SLUG };
  const stats: Stat[] = [];

  process.stderr.write(`采样 ${SAMPLES} 次/场景,租户=${SLUG}\n`);

  // ---- 公开读:热缓存 vs 冷缓存 ----
  stats.push(
    await sample(
      '公开产品列表(热缓存)',
      () => `${BASE}/site/products?page=1&pageSize=24`,
      tenantHeaders,
      '同一 URL 重复打,应几乎全部命中',
    ),
  );
  stats.push(
    await sample(
      '公开产品列表(冷缓存)',
      (i) => `${BASE}/site/products?page=1&pageSize=24&nocache=${Date.now()}_${i}`,
      tenantHeaders,
      '每次唯一 query,强制回源查库',
    ),
  );
  stats.push(
    await sample(
      '公开产品详情(热缓存)',
      () => `${BASE}/site/products?page=1&pageSize=1`,
      tenantHeaders,
    ),
  );
  stats.push(
    await sample(
      'runtime-config(热缓存)',
      () => `${BASE}/site/runtime-config`,
      tenantHeaders,
      '每个前台页面都要读,是最热的端点',
    ),
  );
  stats.push(
    await sample(
      'runtime-config(冷缓存)',
      (i) => `${BASE}/site/runtime-config?nocache=${Date.now()}_${i}`,
      tenantHeaders,
    ),
  );
  stats.push(
    await sample(
      'sitemap.xml(冷缓存)',
      (i) => `${BASE}/site/sitemap.xml?nocache=${Date.now()}_${i}`,
      tenantHeaders,
      '聚合三类内容,是最重的公开读',
    ),
  );

  // ---- 健康检查(无 DB 依赖的下限参考) ----
  stats.push(await sample('/health(基线下限)', () => `${BASE}/health`));

  // ---- 并发档 ----
  stats.push(
    await sampleConcurrent(
      '公开产品列表(并发 20)',
      `${BASE}/site/products?page=1&pageSize=24`,
      tenantHeaders,
      20,
      10,
    ),
  );
  stats.push(
    await sampleConcurrent(
      'runtime-config(并发 50)',
      `${BASE}/site/runtime-config`,
      tenantHeaders,
      50,
      6,
    ),
  );

  // ---- 前台 SSR(Next) ----
  const webUp = await timeOnce(`${WEB_BASE}/site`, {});
  if (webUp !== null) {
    stats.push(
      await sample('前台首页 SSR', () => `${WEB_BASE}/site`, {}, 'Next 服务端渲染整页'),
    );
    stats.push(
      await sample(
        '前台产品列表 SSR',
        () => `${WEB_BASE}/site/products`,
        {},
        'Next SSR + 调用 API',
      ),
    );
  } else {
    process.stderr.write('web(:3200)未启动,跳过 SSR 场景\n');
  }

  const md = render(stats);
  if (OUT) fs.writeFileSync(OUT, md, 'utf8');
  else process.stdout.write(md);
}

function render(stats: Stat[]): string {
  const fmt = (n: number) => n.toFixed(1);
  const lines: string[] = [];
  lines.push('# 性能基线(节点 7 验收)');
  lines.push('');
  lines.push('> 由 `apps/api/scripts/perf-baseline.ts` 采样生成。**这是本机开发环境的相对基线,');
  lines.push('> 不是生产容量结论** —— 用途是改动前后对比同一套口径,判断变快还是变慢。');
  lines.push('>');
  lines.push('> 重跑:`cd apps/api && npx tsx scripts/perf-baseline.ts --out ../../docs/operations/perf-baseline.md`');
  lines.push('');
  lines.push('| 场景 | 样本 | p50 (ms) | p95 (ms) | max (ms) | 错误 | 说明 |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- |');
  for (const s of stats) {
    lines.push(
      `| ${s.name} | ${s.n} | ${fmt(s.p50)} | ${fmt(s.p95)} | ${fmt(s.max)} | ${s.errors} | ${s.note ?? ''} |`,
    );
  }
  lines.push('');

  // 缓存收益:成对场景做个比值,免得读者自己心算。
  const pair = (hot: string, cold: string): string | null => {
    const h = stats.find((s) => s.name === hot);
    const c = stats.find((s) => s.name === cold);
    if (!h || !c || h.p50 <= 0) return null;
    return `- ${cold.replace('(冷缓存)', '')}:冷 p50 ${fmt(c.p50)}ms → 热 p50 ${fmt(h.p50)}ms(**${(c.p50 / h.p50).toFixed(1)}×**)`;
  };
  const gains = [
    pair('公开产品列表(热缓存)', '公开产品列表(冷缓存)'),
    pair('runtime-config(热缓存)', 'runtime-config(冷缓存)'),
  ].filter(Boolean);
  if (gains.length) {
    lines.push('## 缓存收益');
    lines.push('');
    lines.push(...(gains as string[]));
    lines.push('');
  }

  lines.push('## 采样环境');
  lines.push('');
  lines.push(`- 采样时间:见本文件的 git 提交时间`);
  lines.push(`- Node:${process.version}`);
  lines.push(`- API:${BASE};Web:${WEB_BASE};租户:${SLUG}`);
  lines.push('- 本机开发环境(API/Web/PostgreSQL/Redis 同机),限流已关闭(`THROTTLE_DISABLED=1`)。');
  lines.push('- **Web 必须跑生产构建**(`npm run build:web` 后 `npm --prefix apps/web run start`):');
  lines.push('  dev 模式 SSR 每次请求都要编译,首页 p50 约 136ms,是生产构建(约 19ms)的 7 倍,拿它当基线会完全跑偏。');
  lines.push('- API 同样跑编译产物(`node apps/api/dist/main.js`),不要用 tsx 直接跑源码。');
  lines.push('');
  return lines.join('\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
