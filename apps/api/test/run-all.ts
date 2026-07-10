// 聚合 e2e 运行器:顺序跑 test/*.e2e.ts 全部用例 + 纯函数单测,汇总通过/失败。
// 前提:API 已在 :3001 运行(建议 THROTTLE_DISABLED=1)且 DB 已 seed。
// 用法:cd apps/api && npm run test:e2e:all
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
