// 自动托管 e2e —— 把四期串成"不用管,它自己会跑"。
//
// 这一块的价值全在"老板什么都不做"这个前提上,所以测的是:
//   - 前置没满足时**不硬来**,而且说清楚在等什么(老板得知道自己要补什么)
//   - 条件一满足就**自动往下推**,不需要他去点任何开关
//   - **幂等**:重复跑不重复做、不重复发邮件(这是自动化功能最容易翻车的地方)
//   - 自动开启写文章时是**审批档**,不会一上来就往客户站上发东西
//   - 他批过一篇之后**自动转无人值守**,而且是立刻转,不等第二天
//   - **不替客户花钱**:AI 收录要产生外部调用费用,永远保持"需要他自己决定"
//   - 关掉托管就真的什么都不做
//
// 前提:API 已起在 http://localhost:3001(建议 THROTTLE_DISABLED=1),DB 已 seed。
// 运行: tsx test/growth-autopilot.e2e.ts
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

// 托管推进会连带触发接入验证、回补、拟题、生成等一串任务,全部等排空才断言。
async function waitAllJobs(ms = 150_000): Promise<boolean> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const left = await prisma.backgroundJob.count({
      where: {
        type: { startsWith: 'growth.' },
        status: { in: ['PENDING', 'RUNNING'] },
      },
    });
    if (left === 0) return true;
    await sleep(800);
  }
  return false;
}

// 触发一次托管推进(每次不同幂等键,模拟"第二天又来看一眼")。
async function reconcile(tenantId: string, tag: string): Promise<void> {
  await prisma.backgroundJob.create({
    data: {
      type: 'growth.autopilot',
      payload: { tenantId, day: tag },
      idempotencyKey: `growth.autopilot:${tenantId}:${tag}`,
      tenantId,
      maxAttempts: 3,
    },
  });
  await waitAllJobs();
}

const mailCount = (slug: string) =>
  prisma.backgroundJob.count({
    where: {
      type: 'notification.email',
      payload: { path: ['subject'], string_contains: slug },
    },
  });

const stepOf = (json: any, key: string) =>
  (json?.steps ?? []).find((s: any) => s.key === key);

