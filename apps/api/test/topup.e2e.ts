// 自测脚本:验收 Phase4-① AI 计量产品化 — 费率透明 + 自助充值申请闭环。
// 前提:API 已起在 http://localhost:3001,DB 已 seed,AiModule 已接进 app.module。
// 运行(由 Commander 整合后,THROTTLE_DISABLED=1):tsx test/topup.e2e.ts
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

  const ownerLogin = await login('owner@demo.com', 'demo1234');
  check('demo owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken: string = ownerLogin.json?.token;
  const demoSlug = 'demo';

  console.log('=== 费率透明 GET /admin/ai/pricing ===');
  const pricing = await req('GET', '/admin/ai/pricing', {
    token: ownerToken,
    slug: demoSlug,
  });
  check('pricing 200', pricing.status === 200, pricing.status);
  check(
    'creditsPer1kTokens 为数字',
    typeof pricing.json?.creditsPer1kTokens === 'number',
    pricing.json?.creditsPer1kTokens,
  );
  check(
    'creditsPerImage 为数字',
    typeof pricing.json?.creditsPerImage === 'number',
    pricing.json?.creditsPerImage,
  );
  check('balance 为数字', typeof pricing.json?.balance === 'number', pricing.json?.balance);
  check(
    'features 含 9 项',
    Array.isArray(pricing.json?.features) && pricing.json.features.length === 9,
    pricing.json?.features?.length,
  );
  check(
    '每个 feature estCreditsPerCall > 0',
    Array.isArray(pricing.json?.features) &&
      pricing.json.features.every((f: any) => typeof f.estCreditsPerCall === 'number' && f.estCreditsPerCall > 0),
    pricing.json?.features,
  );
  const imageRate = (pricing.json?.features ?? []).find((f: any) => f.feature === 'image');
  check('image feature mode=image', imageRate?.mode === 'image', imageRate);
  const contentRate = (pricing.json?.features ?? []).find((f: any) => f.feature === 'content');
  check('content feature mode=token', contentRate?.mode === 'token', contentRate);
  check('packages 非空', Array.isArray(pricing.json?.packages) && pricing.json.packages.length > 0, pricing.json?.packages);

  console.log('=== ADMIN 提交充值申请 POST /admin/ai/topup-requests ===');
  const create = await req('POST', '/admin/ai/topup-requests', {
    token: ownerToken,
    slug: demoSlug,
    body: { amount: 5000, packageId: 'starter', note: '联系微信 demo' },
  });
  check('提交申请 201', create.status === 201, create.status);
  check('返回 status=PENDING', create.json?.status === 'PENDING', create.json?.status);
  check('返回 amount=5000', create.json?.amount === 5000, create.json?.amount);
  const reqId1: string = create.json?.id;

  // 提交第二条用于后续 reject。
  const create2 = await req('POST', '/admin/ai/topup-requests', {
    token: ownerToken,
    slug: demoSlug,
    body: { amount: 1000, note: '拒绝测试' },
  });
  check('提交第二条 201', create2.status === 201, create2.status);
  const reqId2: string = create2.json?.id;

  // 边界:amount 非正整数 → 400
  const badAmount = await req('POST', '/admin/ai/topup-requests', {
    token: ownerToken,
    slug: demoSlug,
    body: { amount: 0 },
  });
  check('amount=0 → 400', badAmount.status === 400, badAmount.status);

  console.log('=== 租户查自己的申请 GET /admin/ai/topup-requests ===');
  const tenantList = await req('GET', '/admin/ai/topup-requests', {
    token: ownerToken,
    slug: demoSlug,
  });
  check('租户列表 200', tenantList.status === 200, tenantList.status);
  check(
    '租户列表含刚建的申请',
    Array.isArray(tenantList.json) && tenantList.json.some((r: any) => r.id === reqId1),
    tenantList.json?.length,
  );

  console.log('=== 平台查全部待审批 GET /platform/topup-requests ===');
  const platformPending = await req('GET', '/platform/topup-requests?status=PENDING', {
    token: adminToken,
  });
  check('平台 PENDING 列表 200', platformPending.status === 200, platformPending.status);
  const found1 = (platformPending.json ?? []).find((r: any) => r.id === reqId1);
  check('平台看到该 PENDING 申请', !!found1, platformPending.json?.length);
  check('带出 tenantSlug', found1?.tenantSlug === demoSlug, found1?.tenantSlug);

  console.log('=== 审批通过 → 发放额度 + 余额增加 ===');
  const balBefore = (
    await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug })
  ).json?.aiCredits;
  const approve = await req('POST', `/platform/topup-requests/${reqId1}/review`, {
    token: adminToken,
    body: { approve: true },
  });
  check('审批通过 200/201', approve.status === 200 || approve.status === 201, approve.status);
  check('状态 APPROVED', approve.json?.status === 'APPROVED', approve.json?.status);
  check('reviewedAt 有值', !!approve.json?.reviewedAt, approve.json?.reviewedAt);

  const balAfter = (
    await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug })
  ).json?.aiCredits;
  check(
    `余额增加 5000(${balBefore} → ${balAfter})`,
    typeof balBefore === 'number' && typeof balAfter === 'number' && balAfter - balBefore === 5000,
    { balBefore, balAfter },
  );

  // 重复审批同一 id → 拒绝(非 PENDING → 409)
  const reapprove = await req('POST', `/platform/topup-requests/${reqId1}/review`, {
    token: adminToken,
    body: { approve: true },
  });
  check('重复审批 → 409', reapprove.status === 409, reapprove.status);

  console.log('=== 拒绝另一条 → REJECTED 且不发放 ===');
  const balBeforeReject = (
    await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug })
  ).json?.aiCredits;
  const reject = await req('POST', `/platform/topup-requests/${reqId2}/review`, {
    token: adminToken,
    body: { approve: false },
  });
  check('拒绝 200/201', reject.status === 200 || reject.status === 201, reject.status);
  check('状态 REJECTED', reject.json?.status === 'REJECTED', reject.json?.status);
  const balAfterReject = (
    await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug })
  ).json?.aiCredits;
  check('拒绝不发放(余额不变)', balBeforeReject === balAfterReject, {
    balBeforeReject,
    balAfterReject,
  });

  console.log('=== approve/reject 并发竞态:恰一个胜出,账-状态一致 ===');
  const race = await req('POST', '/admin/ai/topup-requests', {
    token: ownerToken,
    slug: demoSlug,
    body: { amount: 3000, note: '并发竞态测试' },
  });
  const raceId: string = race.json?.id;
  check('并发用申请已建 PENDING', race.status === 201 && !!raceId, race.status);
  const balBeforeRace = (
    await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug })
  ).json?.aiCredits;
  // 同一 PENDING 申请并发 approve + reject:条件 updateMany 保证恰一个抢到,另一个 409。
  const [ra, rr] = await Promise.all([
    req('POST', `/platform/topup-requests/${raceId}/review`, { token: adminToken, body: { approve: true } }),
    req('POST', `/platform/topup-requests/${raceId}/review`, { token: adminToken, body: { approve: false } }),
  ]);
  const okCount = [ra, rr].filter((r) => r.status === 200 || r.status === 201).length;
  const conflictCount = [ra, rr].filter((r) => r.status === 409).length;
  check('并发:恰 1 成功 + 1 个 409', okCount === 1 && conflictCount === 1, { ra: ra.status, rr: rr.status });
  const finalReq = (
    await req('GET', '/platform/topup-requests', { token: adminToken })
  ).json?.find((r: any) => r.id === raceId);
  const balAfterRace = (
    await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug })
  ).json?.aiCredits;
  const delta = balAfterRace - balBeforeRace;
  // 终态与胜出方一致:approve 胜 → 恰发 3000;reject 胜 → 不发。二者互斥,杜绝双发/账-状态错位。
  const consistent =
    (finalReq?.status === 'APPROVED' && delta === 3000) ||
    (finalReq?.status === 'REJECTED' && delta === 0);
  check('并发:终态与发放一致(不双发/不账-状态错位)', consistent, { status: finalReq?.status, delta });

  console.log('=== 多租户隔离 / 平台守卫 ===');
  // 租户 token 访问平台路由 → 403
  const tenantHitsPlatform = await req('GET', '/platform/topup-requests', {
    token: ownerToken,
    slug: demoSlug,
  });
  check('租户 token 查平台申请 → 403', tenantHitsPlatform.status === 403, tenantHitsPlatform.status);
  // 无 token → 401
  const noAuth = await req('GET', '/platform/topup-requests');
  check('平台申请无 token → 401', noAuth.status === 401, noAuth.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
