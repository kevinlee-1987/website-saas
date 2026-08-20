// 自测脚本:验收赢利运营层 — 租户用量看板 + 平台用量/收入报表 + 低额度跨阈值告警。
// 前提:API 已起在 http://localhost:3001,DB 已 seed,AiModule 已接进 app.module,
//       stub 模式(ANTHROPIC_API_KEY 为空)即可跑通(无需真 key)。
// 运行(由 Commander 整合后):tsx test/ai-report.e2e.ts
// 本 sub-agent 不自行启动 :3001,仅保证编译通过。

const BASE = process.env.API_BASE ?? 'http://localhost:3001';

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
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* no body */
  }
  return { status: res.status, json };
}

async function login(email: string, password: string) {
  return req('POST', '/auth/login', { body: { email, password } });
}

async function main() {
  console.log('=== 登录 ===');
  const adminLogin = await login((process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com'), (process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me'));
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const nonce = Math.random().toString(36).slice(2, 9);
  const demoSlug = `ai-report-${nonce}`;
  const ownerEmail = `owner-${demoSlug}@demo.com`;
  const ownerPassword = 'ai-report-pass-1234';
  const created = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: {
      slug: demoSlug,
      name: 'AI Report QA Tenant',
      ownerEmail,
      ownerPassword,
    },
  });
  check('开通一次性报表租户', created.status === 201, created.status);
  const demoId: string = created.json?.id;
  const ownerLogin = await login(ownerEmail, ownerPassword);
  check('报表租户 owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken: string = ownerLogin.json?.token;

  console.log('=== 充值 + 几次 AI 调用 ===');
  const grant = await req('POST', `/platform/tenants/${demoId}/ai-credits`, {
    token: adminToken,
    body: { amount: 500 },
  });
  check('充值 500 → 200/201', grant.status === 200 || grant.status === 201, grant.status);

  // 触发几次不同功能的调用,产生 byFeature 数据。
  await req('POST', '/admin/ai/content', {
    token: ownerToken,
    slug: demoSlug,
    body: { kind: 'marketing', brief: '主打轻薄的笔记本' },
  });
  await req('POST', '/admin/ai/seo', {
    token: ownerToken,
    slug: demoSlug,
    body: { target: 'product', title: '轻薄笔记本' },
  });
  await req('POST', '/admin/ai/topics', {
    token: ownerToken,
    slug: demoSlug,
    body: { industry: '消费电子', count: 3 },
  });

  console.log('=== 租户用量看板 GET /admin/ai/usage-summary ===');
  const summary = await req('GET', '/admin/ai/usage-summary', {
    token: ownerToken,
    slug: demoSlug,
  });
  check('usage-summary 200', summary.status === 200, summary.status);
  check('balance 为数字', typeof summary.json?.balance === 'number', summary.json);
  check(
    'totalConsumed 为数字且 > 0',
    typeof summary.json?.totalConsumed === 'number' && summary.json.totalConsumed > 0,
    summary.json?.totalConsumed,
  );
  check(
    'byFeature 数组含 credits/calls',
    Array.isArray(summary.json?.byFeature) &&
      summary.json.byFeature.length > 0 &&
      typeof summary.json.byFeature[0].credits === 'number' &&
      typeof summary.json.byFeature[0].calls === 'number',
    summary.json?.byFeature,
  );
  check(
    'recent 数组(<=20)',
    Array.isArray(summary.json?.recent) && summary.json.recent.length <= 20,
    summary.json?.recent?.length,
  );
  check('lowCredits 为布尔', typeof summary.json?.lowCredits === 'boolean', summary.json?.lowCredits);
  // byFeature 合计 == totalConsumed(同租户聚合一致性)
  const sumByFeature = (summary.json?.byFeature ?? []).reduce(
    (s: number, f: any) => s + (f.credits ?? 0),
    0,
  );
  check(
    'byFeature 合计 == totalConsumed',
    sumByFeature === summary.json?.totalConsumed,
    { sumByFeature, totalConsumed: summary.json?.totalConsumed },
  );

  // VIEWER 以下无权(无 token → 401)
  const noAuthSummary = await req('GET', '/admin/ai/usage-summary', { slug: demoSlug });
  check('usage-summary 无 token → 401', noAuthSummary.status === 401, noAuthSummary.status);

  console.log('=== 平台报表 GET /platform/ai-report ===');
  const report = await req('GET', '/platform/ai-report', { token: adminToken });
  check('ai-report SUPER_ADMIN 200', report.status === 200, report.status);
  check(
    'totalCreditsConsumed 为数字',
    typeof report.json?.totalCreditsConsumed === 'number',
    report.json?.totalCreditsConsumed,
  );
  check(
    'totalCreditsGranted >= 500',
    typeof report.json?.totalCreditsGranted === 'number' &&
      report.json.totalCreditsGranted >= 500,
    report.json?.totalCreditsGranted,
  );
  check(
    'totalCostMicroUsd 为数字',
    typeof report.json?.totalCostMicroUsd === 'number',
    report.json?.totalCostMicroUsd,
  );
  check('byFeature 为数组', Array.isArray(report.json?.byFeature), report.json?.byFeature);
  check(
    'byProvider 为数组(provider 无冒号)',
    Array.isArray(report.json?.byProvider) &&
      (report.json.byProvider.length === 0 ||
        !String(report.json.byProvider[0].provider).includes(':')),
    report.json?.byProvider,
  );
  check(
    'topTenants 为数组(<=20)含 slug/name/consumed/balance',
    Array.isArray(report.json?.topTenants) &&
      report.json.topTenants.length <= 20 &&
      (report.json.topTenants.length === 0 ||
        (typeof report.json.topTenants[0].slug === 'string' &&
          typeof report.json.topTenants[0].consumed === 'number' &&
          typeof report.json.topTenants[0].balance === 'number')),
    report.json?.topTenants,
  );

  console.log('=== 平台报表权限 ===');
  // 租户 token → 403(PlatformRoleGuard 拒绝 type!=='platform')
  const tenantReport = await req('GET', '/platform/ai-report', {
    token: ownerToken,
    slug: demoSlug,
  });
  check('租户 token 查报表 → 403', tenantReport.status === 403, tenantReport.status);
  // 无 token → 401
  const noAuthReport = await req('GET', '/platform/ai-report');
  check('报表无 token → 401', noAuthReport.status === 401, noAuthReport.status);

  console.log('=== 低额度跨阈值:再调一次不报错 ===');
  // 阈值默认 100。把余额耗到阈值以下,跨越点会触发 fire-and-forget 告警,
  // 业务不应受影响(仍 200 直到额度耗尽)。
  // 用 image 端点(每张 20 credits)排空,远少于 content(~3)的迭代数即可耗尽。
  let calledOk = false;
  let last402 = false;
  for (let i = 0; i < 400; i++) {
    const r = await req('POST', '/admin/ai/image', {
      token: ownerToken,
      slug: demoSlug,
      body: { prompt: '跨阈值告警测试图' },
    });
    if (r.status === 200) calledOk = true;
    if (r.status === 402) {
      last402 = true;
      break;
    }
  }
  check('跨阈值期间调用仍 200(告警不阻塞业务)', calledOk);
  check('额度最终耗尽 → 402', last402);

  // 跨阈值后 usage-summary 应标记 lowCredits=true(余额已 < 100)
  const summary2 = await req('GET', '/admin/ai/usage-summary', {
    token: ownerToken,
    slug: demoSlug,
  });
  check(
    '耗尽后 lowCredits=true',
    summary2.status === 200 && summary2.json?.lowCredits === true,
    summary2.json?.balance,
  );

  await req('DELETE', `/platform/tenants/${demoId}`, { token: adminToken });

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
