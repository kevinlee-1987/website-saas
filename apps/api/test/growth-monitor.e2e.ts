// 下滑监测与提醒 e2e(增长第三期)。
//
// 判定阈值本身由 alert-rules.spec.ts 逐条钉住(31 例,纯函数)。
// 这里测的是那些**只有跑起来才会暴露**的事,而它们恰恰决定产品会不会变成骚扰:
//   - 去重:同一个问题连查三天,只留一条并累加次数,不是三条
//   - 冷却:同一条告警不会天天发邮件
//   - 自动收敛:指标回升后自动标记已解决,不留一屏噪音让老板手动清
//   - 复发:已解决的问题再次出现要回到未处理
//   - 关掉监测就真的不检测
//   - 跨租户隔离与 RBAC
//
// 数据用 Prisma 直接铺 GscKeywordDaily —— 这是**上游外部数据**(Google 回传的),
// 与 commercial-domain 用 Prisma 模拟 DNS 供应商状态是同一类做法:
// 要造"上周有量、这周归零"这种场景,只能直接给定上游数据。
// 业务断言一律走 HTTP。
//
// 前提:API 已起在 http://localhost:3001(建议 THROTTLE_DISABLED=1),DB 已 seed。
// 运行: tsx test/growth-monitor.e2e.ts
import { PrismaClient } from '@prisma/client';

const BASE = process.env.API_BASE ?? 'http://localhost:3001';
const prisma = new PrismaClient();

// 与后端 SYNC_LAG_DAYS 一致:数据只到 3 天前,窗口要跳过还在回填的那几天。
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
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function utcDay(offsetDays: number): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - offsetDays);
  return d;
}

async function waitChecks(ms = 60_000): Promise<boolean> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const left = await prisma.backgroundJob.count({
      where: { type: 'growth.monitor-check', status: { in: ['PENDING', 'RUNNING'] } },
    });
    if (left === 0) return true;
    await sleep(600);
  }
  return false;
}

// 投一次检测任务并等它跑完。每次用不同幂等键,以便模拟"连续多天检测"。
async function runCheck(tenantId: string, tag: string): Promise<void> {
  await prisma.backgroundJob.create({
    data: {
      type: 'growth.monitor-check',
      payload: { tenantId, day: tag },
      idempotencyKey: `growth.monitor-check:${tenantId}:${tag}`,
      tenantId,
      maxAttempts: 3,
    },
  });
  await waitChecks();
}

