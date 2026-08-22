// 清理 e2e 遗留的测试租户。
//
// 跑一轮全量 e2e 会建几十个一次性租户,积累下来平台后台第一屏全是
// QA / GSC / 监测 / 周报 这类垃圾数据,真实租户反而被埋在后面。
//
// **默认是 dry-run**:只打印将要删什么、保留什么,不动数据库。
// 确认无误后加 --yes 才真删 —— 这是删数据的脚本,不该手一滑就执行。
//
// 用法:
//   npx tsx scripts/cleanup-test-tenants.ts               # 只看
//   npx tsx scripts/cleanup-test-tenants.ts --yes         # 真删
//   npx tsx scripts/cleanup-test-tenants.ts --yes --reset-demo
//       连 demo 租户一起删掉。e2e 会往 demo 里灌大量内容(实测跑几轮后
//       积到 600+ 文章 / 800+ 产品),演示站早就没法看了。
//       删完必须跑 `npm run db:seed` 重建 —— seed 里有守卫:
//       demo 存在时会跳过内容重建,所以不删干净就刷不回干净的演示数据。
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// 各 e2e 套件建租户时用的 slug 前缀。新增套件若用了新前缀,记得加进来 ——
// 漏了的后果不是报错,是那批租户永远留在库里,而你以为已经清干净了。
const TEST_PREFIXES = [
  'acc-', 'aeo-a-', 'aeo-b-', 'agq-', 'ai-', 'aiqa-', 'ap-a-', 'audit-',
  'del-busy-',
  'b2b-', 'billing-', 'blog-', 'ca-a-', 'ca-b-', 'cache-', 'crm-',
  'dg-a-', 'dg-b-', 'dom-', 'domain-', 'e2e-tn-', 'ent-', 'er-a-', 'er-b-',
  'form-', 'gsc-a-', 'gsc-b-', 'jobs-', 'journey-', 'journey2-',
  'mfa-', 'mon-a-', 'mon-b-', 'own-', 'page-blocks-', 'pf-', 'pf2-',
  'qa-', 'revision-', 'sec-', 'shop-', 'site-', 'topup-', 'tpl-', 'wiz-',
];

// 明确保护:即使不小心匹配上也不删。
// demo 是 seed 建的演示租户,删了本地就没东西可看了。
const PROTECTED = new Set(['demo']);

function isTest(slug: string, resetDemo: boolean): boolean {
  if (slug === 'demo') return resetDemo;
  if (PROTECTED.has(slug)) return false;
  return TEST_PREFIXES.some((p) => slug.startsWith(p));
}

// 删一个租户。**顺序不能变**:QuoteItem.product 与 Order.quote 是必填且刻意非级联
// (商业记录要留痕),不先清它们,凡是产生过询价的租户都会外键违约、整个删除回滚。
// 与 TenantService.deleteTenant 保持同一顺序。
async function deleteTenant(id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.order.deleteMany({ where: { tenantId: id } });
    await tx.quoteItem.deleteMany({ where: { quote: { tenantId: id } } });
    await tx.quote.deleteMany({ where: { tenantId: id } });
    await tx.tenant.delete({ where: { id } });
  });
}

async function main() {
  const apply = process.argv.includes('--yes');
  const resetDemo = process.argv.includes('--reset-demo');

  const all = await prisma.tenant.findMany({
    select: { id: true, slug: true, name: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  const doomed = all.filter((t) => isTest(t.slug, resetDemo));
  const kept = all.filter((t) => !isTest(t.slug, resetDemo));

  console.log(`租户总数 ${all.length}:待删 ${doomed.length},保留 ${kept.length}\n`);

  // 保留清单要逐个列出来并带内容量 —— 这是唯一能让人发现"误伤了真实租户"的地方。
  console.log('=== 保留 ===');
  for (const t of kept) {
    const [posts, products, pages, domains] = await Promise.all([
      prisma.post.count({ where: { tenantId: t.id } }),
      prisma.product.count({ where: { tenantId: t.id } }),
      prisma.page.count({ where: { tenantId: t.id } }),
      prisma.domain.count({ where: { tenantId: t.id } }),
    ]);
    console.log(
      `  ${t.slug.padEnd(20)} 文章${String(posts).padStart(4)} ` +
        `产品${String(products).padStart(4)} 页面${String(pages).padStart(4)} 域名${domains}`,
    );
  }

  console.log('\n=== 待删(按前缀汇总)===');
  const byPrefix = new Map<string, number>();
  for (const t of doomed) {
    const pre = TEST_PREFIXES.find((p) => t.slug.startsWith(p)) ?? '?';
    byPrefix.set(pre, (byPrefix.get(pre) ?? 0) + 1);
  }
  for (const [pre, n] of [...byPrefix.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${pre.padEnd(16)} ${n}`);
  }

  if (resetDemo) {
    console.log(
      '\n注意:--reset-demo 会连 demo 租户一起删,删后必须跑 `npm run db:seed` 重建。',
    );
  }

  if (!apply) {
    console.log('\n[dry-run] 没有改动任何数据。确认无误后加 --yes 执行。');
    await prisma.$disconnect();
    return;
  }

  // 删租户。**顺序与 TenantService.deleteTenant 必须一致** ——
  // QuoteItem.product 与 Order.quote 是必填且刻意非级联(商业记录要留痕),
  // 不先清它们,凡是产生过询价的租户都会外键违约、整个删除回滚。
  // 第一次跑这个脚本就是这么发现的:776 个里有 50 个删不掉,全是有询价单的。
  let done = 0;
  for (const t of doomed) {
    try {
      await deleteTenant(t.id);
      done += 1;
    } catch (e) {
      // 单个失败不该让整批停下 —— 打出来人工看即可。
      console.warn(`  删除失败 ${t.slug}: ${String(e).slice(0, 160)}`);
    }
  }
  console.log(`\n已删除 ${done} 个租户。`);

  // 租户删了,User 不会跟着删(它不属于任何租户)。
  // 留着就是几百个孤儿账号,还占着 email 唯一键。
  // 只清**既没有任何 membership、邮箱又是测试样式**的,避免误伤真人。
  const orphans = await prisma.user.findMany({
    where: {
      memberships: { none: {} },
      OR: [
        { email: { endsWith: '@demo.com' } },
        { email: { contains: '@platform.test' } },
      ],
    },
    select: { id: true, email: true },
  });
  if (orphans.length > 0) {
    const res = await prisma.user.deleteMany({
      where: { id: { in: orphans.map((o) => o.id) } },
    });
    console.log(`已清理 ${res.count} 个孤儿测试账号。`);
  }

  // GSC 账号池里 e2e 建的假账号同理(refreshToken 是 fake-*/v1.stub)。
  const pools = await prisma.gscAccount.deleteMany({
    where: { email: { contains: '@platform.test' } },
  });
  if (pools.count > 0) console.log(`已清理 ${pools.count} 个测试用 GSC 账号池条目。`);

  if (resetDemo) {
    console.log(
      '\n>>> demo 已删除。现在跑 `npm run db:seed` 重建干净的演示数据。',
    );
  }

  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
