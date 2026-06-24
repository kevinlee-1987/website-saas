// AI 用量审计(只读):汇总 AiUsage 流水,用于核账 / 排查异常调用。
// 绝不写库 —— 仅 count / findMany。读 DATABASE_URL(.env)。
//
// 用法(在 apps/api 下):
//   npx tsx scripts/ai-usage-audit.ts                 # 全量汇总
//   npx tsx scripts/ai-usage-audit.ts --days=1        # 仅最近 1 天
//   npx tsx scripts/ai-usage-audit.ts --feature=image # 仅某 feature
//   npx tsx scripts/ai-usage-audit.ts --tenant=<id>   # 仅某租户
//   npx tsx scripts/ai-usage-audit.ts --recent=50     # 列最近 N 条明细(默认 20)
// 或:npm run ai:audit -- --days=1
//
// 提示:AiUsage 会被 `prisma migrate reset` / reseed 清空。要保留审计就别重置库;
//       Gemini/供应商控制台是独立、durable 的权威账本。

import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient();

function arg(name: string): string | undefined {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split('=').slice(1).join('=') : undefined;
}

function fmtUsd(micro: number): string {
  return `$${(micro / 1e6).toFixed(4)}`;
}

async function main() {
  const days = arg('days') ? Number(arg('days')) : undefined;
  const feature = arg('feature');
  const tenant = arg('tenant');
  const recentN = arg('recent') ? Math.max(1, Number(arg('recent'))) : 20;

  const where: Prisma.AiUsageWhereInput = {};
  if (feature) where.feature = feature;
  if (tenant) where.tenantId = tenant;
  if (days && Number.isFinite(days)) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    where.createdAt = { gte: since };
  }

  const rows = await prisma.aiUsage.findMany({ where, orderBy: { createdAt: 'desc' } });

  const filters = [
    days ? `最近 ${days} 天` : '全部时间',
    feature ? `feature=${feature}` : null,
    tenant ? `tenant=${tenant}` : null,
  ]
    .filter(Boolean)
    .join(' | ');
  console.log(`\n=== AI 用量审计(${filters})===`);
  console.log(`总调用记录:${rows.length}`);

  if (rows.length === 0) {
    console.log('(无记录 —— 可能从未调用,或库被 reseed 清过)');
    return;
  }

  const sum = (sel: (r: (typeof rows)[number]) => number) =>
    rows.reduce((a, r) => a + sel(r), 0);
  console.log(
    `合计:tokensIn=${sum((r) => r.tokensIn)} tokensOut=${sum((r) => r.tokensOut)} ` +
      `credits=${sum((r) => r.creditsConsumed)} 估算成本=${fmtUsd(sum((r) => r.costMicroUsd))}`,
  );

  // 按 feature|model 聚合
  const byKey = new Map<string, { n: number; micro: number; cred: number }>();
  for (const r of rows) {
    const k = `${r.feature} | ${r.model}`;
    const e = byKey.get(k) ?? { n: 0, micro: 0, cred: 0 };
    e.n++;
    e.micro += r.costMicroUsd;
    e.cred += r.creditsConsumed;
    byKey.set(k, e);
  }
  console.log('\n--- 按 feature | model ---');
  for (const [k, e] of [...byKey.entries()].sort((a, b) => b[1].micro - a[1].micro)) {
    console.log(`${k}  ×${e.n}  credits=${e.cred}  ${fmtUsd(e.micro)}`);
  }

  // 按天聚合(本地 ISO 日期)
  const byDay = new Map<string, { n: number; micro: number }>();
  for (const r of rows) {
    const d = r.createdAt.toISOString().slice(0, 10);
    const e = byDay.get(d) ?? { n: 0, micro: 0 };
    e.n++;
    e.micro += r.costMicroUsd;
    byDay.set(d, e);
  }
  console.log('\n--- 按天 ---');
  for (const [d, e] of [...byDay.entries()].sort()) {
    console.log(`${d}  ×${e.n}  ${fmtUsd(e.micro)}`);
  }

  console.log(`\n--- 最近 ${Math.min(recentN, rows.length)} 条明细 ---`);
  for (const r of rows.slice(0, recentN)) {
    console.log(
      `${r.createdAt.toISOString()} | ${r.feature} | ${r.model} | ` +
        `${r.tokensIn}/${r.tokensOut} tok | ${r.creditsConsumed} cr | ${fmtUsd(r.costMicroUsd)} | ` +
        `tenant=${r.tenantId.slice(0, 8)} user=${r.userId ?? '-'}`,
    );
  }
}

main()
  .catch((e) => {
    console.error('审计失败:', e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