async function main() {
  const uniq = Math.random().toString(36).slice(2, 7);
  const pw = 'monitorpass12345';

  console.log('=== 准备租户 ===');
  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const slugA = `mon-a-${uniq}`;
  const slugB = `mon-b-${uniq}`;
  for (const slug of [slugA, slugB]) {
    const r = await req('POST', '/platform/tenants', {
      token: adminToken,
      body: { slug, name: `监测 ${slug}`, ownerEmail: `${slug}@demo.com`, ownerPassword: pw },
    });
    check(`开通租户 ${slug}`, r.status === 201, r.json ?? r.status);
  }
  const ownerA: string = (await login(`${slugA}@demo.com`, pw)).json?.token;
  const ownerB: string = (await login(`${slugB}@demo.com`, pw)).json?.token;

  const listed = await req('GET', '/platform/tenants', { token: adminToken });
  const allTenants = Array.isArray(listed.json) ? listed.json : (listed.json?.items ?? []);
  const idOf = (slug: string) => allTenants.find((t: any) => t.slug === slug)?.id as string;
  const tenantA = idOf(slugA);
  const tenantB = idOf(slugB);

  // free 套餐席位不够,后面邀请 EDITOR/VIEWER 会失败(表现为登录 401 而不是明显的邀请报错)。
  for (const id of [tenantA, tenantB]) {
    await req('PATCH', `/platform/subscriptions/${id}`, {
      token: adminToken,
      body: { planKey: 'pro', idempotencyKey: `mon-${id}` },
    });
  }

  console.log('=== 未接搜索数据时给出明确原因 ===');
  const cfg0 = await req('GET', '/admin/monitor', { token: ownerA, slug: slugA });
  check('配置可读', cfg0.status === 200, cfg0.status);
  check('默认就是开着的', cfg0.json?.enabled === true, cfg0.json);
  check(
    '提示先接搜索数据',
    (cfg0.json?.blockedReason ?? '').includes('搜索数据'),
    cfg0.json?.blockedReason,
  );

  console.log('=== 铺上游数据:上周正常,本周腰斩 + 一个词掉出第一页 + 一个页面归零 ===');
  // 造一条 ACTIVE 连接(监测的前置条件)。GSC 接入链路本身由 gsc.e2e 覆盖,
  // 这里只需要它的结果状态。
  const account = await prisma.gscAccount.create({
    data: {
      email: `mon-pool-${uniq}@platform.test`,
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
  const push = (
    dayOffset: number,
    query: string,
    page: string,
    clicks: number,
    impressions: number,
    position: number,
  ) => {
    rows.push({
      tenantId: tenantA,
      connectionId: conn.id,
      date: utcDay(dayOffset),
      query,
      page,
      clicks,
      impressions,
      position,
    });
  };

  // 上一窗口(第 LAG+WINDOW .. LAG+2*WINDOW-1 天前):一切正常。
  for (let i = 0; i < WINDOW; i++) {
    const d = LAG + WINDOW + i;
    push(d, 'silicone hose supplier', '/site/products/hose', 6, 60, 5.2);
    push(d, 'flange gasket factory', '/site/products/gasket', 4, 40, 9.0);
    push(d, 'about our factory', '/site/about', 5, 50, 7.5);
  }
  // 当前窗口(最近 WINDOW 天,跳过 LAG):
  //   - 主词排名从 5.2 掉到 14(掉出第一页)
  //   - gasket 词彻底没量
  //   - /site/about 页面完全归零
  for (let i = 0; i < WINDOW; i++) {
    const d = LAG + i;
    push(d, 'silicone hose supplier', '/site/products/hose', 1, 55, 14.0);
  }
  await prisma.gscKeywordDaily.createMany({ data: rows });

  const cfg1 = await req('GET', '/admin/monitor', { token: ownerA, slug: slugA });
  check('接入后不再有阻塞原因', !cfg1.json?.blockedReason, cfg1.json?.blockedReason);

  console.log('=== 第一次检测:该报的都报出来 ===');
  await runCheck(tenantA, `d1-${uniq}`);
  const alerts1 = await req('GET', '/admin/monitor/alerts', { token: ownerA, slug: slugA });
  check('告警列表 200', alerts1.status === 200, alerts1.status);
  const kinds = (alerts1.json?.items ?? []).map((a: any) => a.kind);
  check('报出站点整体下滑', kinds.includes('TRAFFIC_DROP'), kinds);
  check('报出关键词排名下滑', kinds.includes('KEYWORD_DROP'), kinds);
  check('报出关键词彻底没量', kinds.includes('KEYWORD_LOST'), kinds);
  check('报出页面流量归零', kinds.includes('PAGE_LOST'), kinds);
  check('未处理计数正确', alerts1.json?.openCount === alerts1.json?.total, alerts1.json);

  const drop = (alerts1.json?.items ?? []).find((a: any) => a.kind === 'KEYWORD_DROP');
  check('掉出第一页判为 CRITICAL', drop?.severity === 'CRITICAL', drop);
  check('说明是人话不是百分比', /第 .* 位/.test(drop?.body ?? ''), drop?.body);
  check('带上判定时的指标快照', typeof drop?.metrics?.previousPosition === 'number', drop?.metrics);
  check('严重的排在前面', alerts1.json?.items?.[0]?.severity === 'CRITICAL', alerts1.json?.items?.[0]);

  console.log('=== 只发一封汇总邮件,不是每条一封 ===');
  const mails1 = await prisma.backgroundJob.count({
    where: { type: 'notification.email', payload: { path: ['subject'], string_contains: slugA } },
  });
  check('本次只入队 1 封邮件', mails1 === 1, mails1);

  console.log('=== 去重:连查三天不会变成三条 ===');
  const before = alerts1.json?.total ?? 0;
  await runCheck(tenantA, `d2-${uniq}`);
  await runCheck(tenantA, `d3-${uniq}`);
  const alerts2 = await req('GET', '/admin/monitor/alerts', { token: ownerA, slug: slugA });
  check('条数没变', alerts2.json?.total === before, { before, after: alerts2.json?.total });
  const dropAgain = (alerts2.json?.items ?? []).find((a: any) => a.kind === 'KEYWORD_DROP');
  check('出现次数累加到 3', dropAgain?.occurrences === 3, dropAgain?.occurrences);
  check('首次出现时间不变', dropAgain?.firstSeenAt === drop?.firstSeenAt, {
    first: drop?.firstSeenAt,
    now: dropAgain?.firstSeenAt,
  });
  check('最近出现时间在推进', dropAgain?.lastSeenAt >= drop?.lastSeenAt, dropAgain?.lastSeenAt);

  console.log('=== 冷却:问题还在,但不会天天发邮件 ===');
  const mails2 = await prisma.backgroundJob.count({
    where: { type: 'notification.email', payload: { path: ['subject'], string_contains: slugA } },
  });
  check('两次复查没有再发邮件', mails2 === 1, mails2);

  console.log('=== 标记"知道了" ===');
  const ack = await req(`POST`, `/admin/monitor/alerts/${drop.id}/acknowledge`, {
    token: ownerA, slug: slugA,
  });
  check('标记 200', ack.status === 200, ack.json ?? ack.status);
  check('状态转为已知悉', ack.json?.status === 'ACKNOWLEDGED', ack.json?.status);
  const afterAck = await req('GET', '/admin/monitor/alerts', { token: ownerA, slug: slugA });
  check('未处理计数相应减少', afterAck.json?.openCount === before - 1, {
    openCount: afterAck.json?.openCount,
    total: before,
  });

  console.log('=== 自动收敛:指标回升后自动标记已解决 ===');
  // 把当前窗口补成和上一窗口一样好 —— 问题不复存在。
  const fix: any[] = [];
  for (let i = 0; i < WINDOW; i++) {
    const d = LAG + i;
    fix.push({
      tenantId: tenantA, connectionId: conn.id, date: utcDay(d),
      query: 'flange gasket factory', page: '/site/products/gasket',
      clicks: 4, impressions: 40, position: 9.0,
    });
    fix.push({
      tenantId: tenantA, connectionId: conn.id, date: utcDay(d),
      query: 'about our factory', page: '/site/about',
      clicks: 5, impressions: 50, position: 7.5,
    });
  }
  await prisma.gscKeywordDaily.createMany({ data: fix });
  // 主词也恢复到原排名。
  await prisma.gscKeywordDaily.updateMany({
    where: {
      tenantId: tenantA,
      query: 'silicone hose supplier',
      date: { gte: utcDay(LAG + WINDOW - 1) },
    },
    data: { position: 5.2, clicks: 6 },
  });

  await runCheck(tenantA, `d4-${uniq}`);
  const resolved = await req('GET', '/admin/monitor/alerts?status=RESOLVED', {
    token: ownerA, slug: slugA,
  });
  check('已解决里出现了之前的告警', (resolved.json?.total ?? 0) > 0, resolved.json?.total);
  const openNow = await req('GET', '/admin/monitor/alerts?status=OPEN', {
    token: ownerA, slug: slugA,
  });
  check('未处理清空', (openNow.json?.total ?? -1) === 0, openNow.json?.total);
  check(
    '已知悉的那条也被收敛(问题没了就不该继续挂着)',
    (resolved.json?.items ?? []).some((a: any) => a.id === drop.id),
    resolved.json?.items?.map((a: any) => a.id),
  );

  console.log('=== 复发:问题再次出现要回到未处理 ===');
  await prisma.gscKeywordDaily.updateMany({
    where: {
      tenantId: tenantA,
      query: 'silicone hose supplier',
      date: { gte: utcDay(LAG + WINDOW - 1) },
    },
    data: { position: 14.0, clicks: 1 },
  });
  await runCheck(tenantA, `d5-${uniq}`);
  const reopened = await req('GET', '/admin/monitor/alerts?status=OPEN', {
    token: ownerA, slug: slugA,
  });
  check('复发后重新回到未处理', (reopened.json?.total ?? 0) > 0, reopened.json?.total);
  const reDrop = (reopened.json?.items ?? []).find((a: any) => a.id === drop.id);
  check('复用同一条而不是新建', !!reDrop, reopened.json?.items?.map((a: any) => a.id));
  const mails3 = await prisma.backgroundJob.count({
    where: { type: 'notification.email', payload: { path: ['subject'], string_contains: slugA } },
  });
  check('复发会再发一次邮件(冷却不适用于复发)', mails3 === 2, mails3);

  console.log('=== 月度目标与进度 ===');
  const badTarget = await req('PATCH', '/admin/monitor', {
    token: ownerA, slug: slugA, body: { monthlyClickTarget: 0 },
  });
  check('目标非正整数 → 400', badTarget.status === 400, badTarget.status);
  const badEmail = await req('PATCH', '/admin/monitor', {
    token: ownerA, slug: slugA, body: { notifyEmail: 'not-an-email' },
  });
  check('邮箱格式不对 → 400', badEmail.status === 400, badEmail.status);

  const setGoal = await req('PATCH', '/admin/monitor', {
    token: ownerA, slug: slugA, body: { monthlyClickTarget: 100000 },
  });
  check('设目标 200', setGoal.status === 200, setGoal.json ?? setGoal.status);
  check('返回进度', !!setGoal.json?.progress, setGoal.json);
  check('给出外推值', typeof setGoal.json?.progress?.projected === 'number', setGoal.json?.progress);
  check('目标高得离谱时 onTrack=false', setGoal.json?.progress?.onTrack === false, setGoal.json?.progress);

  console.log('=== 关掉监测就真的不检测 ===');
  const off = await req('PATCH', '/admin/monitor', {
    token: ownerA, slug: slugA, body: { enabled: false },
  });
  check('关闭 200', off.status === 200, off.status);
  // 先把所有告警清成已解决,再检测一次:关着就不该有任何新增。
  await prisma.growthAlert.updateMany({
    where: { tenantId: tenantA },
    data: { status: 'RESOLVED', resolvedAt: new Date() },
  });
  await runCheck(tenantA, `d6-${uniq}`);
  const whenOff = await req('GET', '/admin/monitor/alerts?status=OPEN', {
    token: ownerA, slug: slugA,
  });
  check('关闭期间不产生新告警', (whenOff.json?.total ?? -1) === 0, whenOff.json?.total);
  await req('PATCH', '/admin/monitor', { token: ownerA, slug: slugA, body: { enabled: true } });

  console.log('=== 跨租户隔离 ===');
  const bAlerts = await req('GET', '/admin/monitor/alerts', { token: ownerB, slug: slugB });
  check('B 看不到 A 的告警', (bAlerts.json?.total ?? -1) === 0, bAlerts.json?.total);
  const crossAck = await req('POST', `/admin/monitor/alerts/${drop.id}/acknowledge`, {
    token: ownerB, slug: slugB,
  });
  check('B 拿 A 的告警 id 标记 → 404', crossAck.status === 404, crossAck.status);
  const crossSlug = await req('GET', '/admin/monitor/alerts', { token: ownerB, slug: slugA });
  check('B token 带 A 的 slug → 拒', [401, 403].includes(crossSlug.status), crossSlug.status);

  console.log('=== RBAC ===');
  const editorEmail = `mon-editor-${uniq}@demo.com`;
  await req('POST', '/admin/members/invite', {
    token: ownerA, slug: slugA,
    body: { email: editorEmail, role: 'EDITOR', initialPassword: pw },
  });
  const editorToken: string = (await login(editorEmail, pw)).json?.token;
  const editorRead = await req('GET', '/admin/monitor/alerts', { token: editorToken, slug: slugA });
  check('EDITOR 可读告警', editorRead.status === 200, editorRead.status);
  const editorPatch = await req('PATCH', '/admin/monitor', {
    token: editorToken, slug: slugA, body: { monthlyClickTarget: 500 },
  });
  check('EDITOR 不能改配置 → 403', editorPatch.status === 403, editorPatch.status);

  const viewerEmail = `mon-viewer-${uniq}@demo.com`;
  await req('POST', '/admin/members/invite', {
    token: ownerA, slug: slugA,
    body: { email: viewerEmail, role: 'VIEWER', initialPassword: pw },
  });
  const viewerToken: string = (await login(viewerEmail, pw)).json?.token;
  const viewerRead = await req('GET', '/admin/monitor', { token: viewerToken, slug: slugA });
  check('VIEWER 可读配置', viewerRead.status === 200, viewerRead.status);
  const viewerAck = await req('POST', `/admin/monitor/alerts/${drop.id}/acknowledge`, {
    token: viewerToken, slug: slugA,
  });
  check('VIEWER 不能标记 → 403', viewerAck.status === 403, viewerAck.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  await prisma.$disconnect();
  if (fail > 0) process.exit(1);
}

main().catch(async (e) => {
  console.error('测试脚本异常:', e);
  await prisma.$disconnect();
  process.exit(1);
});
