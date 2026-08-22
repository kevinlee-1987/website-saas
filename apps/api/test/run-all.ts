// 聚合 e2e 运行器:顺序跑 test/*.e2e.ts 全部用例 + 纯函数单测,汇总通过/失败。
// 前提:API 已在 :3001 运行且 DB 已 seed。**起 API 时要带两个环境变量**
// (它们作用在 API 进程上,不是测试进程,所以写在这里而不是 npm script 里):
//   THROTTLE_DISABLED=1  登录限流 5 次/分钟,不关会让大半套件报 429 假失败;
//   AI_FORCE_STUB=1      AI 一律走 stub。本机 .env 里若有真 provider key,
//                        AI 套件会去打真实 API —— key 失效就全红,key 有效就烧钱,
//                        两种都不该发生在测试里。
// **测试进程自己**还需要平台超管凭据(不是 API 进程):
//   PLATFORM_ADMIN_EMAIL / PLATFORM_ADMIN_PASSWORD
// tsx 不读 .env,拿不到就回退到 'admin@yourdomain.com'/'dev-only-change-me' ——
// 而本机 seed 用的是 .env 里的真实邮箱,那个回退账号根本不存在,于是**半数套件报 401 假失败**
// (症状是一片"登录 200 → 401",看着像鉴权坏了,其实只是没喂凭据)。
// 用法:cd apps/api && //   PLATFORM_ADMIN_EMAIL=... PLATFORM_ADMIN_PASSWORD=... npm run test:e2e:all
// CI 见 .github/workflows/ci.yml(自动起 PG + seed + 起 API + 跑本脚本)。
import { execSync } from 'node:child_process';
import { readdirSync } from 'node:fs';

// 收集 test/*.e2e.ts;并显式纳入主脚本 e2e.ts —— 它不含前导 `.` 段,
// 不匹配 `.e2e.ts` 过滤,曾被 CI 静默漏跑(含跨租户 RBAC / 主题原型污染 + CSS 注入拒绝 / 媒体隔离)。
const e2e = readdirSync('test')
  .filter((f) => f === 'e2e.ts' || f.endsWith('.e2e.ts'))
  .sort();

// 纯函数单测(不需要 API)。
const units = [
  'src/shop/pricing.spec.ts',
  'src/shop/attrs-sanitize.spec.ts',
  '../../packages/seo/sitemap.test.ts',
];

const failed: string[] = [];

function run(label: string, file: string): void {
  process.stdout.write(`\n===== ${label} =====\n`);
  try {
    execSync(`npx tsx "${file}"`, { stdio: 'inherit' });
  } catch {
    failed.push(label);
  }
}

for (const f of e2e) run(f, `test/${f}`);
for (const u of units) run(u, u);

const total = e2e.length + units.length;
process.stdout.write(
  `\n========================================\n` +
    `套件总计 ${total},失败 ${failed.length}` +
    (failed.length ? `:\n  - ${failed.join('\n  - ')}` : '(全部通过)') +
    `\n========================================\n`,
);

process.exit(failed.length ? 1 : 0);
