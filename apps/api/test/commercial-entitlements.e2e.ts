// Commercialization node 4: Subscription / Entitlement state machine.
// Assertions use public HTTP APIs only; the real PostgreSQL database backs state.

const BASE = process.env.API_BASE ?? 'http://localhost:3001';
let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, extra?: unknown): void {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}`, extra ?? '');
  }
}

async function request(
  method: string,
  path: string,
  options: { token?: string; tenantSlug?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.tenantSlug) headers['x-tenant-slug'] = options.tenantSlug;
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  let json: any = null;
  try {
    json = await response.json();
  } catch {
    // DELETE may return an empty response.
  }
  return { status: response.status, json };
}

async function login(email: string, password: string) {
  return request('POST', '/auth/login', { body: { email, password } });
}

async function main() {
  console.log('=== 节点 4：Subscription / Entitlement 订阅与权益 ===');
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const slug = `billing-${suffix}`;
  const ownerEmail = `billing-owner-${suffix}@example.com`;
  const password = 'Commercial123!';
  let tenantId = '';

  const platformLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@example.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'Admin123456!',
  );
  const platformToken = platformLogin.json?.token as string;
  check('平台管理员登录', [200, 201].includes(platformLogin.status) && !!platformToken, platformLogin.json);

  try {
    const created = await request('POST', '/platform/tenants', {
      token: platformToken,
      body: { slug, name: 'Billing Acceptance', ownerEmail, ownerPassword: password, plan: 'free' },
    });
    tenantId = created.json?.id ?? '';
    check('创建 free Workspace', created.status === 201 && !!tenantId, created.json);

    const ownerLogin = await login(ownerEmail, password);
    const ownerToken = ownerLogin.json?.token as string;
    check('Workspace OWNER 登录', [200, 201].includes(ownerLogin.status) && !!ownerToken, ownerLogin.json);

    const initial = await request('GET', '/admin/billing/subscription', {
      token: ownerToken,
      tenantSlug: slug,
    });
    check('新 Workspace 自动拥有持久化订阅', initial.status === 200, initial.json);
    check('free 试用订阅返回权益快照',
      initial.json?.planKey === 'free' &&
      initial.json?.status === 'TRIALING' &&
      initial.json?.entitlements?.members === 1 &&
      initial.json?.entitlements?.customDomains === 0,
      initial.json,
    );
    check('订阅响应包含实时用量',
      initial.json?.usage?.members === 1 && initial.json?.usage?.customDomains === 0,
      initial.json,
    );
    const platformList = await request('GET', '/platform/subscriptions', {
      token: platformToken,
    });
    check('平台订阅列表包含 Workspace 与归属信息',
      platformList.status === 200 &&
      platformList.json?.some((item: any) => item.tenantId === tenantId && item.tenant?.slug === slug),
      platformList.json,
    );

    const blockedPublicAi = await request('PATCH', '/admin/site', {
      token: ownerToken,
      tenantSlug: slug,
      body: { publicAiEnabled: true },
    });
    check('free 不可启用匿名 AI 能力',
      blockedPublicAi.status === 402 && blockedPublicAi.json?.code === 'ENTITLEMENT_DISABLED',
      blockedPublicAi.json,
    );

    const firstForm = await request('POST', '/admin/forms', {
      token: ownerToken,
      tenantSlug: slug,
      body: { name: 'Lead form', slug: `lead-${suffix}`, fields: [] },
    });
    check('free 可创建套餐内第一个表单', firstForm.status === 201, firstForm.json);
    const blockedSecondForm = await request('POST', '/admin/forms', {
      token: ownerToken,
      tenantSlug: slug,
      body: { name: 'Second form', slug: `second-${suffix}`, fields: [] },
    });
    check('free 表单上限也由统一权益引擎门控',
      blockedSecondForm.status === 402 && blockedSecondForm.json?.code === 'ENTITLEMENT_LIMIT',
      blockedSecondForm.json,
    );

    const blockedInvite = await request('POST', '/admin/members/invite', {
      token: ownerToken,
      tenantSlug: slug,
      body: { email: `blocked-${suffix}@example.com`, role: 'EDITOR', initialPassword: password },
    });
    check('free 席位达到上限时阻止新增且返回 402',
      blockedInvite.status === 402 && blockedInvite.json?.code === 'ENTITLEMENT_LIMIT',
      blockedInvite.json,
    );

    const blockedDomain = await request('POST', '/admin/domains', {
      token: ownerToken,
      tenantSlug: slug,
      body: { hostname: `free-${suffix}.example.net` },
    });
    check('free 无自定义域名权益时在供应商调用前阻止',
      blockedDomain.status === 402 && blockedDomain.json?.code === 'ENTITLEMENT_LIMIT',
      blockedDomain.json,
    );

    const idempotencyKey = `acceptance-upgrade-${suffix}`;
    const upgraded = await request('PATCH', `/platform/subscriptions/${tenantId}`, {
      token: platformToken,
      body: { planKey: 'pro', status: 'ACTIVE', idempotencyKey },
    });
    check('平台可把订阅升级为 pro/ACTIVE',
      upgraded.status === 200 && upgraded.json?.planKey === 'pro' && upgraded.json?.status === 'ACTIVE',
      upgraded.json,
    );
    const upgradedVersion = upgraded.json?.version;

    const replay = await request('PATCH', `/platform/subscriptions/${tenantId}`, {
      token: platformToken,
      body: { planKey: 'pro', status: 'ACTIVE', idempotencyKey },
    });
    check('相同幂等键重复交付不会再次修改订阅',
      replay.status === 200 && replay.json?.version === upgradedVersion,
      replay.json,
    );
    const conflictingReplay = await request('PATCH', `/platform/subscriptions/${tenantId}`, {
      token: platformToken,
      body: { planKey: 'free', idempotencyKey },
    });
    check('同一幂等键不能承载不同变更', conflictingReplay.status === 409, conflictingReplay.json);

    const invited = await request('POST', '/admin/members/invite', {
      token: ownerToken,
      tenantSlug: slug,
      body: { email: `member-${suffix}@example.com`, role: 'EDITOR', initialPassword: password },
    });
    check('升级后旧登录会话立即获得 pro 席位权益', invited.status === 201, invited.json);

    const enabledPublicAi = await request('PATCH', '/admin/site', {
      token: ownerToken,
      tenantSlug: slug,
      body: { publicAiEnabled: true },
    });
    check('升级后可启用匿名 AI', enabledPublicAi.status === 200 && enabledPublicAi.json?.publicAiEnabled === true, enabledPublicAi.json);

    const domain = await request('POST', '/admin/domains', {
      token: ownerToken,
      tenantSlug: slug,
      body: { hostname: `pro-${suffix}.example.net` },
    });
    check('升级后可创建自定义域名', domain.status === 201, domain.json);

    const invalidTransition = await request('PATCH', `/platform/subscriptions/${tenantId}`, {
      token: platformToken,
      body: {
        status: 'TRIALING',
        idempotencyKey: `acceptance-invalid-transition-${suffix}`,
      },
    });
    check('ACTIVE 不能倒退为 TRIALING', invalidTransition.status === 409, invalidTransition.json);

    const pastDue = await request('PATCH', `/platform/subscriptions/${tenantId}`, {
      token: platformToken,
      body: {
        status: 'PAST_DUE',
        idempotencyKey: `acceptance-past-due-${suffix}`,
      },
    });
    check('PAST_DUE 自动获得 7 天宽限期',
      pastDue.status === 200 &&
      pastDue.json?.status === 'PAST_DUE' &&
      new Date(pastDue.json?.graceEndsAt).getTime() > Date.now(),
      pastDue.json,
    );
    const graceInvite = await request('POST', '/admin/members/invite', {
      token: ownerToken,
      tenantSlug: slug,
      body: { email: `grace-${suffix}@example.com`, role: 'VIEWER', initialPassword: password },
    });
    check('宽限期内付费写能力继续可用', graceInvite.status === 201, graceInvite.json);

    const suspended = await request('PATCH', `/platform/subscriptions/${tenantId}`, {
      token: platformToken,
      body: {
        status: 'SUSPENDED',
        idempotencyKey: `acceptance-suspend-${suffix}`,
      },
    });
    check('平台可停用订阅', suspended.status === 200 && suspended.json?.status === 'SUSPENDED', suspended.json);

    const blockedWhileSuspended = await request('POST', '/admin/members/invite', {
      token: ownerToken,
      tenantSlug: slug,
      body: { email: `suspended-${suffix}@example.com`, role: 'VIEWER', initialPassword: password },
    });
    check('订阅停用后旧 token 立即失去付费写能力',
      blockedWhileSuspended.status === 402 && blockedWhileSuspended.json?.code === 'SUBSCRIPTION_INACTIVE',
      blockedWhileSuspended.json,
    );

    const downgraded = await request('PATCH', `/platform/subscriptions/${tenantId}`, {
      token: platformToken,
      body: {
        planKey: 'free',
        status: 'ACTIVE',
        idempotencyKey: `acceptance-downgrade-${suffix}`,
      },
    });
    check('可降级回 free 且不破坏已有数据',
      downgraded.status === 200 && downgraded.json?.planKey === 'free',
      downgraded.json,
    );

    const members = await request('GET', '/admin/members', {
      token: ownerToken,
      tenantSlug: slug,
    });
    check('降级后已有超额成员仍保留', members.status === 200 && members.json?.length === 3, members.json);

    const postDowngradeInvite = await request('POST', '/admin/members/invite', {
      token: ownerToken,
      tenantSlug: slug,
      body: { email: `overage-${suffix}@example.com`, role: 'VIEWER', initialPassword: password },
    });
    check('降级超额后阻止继续新增',
      postDowngradeInvite.status === 402 && postDowngradeInvite.json?.code === 'ENTITLEMENT_LIMIT',
      postDowngradeInvite.json,
    );

    const blockedAiAfterDowngrade = await request('POST', '/site/ai-chat', {
      tenantSlug: slug,
      body: { message: 'hello', history: [] },
    });
    check('降级后即使旧配置仍开启，公开 AI 也会实时拒绝',
      blockedAiAfterDowngrade.status === 402 && blockedAiAfterDowngrade.json?.code === 'ENTITLEMENT_DISABLED',
      blockedAiAfterDowngrade.json,
    );

    const finalSubscription = await request('GET', '/admin/billing/subscription', {
      token: ownerToken,
      tenantSlug: slug,
    });
    check('权益页明确报告 over-limit 用量',
      finalSubscription.status === 200 &&
      finalSubscription.json?.usage?.members === 3 &&
      finalSubscription.json?.overLimit?.includes('members'),
      finalSubscription.json,
    );
  } finally {
    if (tenantId && platformToken) {
      await request('DELETE', `/platform/tenants/${tenantId}`, { token: platformToken });
    }
  }

  console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