async function main() {
  const uniq = Math.random().toString(36).slice(2, 7);
  const pw = 'autopilotpass123';

  console.log('=== 准备租户 ===');
  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const slugA = `ap-a-${uniq}`;
  const r = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: { slug: slugA, name: `托管 ${slugA}`, ownerEmail: `${slugA}@demo.com`, ownerPassword: pw },
  });
  check('开通租户', r.status === 201, r.json ?? r.status);
  const ownerA: string = (await login(`${slugA}@demo.com`, pw)).json?.token;

  const listed = await req('GET', '/platform/tenants', { token: adminToken });
  const allTenants = Array.isArray(listed.json) ? listed.json : (listed.json?.items ?? []);
  const tenantA = allTenants.find((t: any) => t.slug === slugA)?.id as string;
  await req('PATCH', `/platform/subscriptions/${tenantA}`, {
    token: adminToken,
    body: { planKey: 'pro', idempotencyKey: `ap-${slugA}` },
  });
  await req('POST', `/platform/tenants/${tenantA}/ai-credits`, {
    token: adminToken,
    body: { amount: 200000 },
  });

  console.log('=== 开箱即默认托管(老板什么都没做) ===');
  const st0 = await req('GET', '/admin/autopilot', { token: ownerA, slug: slugA });
  check('状态可读', st0.status === 200, st0.status);
  check('**默认就是开着的**', st0.json?.enabled === true, st0.json);
  check('给出四个步骤', (st0.json?.steps ?? []).length === 4, st0.json?.steps?.length);
  check('有一句人话总结', typeof st0.json?.summary === 'string' && st0.json.summary.length > 0, st0.json?.summary);

  const s0 = stepOf(st0.json, 'SEARCH_DATA');
  check('第一步在等', s0?.state === 'WAITING', s0);
  check('说清楚在等域名', (s0?.detail ?? '').includes('域名'), s0?.detail);

  console.log('=== 前置没满足时不硬来 ===');
  await reconcile(tenantA, `t1-${uniq}`);
  const conn0 = await prisma.gscConnection.findUnique({ where: { tenantId: tenantA } });
  check('没有强行去接搜索数据', conn0 === null, conn0);
  const mails0 = await mailCount(slugA);
  check('也没有发无谓的邮件', mails0 === 0, mails0);

  console.log('=== 域名生效 + 发布页面 → 自动接搜索数据 ===');
  const hostA = `${slugA}.example.test`;
  await req('POST', '/admin/domains', { token: ownerA, slug: slugA, body: { hostname: hostA } });
  await prisma.domain.update({ where: { hostname: hostA }, data: { status: 'ACTIVE' } });

  // 只有域名、还没发布页面 —— 应当停在"先发个页面"。
  await reconcile(tenantA, `t2-${uniq}`);
  const st1 = await req('GET', '/admin/autopilot', { token: ownerA, slug: slugA });
  const s1 = stepOf(st1.json, 'SEARCH_DATA');
  check('缺已发布页面时仍不接', s1?.state === 'WAITING', s1);
  check('提示去发个页面', (s1?.detail ?? '').includes('页面'), s1?.detail);

  const page = await req('POST', '/admin/pages', {
    token: ownerA, slug: slugA, body: { title: '关于我们', slug: `about-${uniq}`, content: '正文' },
  });
  await req('PATCH', `/admin/pages/${page.json?.id}/status`, {
    token: ownerA, slug: slugA, body: { status: 'PUBLISHED' },
  });

  // 账号池要有容量。
  const pool = await req('GET', '/platform/gsc-accounts', { token: adminToken });
  const hasCapacity = (pool.json ?? []).some(
    (a: any) => a.status === 'ACTIVE' && a.propertyCount < a.maxProperties,
  );
  if (!hasCapacity) {
    await req('POST', '/platform/gsc-accounts', {
      token: adminToken,
      body: { email: `ap-pool-${uniq}@platform.test`, refreshToken: `fake-${uniq}`, maxProperties: 50 },
    });
  }

  await reconcile(tenantA, `t3-${uniq}`);
  const st2 = await req('GET', '/admin/autopilot', { token: ownerA, slug: slugA });
  const s2 = stepOf(st2.json, 'SEARCH_DATA');
  check('**自动接上了,老板没点过任何按钮**', s2?.state === 'DONE', s2);
  check('记录了接管时间', !!s2?.doneAt, s2);
  const mails1 = await mailCount(slugA);
  check('告诉了老板这件事', mails1 === 1, mails1);

  console.log('=== 资料不够时不硬写,并说清楚要补什么 ===');
  await reconcile(tenantA, `t4-${uniq}`);
  const st3 = await req('GET', '/admin/autopilot', { token: ownerA, slug: slugA });
  const s3 = stepOf(st3.json, 'WRITING');
  check('没有强行开始写', s3?.state === 'WAITING', s3);
  check(
    '明确告诉他补产品资料(这是他唯一要做的事)',
    (s3?.detail ?? '').includes('规格') || (s3?.detail ?? '').includes('资料'),
    s3?.detail,
  );
  const cfgNone = await prisma.contentAutomation.findUnique({ where: { tenantId: tenantA } });
  check('没有偷偷把写文章打开', !cfgNone?.enabled, cfgNone);

  console.log('=== 补齐产品资料 → 自动开始写(审批档) ===');
  for (let i = 1; i <= 3; i++) {
    const p = await req('POST', '/admin/products', {
      token: ownerA, slug: slugA,
      body: {
        title: `重磅卫衣 ${i}`,
        slug: `hoodie-${i}-${uniq}`,
        description: `面向欧美批发市场的重磅卫衣 ${i}`,
        moq: 100 * i,
        leadTime: `${20 + i} 天`,
        specs: [
          { label: '克重', value: `${300 + i * 10}gsm` },
          { label: '成分', value: '80% 棉 20% 涤' },
        ],
        variants: [
          { sku: `HD-${i}-${uniq}`, attrs: { color: 'black', size: 'M' }, basePrice: `${8 + i}.00` },
        ],
      },
    });
    await req('PATCH', `/admin/products/${p.json?.id}/status`, {
      token: ownerA, slug: slugA, body: { status: 'PUBLISHED' },
    });
  }

  await reconcile(tenantA, `t5-${uniq}`);
  const st4 = await req('GET', '/admin/autopilot', { token: ownerA, slug: slugA });
  const s4 = stepOf(st4.json, 'WRITING');
  check('**自动开始写文章了**', s4?.state === 'DONE', s4);
  const cfg = await prisma.contentAutomation.findUnique({ where: { tenantId: tenantA } });
  check('确实开了', cfg?.enabled === true, cfg);
  check(
    '**是审批档,不会一上来就往客户站上发东西**',
    cfg?.mode === 'APPROVAL',
    cfg?.mode,
  );
  const topics = await prisma.topicCandidate.count({ where: { tenantId: tenantA } });
  check('顺手挑好了第一批选题', topics > 0, topics);
  const mails2 = await mailCount(slugA);
  check('又告诉了老板一次', mails2 === 2, mails2);

  console.log('=== 幂等:再推两次不会重复做、也不重复发邮件 ===');
  await reconcile(tenantA, `t6-${uniq}`);
  await reconcile(tenantA, `t7-${uniq}`);
  const mails3 = await mailCount(slugA);
  check('邮件数没变', mails3 === 2, { mails2, mails3 });
  const topicsAfter = await prisma.topicCandidate.count({ where: { tenantId: tenantA } });
  check('没有重复立项', topicsAfter === topics, { topics, topicsAfter });
  const cfgAfter = await prisma.contentAutomation.findUnique({ where: { tenantId: tenantA } });
  check('仍然是审批档(没有自作主张升档)', cfgAfter?.mode === 'APPROVAL', cfgAfter?.mode);

  console.log('=== 不替客户花钱:AI 收录永远要他自己决定 ===');
  const aeoStep = stepOf(st4.json, 'AI_VISIBILITY');
  check('标记为需要他自己决定', aeoStep?.state === 'MANUAL', aeoStep);
  check('说明了为什么(会产生费用)', (aeoStep?.detail ?? '').includes('费用'), aeoStep?.detail);
  check('给了跳转入口', aeoStep?.actionHref === '/admin/aeo', aeoStep);
  const aeoCfg = await prisma.aeoConfig.findUnique({ where: { tenantId: tenantA } });
  check('**没有偷偷替他打开**', !aeoCfg?.enabled, aeoCfg);

  console.log('=== 批准一篇 → 立刻转无人值守(不等第二天) ===');
  const reviewable = await prisma.topicCandidate.findFirst({
    where: { tenantId: tenantA, status: 'NEEDS_REVIEW', postId: { not: null } },
    select: { id: true },
  });
  check('有可批准的草稿', !!reviewable, reviewable);
  if (reviewable) {
    const ap = await req('POST', `/admin/content-automation/topics/${reviewable.id}/approve`, {
      token: ownerA, slug: slugA,
    });
    check('批准 200', ap.status === 200, ap.json ?? ap.status);
    // 批准时会顺手投一个托管推进任务,等它跑完 —— 不需要再手动触发。
    check('托管任务自动跑完', await waitAllJobs(), '任务超时');

    const cfgFinal = await prisma.contentAutomation.findUnique({ where: { tenantId: tenantA } });
    check('**自动转成了无人值守**', cfgFinal?.mode === 'UNATTENDED', cfgFinal?.mode);
    const st5 = await req('GET', '/admin/autopilot', { token: ownerA, slug: slugA });
    check('进度里体现出来', stepOf(st5.json, 'UNATTENDED')?.state === 'DONE', st5.json?.steps);
    const mails4 = await mailCount(slugA);
    check('告诉了他"以后不用再点"', mails4 === 3, mails4);

    // 转档只做一次:再推也不该重复通知。
    await reconcile(tenantA, `t8-${uniq}`);
    const mails5 = await mailCount(slugA);
    check('转档通知不重复发', mails5 === 3, { mails4, mails5 });
  }

  console.log('=== 关掉托管就真的什么都不做 ===');
  const off = await req('PATCH', '/admin/autopilot', {
    token: ownerA, slug: slugA, body: { enabled: false },
  });
  check('关闭 200', off.status === 200, off.status);
  check('总结里说明已关闭', (off.json?.summary ?? '').includes('关闭'), off.json?.summary);
  const beforeOff = await mailCount(slugA);
  // 制造一个"本可以推进"的状态:把托管记录清成从未接管过。
  await prisma.growthAutopilot.update({
    where: { tenantId: tenantA },
    data: { gscConnectedAt: null, contentEnabledAt: null, unattendedAt: null },
  });
  await reconcile(tenantA, `t9-${uniq}`);
  const afterOff = await mailCount(slugA);
  check('关闭期间不做任何事', afterOff === beforeOff, { beforeOff, afterOff });

  console.log('=== 权限 ===');
  const editorEmail = `ap-editor-${uniq}@demo.com`;
  await req('POST', '/admin/members/invite', {
    token: ownerA, slug: slugA,
    body: { email: editorEmail, role: 'EDITOR', initialPassword: pw },
  });
  const editorToken: string = (await login(editorEmail, pw)).json?.token;
  const editorRead = await req('GET', '/admin/autopilot', { token: editorToken, slug: slugA });
  check('EDITOR 可看进度', editorRead.status === 200, editorRead.status);
  const editorPatch = await req('PATCH', '/admin/autopilot', {
    token: editorToken, slug: slugA, body: { enabled: true },
  });
  check('EDITOR 不能关掉托管 → 403', editorPatch.status === 403, editorPatch.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  await prisma.$disconnect();
  if (fail > 0) process.exit(1);
}

main().catch(async (e) => {
  console.error('测试脚本异常:', e);
  await prisma.$disconnect();
  process.exit(1);
});
