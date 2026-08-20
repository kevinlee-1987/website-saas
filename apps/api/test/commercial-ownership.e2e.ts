// Commercialization node 3: Account / Workspace / Reseller ownership boundary.
// All setup, assertions, and cleanup use public HTTP APIs.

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
  options: {
    token?: string;
    resellerSlug?: string;
    body?: unknown;
  } = {},
) {
  const headers: Record<string, string> = {};
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.resellerSlug) headers['x-reseller-slug'] = options.resellerSlug;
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
    // Some DELETE responses may be empty.
  }
  return { status: response.status, json };
}

async function login(email: string, password: string) {
  return request('POST', '/auth/login', { body: { email, password } });
}

async function main(): Promise<void> {
  console.log('=== 节点 3：Account / Workspace / Reseller 归属边界 ===');
  const platformLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台管理员登录', platformLogin.status === 200, platformLogin.status);
  const platformToken: string | undefined = platformLogin.json?.token;
  if (!platformToken) throw new Error('缺少平台管理员 token');

  const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const resellerASlug = `agency-a-${nonce}`;
  const resellerBSlug = `agency-b-${nonce}`;
  const resellerAEmail = `owner-${resellerASlug}@example.test`;
  const resellerBEmail = `owner-${resellerBSlug}@example.test`;
  const workspaceASlug = `workspace-a-${nonce}`;
  const workspaceBSlug = `workspace-b-${nonce}`;
  let resellerAId: string | undefined;
  let resellerBId: string | undefined;
  let workspaceAId: string | undefined;
  let workspaceBId: string | undefined;

  try {
    const resellerA = await request('POST', '/platform/resellers', {
      token: platformToken,
      body: {
        slug: resellerASlug,
        name: 'Agency A',
        ownerEmail: resellerAEmail,
        ownerPassword: 'agency-owner-password-a',
      },
    });
    check('平台创建 Reseller A', resellerA.status === 201, resellerA.status);
    resellerAId = resellerA.json?.id;

    const resellerB = await request('POST', '/platform/resellers', {
      token: platformToken,
      body: {
        slug: resellerBSlug,
        name: 'Agency B',
        ownerEmail: resellerBEmail,
        ownerPassword: 'agency-owner-password-b',
      },
    });
    check('平台创建 Reseller B', resellerB.status === 201, resellerB.status);
    resellerBId = resellerB.json?.id;
    if (!resellerAId || !resellerBId) throw new Error('缺少 reseller id');

    const ownerALogin = await login(resellerAEmail, 'agency-owner-password-a');
    const ownerBLogin = await login(resellerBEmail, 'agency-owner-password-b');
    check('两个 Reseller OWNER 账号可登录', ownerALogin.status === 200 && ownerBLogin.status === 200);
    const ownerAToken: string | undefined = ownerALogin.json?.token;
    const ownerBToken: string | undefined = ownerBLogin.json?.token;
    if (!ownerAToken || !ownerBToken) throw new Error('缺少 reseller owner token');

    check(
      '登录响应声明 Reseller Membership',
      ownerALogin.json?.resellerMemberships?.some(
        (membership: any) =>
          membership.slug === resellerASlug && membership.role === 'OWNER',
      ),
      ownerALogin.json,
    );

    const createWorkspaceA = await request('POST', '/reseller/workspaces', {
      token: ownerAToken,
      resellerSlug: resellerASlug,
      body: {
        slug: workspaceASlug,
        name: 'Workspace A',
        ownerEmail: `owner-${workspaceASlug}@example.test`,
        ownerPassword: 'workspace-owner-password-a',
        plan: 'pro',
      },
    });
    check('Reseller A 创建自己的 Workspace', createWorkspaceA.status === 201, createWorkspaceA.status);
    workspaceAId = createWorkspaceA.json?.id;

    const createWorkspaceB = await request('POST', '/reseller/workspaces', {
      token: ownerBToken,
      resellerSlug: resellerBSlug,
      body: {
        slug: workspaceBSlug,
        name: 'Workspace B',
        ownerEmail: `owner-${workspaceBSlug}@example.test`,
        ownerPassword: 'workspace-owner-password-b',
      },
    });
    check('Reseller B 创建自己的 Workspace', createWorkspaceB.status === 201, createWorkspaceB.status);
    workspaceBId = createWorkspaceB.json?.id;
    if (!workspaceAId || !workspaceBId) throw new Error('缺少 workspace id');

    const listA = await request('GET', '/reseller/workspaces', {
      token: ownerAToken,
      resellerSlug: resellerASlug,
    });
    check('Reseller A 列 Workspace 成功', listA.status === 200, listA.status);
    check('Reseller A 只能看到自己的 Workspace',
      Array.isArray(listA.json) &&
        listA.json.some((item: any) => item.id === workspaceAId) &&
        !listA.json.some((item: any) => item.id === workspaceBId),
      listA.json,
    );

    const foreignDetail = await request('GET', `/reseller/workspaces/${workspaceBId}`, {
      token: ownerAToken,
      resellerSlug: resellerASlug,
    });
    check('Reseller A 按 ID 读取 B 的 Workspace 返回 404', foreignDetail.status === 404, foreignDetail.status);

    const forgedScope = await request('GET', '/reseller/workspaces', {
      token: ownerAToken,
      resellerSlug: resellerBSlug,
    });
    check('A 的 token 伪造 B scope 被拒绝', forgedScope.status === 403, forgedScope.status);

    const platformDetail = await request('GET', `/platform/tenants/${workspaceAId}`, {
      token: platformToken,
    });
    check('平台仍可读取 Workspace', platformDetail.status === 200, platformDetail.status);
    check('平台详情包含 Reseller 商业归属',
      platformDetail.json?.reseller?.id === resellerAId &&
        platformDetail.json?.reseller?.slug === resellerASlug,
      platformDetail.json?.reseller,
    );

    const deleteWithWorkspace = await request('DELETE', `/platform/resellers/${resellerAId}`, {
      token: platformToken,
    });
    check('仍有 Workspace 的 Reseller 不可删除', deleteWithWorkspace.status === 409, deleteWithWorkspace.status);

    const suspendA = await request('PATCH', `/platform/resellers/${resellerAId}/status`, {
      token: platformToken,
      body: { status: 'SUSPENDED' },
    });
    check('平台停用 Reseller A', suspendA.status === 200, suspendA.status);

    const afterSuspend = await request('GET', '/reseller/workspaces', {
      token: ownerAToken,
      resellerSlug: resellerASlug,
    });
    check('Reseller 停用后旧 token 立即失去渠道权限', afterSuspend.status === 403, afterSuspend.status);
  } finally {
    if (workspaceAId) await request('DELETE', `/platform/tenants/${workspaceAId}`, { token: platformToken });
    if (workspaceBId) await request('DELETE', `/platform/tenants/${workspaceBId}`, { token: platformToken });
    if (resellerAId) await request('DELETE', `/platform/resellers/${resellerAId}`, { token: platformToken });
    if (resellerBId) await request('DELETE', `/platform/resellers/${resellerBId}`, { token: platformToken });
  }

  console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
