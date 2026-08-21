// Search Console 接入 e2e(增长第一期)。
//
// 外部依赖走 stub:没配 GOOGLE_OAUTH_* 时 GscClient 自动返回**确定性**假数据
// (与 AI provider 同一套惯例)。确定性是关键——同一 siteUrl+date 永远产出同一批行,
// 否则「重跑幂等」根本无从验证:行数变了分不清是幂等失效还是数据本身变了。
//
// Prisma 直连仅用于模拟外部供应商状态(域名 ACTIVE),与 commercial-domain e2e 同做法,
// 符合仓库的验收 seam 约定;业务断言一律走公开 HTTP API。
//
// 覆盖:
//   1. 前置条件:无 ACTIVE 域名 / 无已发布页面 → 明确拒绝并说明原因
//   2. 账号池:配额占用计数、已满 → EXHAUSTED、无可用账号 → 明确报错
//   3. 接入 → 验证任务 → ACTIVE → 自动回补历史数据
//   4. **同步幂等**:同一天重跑,行数不变
//   5. 报表:概览(加权平均排名)、关键词、页面、机会词
//   6. 机会词只取排名 8–20 且展示达标
//   7. 跨租户:A 查不到 B 的任何一行
//   8. RBAC:EDITOR 可读不可接入;非超管碰不了账号池
//   9. 验证令牌下发到 runtime-config(前台据此渲染 meta)
// 前提:API 已起在 http://localhost:3001,DB 已 seed。
// 运行: tsx test/gsc.e2e.ts
import { PrismaClient } from '@prisma/client';

const BASE = process.env.API_BASE ?? 'http://localhost:3001';
const prisma = new PrismaClient();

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
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitStatus(token: string, slug: string, target: string, ms = 30_000) {
  const deadline = Date.now() + ms;
  let last: any = null;
  while (Date.now() < deadline) {
    last = (await req('GET', '/admin/insights/status', { token, slug })).json;
    if (last?.status === target) return last;
    await sleep(400);
  }
  return last;
}

async function waitRows(token: string, slug: string, ms = 60_000) {
  const deadline = Date.now() + ms;
  let last: any = null;
  while (Date.now() < deadline) {
    last = (await req('GET', '/admin/insights/queries?pageSize=200', { token, slug })).json;
    if ((last?.total ?? 0) > 0) return last;
    await sleep(600);
  }
  return last;
}

// 回补按天拆成独立任务,得等队列真正排空,统计基线才稳定。
async function waitBackfillDrained(ms = 120_000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const left = await prisma.backgroundJob.count({
      where: { type: 'growth.gsc-sync', status: { in: ['PENDING', 'RUNNING'] } },
    });
    if (left === 0) return true;
    await sleep(1000);
  }
  return false;
}

