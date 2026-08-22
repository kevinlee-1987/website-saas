// 增长周报 e2e —— 仪表盘第一屏的「这周它替你做了什么」。
//
// 老板只会读 headline 那一句,所以这份测试的重心是**那句话说得对不对**:
//   - 有严重异常时,它必须排在最前面(而不是先报喜再提一句)
//   - 刚接入数据、样本还不够时,不解读涨跌(否则是吓唬人)
//   - 什么都没有时要明确说"没事",而不是给一句空话
//   - **未接入搜索数据时该块为空,而不是一堆 0** —— "没有数据"和"数据是零"
//     是两回事,前者该显示引导,后者才是坏消息
//   - AI 收录没开时不显示(它要花钱,没开是正常状态,不该显示成一排 0)
//
// Prisma 直连仅用于铺上游数据(Google 回传的搜索数据)与夹具,业务断言走 HTTP。
//
// 前提:API 已起在 http://localhost:3001(建议 THROTTLE_DISABLED=1),DB 已 seed。
// 运行: tsx test/growth-digest.e2e.ts
import { PrismaClient } from '@prisma/client';

const BASE = process.env.API_BASE ?? 'http://localhost:3001';
const prisma = new PrismaClient();

const LAG = 3;
const WINDOW = 7;

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}`, extra ?? '');
  }
}

async function req(
  method: string,
  path: string,
  opts: { token?: string; slug?: string; body?: any } = {},
) {
  const headers: Record<string, string> = {};
  if (opts.body) headers['content-type'] = 'application/json';
  if (opts.token) headers['authorization'] = `Bearer ${opts.token}`;
  if (opts.slug) headers['x-tenant-slug'] = opts.slug;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* 非 JSON */
  }
  return { status: res.status, json, text };
}

const login = (email: string, password: string) =>
  req('POST', '/auth/login', { body: { email, password } });

function utcDay(offset: number): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - offset);
  return d;
}

async function main() {
  const uniq = Math.random().toString(36).slice(2, 7);
  const pw = 'digestpass123456';

  console.log('=== 准备租户 ===');
  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const slugA = `dg-a-${uniq}`;
  const slugB = `dg-b-${uniq}`;
  for (const slug of [slugA, slugB]) {
    const r = await req('POST', '/platform/tenants', {
      token: adminToken,
      body: { slug, name: `周报 ${slug}`, ownerEmail: `${slug}@demo.com`, ownerPassword: pw },
    });
    check(`开通租户 ${slug}`, r.status === 201, r.json ?? r.status);
  }
  const ownerA: string = (await login(`${slugA}@demo.com`, pw)).json?.token;
  const ownerB: string = (await login(`${slugB}@demo.com`, pw)).json?.token;

  const listed = await req('GET', '/platform/tenants', { token: adminToken });
  const allTenants = Array.isArray(listed.json) ? listed.json : (listed.json?.items ?? []);
  const idOf = (slug: string) => allTenants.find((t: any) => t.slug === slug)?.id as string;
  const tenantA = idOf(slugA);
  for (const slug of [slugA, slugB]) {
    await req('PATCH', `/platform/subscriptions/${idOf(slug)}`, {
      token: adminToken,
      body: { planKey: 'pro', idempotencyKey: `dg-${slug}` },
    });
  }

  console.log('=== 全新租户:明确说没事,而不是给一句空话 ===');
  const d0 = await req('GET', '/admin/growth/digest', { token: ownerA, slug: slugA });
  check('周报 200', d0.status === 200, d0.status);
  check('有统计窗口', !!d0.json?.from && !!d0.json?.to, d0.json);
  // 全新租户"什么都没有"不等于"一切正常" —— 说"网站在正常运转"是句空话,
  // 而且会和下面"还没有可以汇总的数据"自相矛盾。
  check(
    '全新租户说的是"还没有数据",不是"一切正常"',
    (d0.json?.headline ?? '').includes('还没有可以汇总的数据'),
    d0.json?.headline,
  );
  check(
    '不谎称正常运转',
    !(d0.json?.headline ?? '').includes('正常运转'),
    d0.json?.headline,
  );
  check('内容块存在且为 0', d0.json?.content?.published === 0, d0.json?.content);
  check(
    '**未接搜索数据时该块为空,而不是一堆 0**',
    d0.json?.search === undefined,
    d0.json?.search,
  );
  check('AI 收录没开就不显示', d0.json?.aeo === undefined, d0.json?.aeo);
  check('没设目标就不显示', d0.json?.goal === undefined, d0.json?.goal);

  console.log('=== 铺上游搜索数据:本周比上周涨了 ===');
  const account = await prisma.gscAccount.create({
    data: {
      email: `dg-pool-${uniq}@platform.test`,
      refreshToken: 'v1.stub',
      maxProperties: 50,
      propertyCount: 1,
    },
  });
  const conn = await prisma.gscConnection.create({
    data: {
      tenantId: tenantA,
      accountId: account.id,
      siteUrl: `https://${slugA}.example.test/`,
      status: 'ACTIVE',
      verificationToken: `tok-${uniq}`,
      lastSyncDate: utcDay(LAG),
    },
  });

  const rows: any[] = [];
  const push = (d: number, query: string, clicks: number, impressions: number, position: number) =>
    rows.push({
      tenantId: tenantA,
      connectionId: conn.id,
      date: utcDay(d),
      query,
      page: '/site/products/hose',
      clicks,
      impressions,
      position,
    });

  for (let i = 0; i < WINDOW; i++) {
    // 上一窗口
    push(LAG + WINDOW + i, 'silicone hose supplier', 4, 60, 12.0);
    push(LAG + WINDOW + i, 'flange gasket factory', 3, 50, 8.0);
    // 当前窗口:主词排名进步(12 → 6)、点击翻倍;另一个词退步(8 → 15)
    push(LAG + i, 'silicone hose supplier', 9, 70, 6.0);
    push(LAG + i, 'flange gasket factory', 1, 45, 15.0);
  }
  await prisma.gscKeywordDaily.createMany({ data: rows });

  const d1 = await req('GET', '/admin/growth/digest', { token: ownerA, slug: slugA });
  check('搜索块出现了', !!d1.json?.search, d1.json?.search);
  check('本周点击 > 上周', d1.json?.search?.clicks > d1.json?.search?.previousClicks, d1.json?.search);
  check(
    '进步的词被挑出来',
    (d1.json?.search?.gainers ?? []).some((g: any) => g.query === 'silicone hose supplier'),
    d1.json?.search?.gainers,
  );
  check(
    '退步的词也被挑出来',
    (d1.json?.search?.losers ?? []).some((l: any) => l.query === 'flange gasket factory'),
    d1.json?.search?.losers,
  );
  check(
    '涨跌带上前后排名(不是只给百分比)',
    typeof d1.json?.search?.gainers?.[0]?.from === 'number' &&
      typeof d1.json?.search?.gainers?.[0]?.to === 'number',
    d1.json?.search?.gainers?.[0],
  );

  console.log('=== 样本不够时不解读涨跌 ===');
  if (d1.json?.search?.warmingUp) {
    check(
      '数据还在积累时,总结里不提涨跌',
      !/涨了|跌了/.test(d1.json?.headline ?? ''),
      d1.json?.headline,
    );
  } else {
    check(
      '数据够了才说涨跌',
      /涨了/.test(d1.json?.headline ?? '') || d1.json?.search?.previousClicks === 0,
      d1.json?.headline,
    );
  }

  console.log('=== 内容产出进周报 ===');
  const post = await prisma.post.create({
    data: {
      tenantId: tenantA,
      title: '定制卫衣采购条件说明',
      slug: `digest-post-${uniq}`,
      content: '正文',
      status: 'PUBLISHED',
    },
  });
  await prisma.topicCandidate.create({
    data: {
      tenantId: tenantA,
      sourceQuery: `dg-published-${uniq}`,
      title: '定制卫衣采购条件说明',
      status: 'PUBLISHED',
      postId: post.id,
      publishedAt: utcDay(2),
    },
  });
  await prisma.topicCandidate.create({
    data: {
      tenantId: tenantA,
      sourceQuery: `dg-pending-${uniq}`,
      title: '交期说明',
      status: 'NEEDS_REVIEW',
    },
  });

  const d2 = await req('GET', '/admin/growth/digest', { token: ownerA, slug: slugA });
  check('统计到本周发布数', d2.json?.content?.published === 1, d2.json?.content);
  check('统计到待过目数', d2.json?.content?.pendingReview === 1, d2.json?.content);
  check('列出最近发布的文章', (d2.json?.content?.latest ?? []).length === 1, d2.json?.content?.latest);
  check('文章带 postId 可跳转', !!d2.json?.content?.latest?.[0]?.postId, d2.json?.content?.latest?.[0]);
  check('总结里提到发了文章', (d2.json?.headline ?? '').includes('发了 1 篇'), d2.json?.headline);
  check('总结里提到待过目', (d2.json?.headline ?? '').includes('等你过目'), d2.json?.headline);

  console.log('=== 有严重异常时,它必须排在总结最前面 ===');
  await prisma.growthAlert.create({
    data: {
      tenantId: tenantA,
      kind: 'PAGE_LOST',
      severity: 'CRITICAL',
      dedupeKey: `PAGE_LOST:/site/x-${uniq}`,
      title: '有个页面突然没流量了',
      body: '请确认这个页面还能正常打开。',
    },
  });
  await prisma.growthAlert.create({
    data: {
      tenantId: tenantA,
      kind: 'KEYWORD_DROP',
      severity: 'WARNING',
      dedupeKey: `KEYWORD_DROP:x-${uniq}`,
      title: '「x」排名掉了',
      body: '建议更新对应页面。',
    },
  });

  const d3 = await req('GET', '/admin/growth/digest', { token: ownerA, slug: slugA });
  check('统计到待处理提醒', d3.json?.alerts?.open === 2, d3.json?.alerts);
  check('统计到严重的那些', d3.json?.alerts?.critical === 1, d3.json?.alerts);
  check('挑出最该先看的一条', d3.json?.alerts?.top?.severity === 'CRITICAL', d3.json?.alerts?.top);
  check(
    '**严重异常排在总结开头**',
    (d3.json?.headline ?? '').startsWith('有 1 件事'),
    d3.json?.headline,
  );
  check(
    '但仍然带上本周产出(不是只报忧)',
    (d3.json?.headline ?? '').includes('1 篇'),
    d3.json?.headline,
  );

  console.log('=== 目标进度 ===');
  const setGoal = await req('PATCH', '/admin/monitor', {
    token: ownerA, slug: slugA, body: { monthlyClickTarget: 100000 },
  });
  check('设目标 200', setGoal.status === 200, setGoal.status);
  const d4 = await req('GET', '/admin/growth/digest', { token: ownerA, slug: slugA });
  check('周报带上目标进度', !!d4.json?.goal, d4.json?.goal);
  check('目标高得离谱时 onTrack=false', d4.json?.goal?.onTrack === false, d4.json?.goal);
  check('给出外推值', typeof d4.json?.goal?.projected === 'number', d4.json?.goal);

  console.log('=== AI 收录只在开启后才出现 ===');
  check('没开时不显示', d4.json?.aeo === undefined, d4.json?.aeo);
  await prisma.aeoConfig.create({ data: { tenantId: tenantA, enabled: true } });
  const d5 = await req('GET', '/admin/growth/digest', { token: ownerA, slug: slugA });
  check('开了之后出现', !!d5.json?.aeo, d5.json?.aeo);
  check(
    '引用与提到分开计(不合成一个比率)',
    typeof d5.json?.aeo?.cited === 'number' && typeof d5.json?.aeo?.mentioned === 'number',
    d5.json?.aeo,
  );
  check(
    '没有任何跨引擎比率字段',
    !('rate' in (d5.json?.aeo ?? {})) && !('coverage' in (d5.json?.aeo ?? {})),
    Object.keys(d5.json?.aeo ?? {}),
  );

  console.log('=== 跨租户隔离 ===');
  const dB = await req('GET', '/admin/growth/digest', { token: ownerB, slug: slugB });
  check('B 的周报是空的', dB.json?.content?.published === 0, dB.json?.content);
  check('B 看不到 A 的提醒', dB.json?.alerts?.open === 0, dB.json?.alerts);
  check('B 看不到 A 的搜索数据', dB.json?.search === undefined, dB.json?.search);
  const crossSlug = await req('GET', '/admin/growth/digest', { token: ownerB, slug: slugA });
  check('B token 带 A 的 slug → 拒', [401, 403].includes(crossSlug.status), crossSlug.status);

  console.log('=== 权限:只读账号也能看 ===');
  const viewerEmail = `dg-viewer-${uniq}@demo.com`;
  await req('POST', '/admin/members/invite', {
    token: ownerA, slug: slugA,
    body: { email: viewerEmail, role: 'VIEWER', initialPassword: pw },
  });
  const viewerToken: string = (await login(viewerEmail, pw)).json?.token;
  const viewerRead = await req('GET', '/admin/growth/digest', {
    token: viewerToken, slug: slugA,
  });
  check('VIEWER 可读周报', viewerRead.status === 200, viewerRead.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  await prisma.$disconnect();
  if (fail > 0) process.exit(1);
}

main().catch(async (e) => {
  console.error('测试脚本异常:', e);
  await prisma.$disconnect();
  process.exit(1);
});