async function main() {
  const uniq = Math.random().toString(36).slice(2, 7);
  const pw = 'gscpass12345678';

  console.log('=== 准备两个租户 ===');
  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const slugA = `gsc-a-${uniq}`;
  const slugB = `gsc-b-${uniq}`;
  for (const slug of [slugA, slugB]) {
    const r = await req('POST', '/platform/tenants', {
      token: adminToken,
      body: { slug, name: `GSC ${slug}`, ownerEmail: `${slug}@demo.com`, ownerPassword: pw },
    });
    check(`开通租户 ${slug}`, r.status === 201, r.json ?? r.status);
  }
  const ownerA: string = (await login(`${slugA}@demo.com`, pw)).json?.token;
  const ownerB: string = (await login(`${slugB}@demo.com`, pw)).json?.token;

  // 自定义域名需要 pro(free 的 customDomains=0)
  const listed = await req('GET', '/platform/tenants', { token: adminToken });
  const allTenants = Array.isArray(listed.json) ? listed.json : (listed.json?.items ?? []);
  for (const slug of [slugA, slugB]) {
    const id = allTenants.find((t: any) => t.slug === slug)?.id;
    await req('PATCH', `/platform/subscriptions/${id}`, {
      token: adminToken,
      body: { planKey: 'pro', idempotencyKey: `gsc-${slug}` },
    });
  }

  console.log('=== 前置条件:缺域名时明确拒绝 ===');
  const noDomain = await req('GET', '/admin/insights/status', { token: ownerA, slug: slugA });
  check('未接入状态', noDomain.json?.status === 'NOT_CONNECTED', noDomain.json);
  check('说明缺域名', (noDomain.json?.blockedReason ?? '').includes('域名'), noDomain.json?.blockedReason);
  const blocked = await req('POST', '/admin/insights/connect', { token: ownerA, slug: slugA });
  check('缺域名接入 → 400', blocked.status === 400, blocked.status);

  console.log('=== 备好域名(ACTIVE)与已发布页面 ===');
  for (const [slug, token] of [[slugA, ownerA], [slugB, ownerB]] as const) {
    const host = `${slug}.example.test`;
    const added = await req('POST', '/admin/domains', { token, slug, body: { hostname: host } });
    check(`${slug} 添加域名 201`, added.status === 201, added.json ?? added.status);
    // 外部供应商状态模拟(Cloudflare 签证完成)
    await prisma.domain.update({ where: { hostname: host }, data: { status: 'ACTIVE' } });

    const page = await req('POST', '/admin/pages', {
      token, slug, body: { title: '关于我们', slug: `about-${uniq}`, content: '正文' },
    });
    await req('PATCH', `/admin/pages/${page.json?.id}/status`, {
      token, slug, body: { status: 'PUBLISHED' },
    });
  }

  console.log('=== 无可用账号时明确报错(而非静默失败) ===');
  // 先把已有账号全停用,确保这一步能稳定复现"池子空了"
  const existingAccounts = await req('GET', '/platform/gsc-accounts', { token: adminToken });
  for (const a of existingAccounts.json ?? []) {
    if (a.status === 'ACTIVE') {
      await req('DELETE', `/platform/gsc-accounts/${a.id}`, { token: adminToken });
    }
  }
  const noAccount = await req('POST', '/admin/insights/connect', { token: ownerA, slug: slugA });
  check('池子空时接入 → 409', noAccount.status === 409, noAccount.status);
  check(
    '错误提示指向平台管理员',
    (noAccount.json?.message ?? '').includes('平台管理员'),
    noAccount.json?.message,
  );

  console.log('=== 平台账号池 ===');
  const poolEmail = `gsc-pool-${uniq}@platform.test`;
  const acct = await req('POST', '/platform/gsc-accounts', {
    token: adminToken,
    body: { email: poolEmail, refreshToken: `fake-refresh-${uniq}`, maxProperties: 1 },
  });
  check('新增账号 201', acct.status === 201, acct.json ?? acct.status);
  check('初始占用 0', acct.json?.propertyCount === 0, acct.json);
  check('响应不含 refreshToken', acct.json?.refreshToken === undefined, Object.keys(acct.json ?? {}));

  const poolRow = await prisma.gscAccount.findUnique({ where: { email: poolEmail } });
  check(
    'refreshToken 加密存储(非明文)',
    !!poolRow && poolRow.refreshToken.startsWith('v1.') && !poolRow.refreshToken.includes(uniq),
    poolRow?.refreshToken?.slice(0, 12),
  );

  const tenantHitsPool = await req('GET', '/platform/gsc-accounts', { token: ownerA, slug: slugA });
  check('租户 token 访问账号池 → 拒', [401, 403].includes(tenantHitsPool.status), tenantHitsPool.status);

  console.log('=== A 站接入 ===');
  const connect = await req('POST', '/admin/insights/connect', { token: ownerA, slug: slugA });
  check('接入 200', connect.status === 200, connect.json ?? connect.status);
  check('进入验证中', connect.json?.status === 'VERIFYING', connect.json);

  const active = await waitStatus(ownerA, slugA, 'ACTIVE');
  check('验证任务完成 → ACTIVE', active?.status === 'ACTIVE', active);
  check('记录 siteUrl', (active?.siteUrl ?? '').includes(slugA), active?.siteUrl);

  const acctAfter = await req('GET', '/platform/gsc-accounts', { token: adminToken });
  const poolAfter = (acctAfter.json ?? []).find((a: any) => a.email === poolEmail);
  check('账号占用计数 +1', poolAfter?.propertyCount === 1, poolAfter);

  console.log('=== 验证令牌下发到 runtime-config(前台据此渲染 meta) ===');
  const runtime = await req('GET', '/site/runtime-config', { slug: slugA });
  check('runtime-config 200', runtime.status === 200, runtime.status);
  check(
    '带上 siteVerification',
    typeof runtime.json?.siteVerification === 'string' && runtime.json.siteVerification.length > 0,
    runtime.json?.siteVerification,
  );

  console.log('=== 配额用尽 → 自动标记 EXHAUSTED ===');
  const bConnect = await req('POST', '/admin/insights/connect', { token: ownerB, slug: slugB });
  check('B 站接入被拒(配额已满)', bConnect.status === 409, bConnect.status);
  const poolExhausted = await req('GET', '/platform/gsc-accounts', { token: adminToken });
  const exhausted = (poolExhausted.json ?? []).find((a: any) => a.email === poolEmail);
  check('账号被标记 EXHAUSTED', exhausted?.status === 'EXHAUSTED', exhausted);

  console.log('=== 回补历史数据 ===');
  const rows = await waitRows(ownerA, slugA);
  check('拉到关键词数据', (rows?.total ?? 0) > 0, rows?.total);

  console.log('=== 等回补队列排空 ===');
  // 回补是「每天一个任务」,waitRows 只等到第一批落库就返回就结束了,后面还有几十天在排队。
  // 基线必须在队列排空之后统计,否则幂等断言会把「后续天数继续入库」误判成「重跑写重了」。
  const drained = await waitBackfillDrained();
  check('回补任务全部结束', drained, '仍有 PENDING/RUNNING 的 gsc-sync 任务');

  const beforeCount = await prisma.gscKeywordDaily.count({
    where: { tenant: { slug: slugA } },
  });
  check('明细已入库', beforeCount > 0, beforeCount);

  console.log('=== 同步幂等:同一天重跑,行数不变 ==='); 
  const conn = await prisma.gscConnection.findFirst({
    where: { tenant: { slug: slugA } },
    select: { id: true, lastSyncDate: true },
  });
  const replayDate = conn?.lastSyncDate
    ? conn.lastSyncDate.toISOString().slice(0, 10)
    : new Date(Date.now() - 4 * 86_400_000).toISOString().slice(0, 10);

  // 直接投一个不同幂等键的任务,强制真的重跑一次(而不是被去重跳过)
  await prisma.backgroundJob.create({
    data: {
      type: 'growth.gsc-sync',
      payload: { connectionId: conn!.id, date: replayDate },
      idempotencyKey: `manual-replay:${conn!.id}:${replayDate}:${uniq}`,
      tenantId: (await prisma.tenant.findUnique({ where: { slug: slugA } }))!.id,
      maxAttempts: 3,
    },
  });
  check('重投任务已执行完', await waitBackfillDrained(30_000), '重投的 gsc-sync 未在限时内结束');
  const afterCount = await prisma.gscKeywordDaily.count({ where: { tenant: { slug: slugA } } });
  check('重跑后行数不变(upsert 幂等)', afterCount === beforeCount, { beforeCount, afterCount });

  console.log('=== 报表 ===');
  const overview = await req('GET', '/admin/insights/overview', { token: ownerA, slug: slugA });
  check('概览 200', overview.status === 200, overview.status);
  check('有展示量', (overview.json?.impressions ?? 0) > 0, overview.json);
  check('平均排名在合理区间', overview.json?.position > 0 && overview.json?.position < 100, overview.json?.position);
  check('CTR 是比例值(0~1)', overview.json?.ctr >= 0 && overview.json?.ctr <= 1, overview.json?.ctr);

  const queries = await req('GET', '/admin/insights/queries?sort=impressions', {
    token: ownerA, slug: slugA,
  });
  check('关键词表 200', queries.status === 200, queries.status);
  check('按展示量降序', (() => {
    const items = queries.json?.items ?? [];
    return items.every((r: any, i: number) => i === 0 || items[i - 1].impressions >= r.impressions);
  })(), (queries.json?.items ?? []).slice(0, 3).map((r: any) => r.impressions));

  const pages = await req('GET', '/admin/insights/pages', { token: ownerA, slug: slugA });
  check('页面表 200', pages.status === 200, pages.status);
  check('页面表有数据', (pages.json?.total ?? 0) > 0, pages.json?.total);

  console.log('=== 机会词:只取排名 8–20 ===');
  const opps = await req('GET', '/admin/insights/opportunities?minImpressions=1', {
    token: ownerA, slug: slugA,
  });
  check('机会词 200', opps.status === 200, opps.status);
  const oppRows = opps.json ?? [];
  check(
    '全部落在 8–20 区间',
    Array.isArray(oppRows) && oppRows.every((r: any) => r.position >= 8 && r.position <= 20),
    oppRows.map((r: any) => r.position),
  );
  check(
    '带出当前主要落点页面',
    oppRows.length === 0 || oppRows.every((r: any) => typeof r.topPage === 'string' && r.topPage.length > 0),
    oppRows[0],
  );

  console.log('=== 日期参数校验 ===');
  const badDate = await req('GET', '/admin/insights/overview?from=not-a-date', {
    token: ownerA, slug: slugA,
  });
  check('非法日期 → 400', badDate.status === 400, badDate.status);
  const reversed = await req('GET', '/admin/insights/overview?from=2026-08-01&to=2026-07-01', {
    token: ownerA, slug: slugA,
  });
  check('from 晚于 to → 400', reversed.status === 400, reversed.status);

  console.log('=== 跨租户隔离 ===');
  const bQueries = await req('GET', '/admin/insights/queries', { token: ownerB, slug: slugB });
  check('B 站没有任何关键词行', (bQueries.json?.total ?? -1) === 0, bQueries.json?.total);
  const crossSlug = await req('GET', '/admin/insights/queries', { token: ownerB, slug: slugA });
  check('B token 带 A 的 slug → 拒', [401, 403].includes(crossSlug.status), crossSlug.status);

  console.log('=== RBAC ===');
  const editorEmail = `gsc-editor-${uniq}@demo.com`;
  const invite = await req('POST', '/admin/members/invite', {
    token: ownerA, slug: slugA,
    body: { email: editorEmail, role: 'EDITOR', initialPassword: pw },
  });
  check('邀请 EDITOR 201', invite.status === 201, invite.json ?? invite.status);
  const editorToken: string = (await login(editorEmail, pw)).json?.token;
  const editorRead = await req('GET', '/admin/insights/overview', {
    token: editorToken, slug: slugA,
  });
  check('EDITOR 可读报表', editorRead.status === 200, editorRead.status);
  const editorConnect = await req('POST', '/admin/insights/connect', {
    token: editorToken, slug: slugA,
  });
  check('EDITOR 不能发起接入 → 403', editorConnect.status === 403, editorConnect.status);

  // 只读账号是这一页的主要读者之一(老板给业务员开的),必须真能看到报表——
  // 后台导航按 VIEWER 可见渲染,若后端卡在 EDITOR,只读账号点进来就是一片 403。
  const viewerEmail = `gsc-viewer-${uniq}@demo.com`;
  const inviteViewer = await req('POST', '/admin/members/invite', {
    token: ownerA, slug: slugA,
    body: { email: viewerEmail, role: 'VIEWER', initialPassword: pw },
  });
  check('邀请 VIEWER 201', inviteViewer.status === 201, inviteViewer.json ?? inviteViewer.status);
  const viewerToken: string = (await login(viewerEmail, pw)).json?.token;
  for (const path of ['status', 'overview', 'queries', 'pages', 'opportunities']) {
    const r = await req('GET', `/admin/insights/${path}`, { token: viewerToken, slug: slugA });
    check(`VIEWER 可读 ${path}`, r.status === 200, r.status);
  }
  const viewerConnect = await req('POST', '/admin/insights/connect', {
    token: viewerToken, slug: slugA,
  });
  check('VIEWER 不能发起接入 → 403', viewerConnect.status === 403, viewerConnect.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  await prisma.$disconnect();
  if (fail > 0) process.exit(1);
}

main().catch(async (e) => {
  console.error('测试脚本异常:', e);
  await prisma.$disconnect();
  process.exit(1);
});
