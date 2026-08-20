// 权限矩阵一致性 e2e(节点 7 全量验收)。
//
// 思路:矩阵不是手写文档,而是从装饰器元数据导出的机器清单(scripts/authz-matrix.ts)。
// 本用例把**每一条 GET 路由**拿去用四种租户角色 + 平台身份 + 匿名各打一次,断言真实响应
// 与矩阵声明一致。写路由不在这里全量打(会造数据/有副作用),另由各模块专属 e2e 覆盖,
// 这里只补一组代表性的写越权断言。
//
// 判定口径:401/403 = 被拒;其他任何码(200/400/404/409…)= 守卫放行。
// 因此可以用假 id 填 :param —— 404 说明"过了守卫但没这条数据",正是我们要的"允许"。
//
// 前提:API 已起在 http://localhost:3001,DB 已 seed。
// 运行: tsx test/authz-matrix.e2e.ts
import { buildMatrix, type RouteRow } from '../scripts/authz-matrix';

const BASE = process.env.API_BASE ?? 'http://localhost:3001';

let pass = 0;
let fail = 0;
const failures: string[] = [];

function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    pass++;
  } else {
    fail++;
    failures.push(`${name} ${extra !== undefined ? JSON.stringify(extra) : ''}`);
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
  // 只关心状态码;正文可能是流(SSE),不读避免挂住。
  try {
    await res.arrayBuffer();
  } catch {
    /* ignore */
  }
  return res.status;
}

const DENIED = (status: number) => status === 401 || status === 403;

// 用假 id 填占位;GET + 假 id 最坏是 404,不会造数据。
function fillParams(path: string): string {
  return path.replace(/:([A-Za-z0-9_]+)/g, (_m, name: string) => {
    if (/slug/i.test(name)) return 'zz-nonexistent-slug';
    if (/type/i.test(name)) return 'page';
    return 'zzzzzzzzzzzzzzzzzzzzzzzz';
  });
}

// 这些 GET 路由要么是流式/长连接,要么会真的花钱/发外部请求,不进批量扫描。
const SKIP_PATHS = new Set<string>([
  '/site/ai-chat/stream',
  '/metrics', // 由 METRICS_TOKEN 在 handler 内部门控,元数据看不见(见矩阵脚注)
]);

async function login(email: string, password: string) {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return (await res.json()) as any;
}

async function main() {
  const uniq = Math.random().toString(36).slice(2, 7);

  console.log('=== 准备四种角色的租户 token ===');
  const ownerLogin = await login('owner@demo.com', 'demo1234');
  const ownerToken: string = ownerLogin?.token;
  check('demo owner 登录', !!ownerToken, ownerLogin);

  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  const platformToken: string = adminLogin?.token;
  check('平台超管登录', !!platformToken, adminLogin);

  // 邀请 ADMIN / EDITOR / VIEWER 三个成员(OWNER 权限)
  const roleTokens: Record<string, string> = { OWNER: ownerToken };
  for (const role of ['ADMIN', 'EDITOR', 'VIEWER']) {
    const email = `authz-${role.toLowerCase()}-${uniq}@demo.com`;
    const password = 'authzpass12345';
    const res = await fetch(`${BASE}/admin/members/invite`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${ownerToken}`,
        'x-tenant-slug': 'demo',
      },
      body: JSON.stringify({ email, role, initialPassword: password }),
    });
    check(`邀请 ${role} 成员`, res.status === 201, res.status);
    const login2 = await login(email, password);
    roleTokens[role] = login2?.token;
    check(`${role} 登录`, !!login2?.token, login2);
  }

  // demo 站点实际启用的模块:模块门控的路由只有在"该模块确实没开"时才允许被拒,
  // 否则「模块未启用」会变成掩盖真实越权漏洞的万能借口。
  const runtimeRes = await fetch(`${BASE}/site/runtime-config`, {
    headers: { 'x-tenant-slug': 'demo' },
  });
  const runtime = (await runtimeRes.json()) as any;
  const enabledModules: string[] = runtime?.site?.modules ?? [];
  check('取到 demo 已启用模块', enabledModules.length > 0, runtime?.site?.modules);
  console.log(`  demo 已启用模块: ${enabledModules.join(', ')}`);

  console.log('=== 导出矩阵 ===');
  const matrix: RouteRow[] = buildMatrix();
  const gets = matrix.filter(
    (r) => r.method === 'GET' && !SKIP_PATHS.has(r.path),
  );
  console.log(`  路由总数 ${matrix.length},本轮扫描 GET ${gets.length} 条`);

  // ---------------------------------------------------------------
  console.log('=== 租户后台 GET:四种角色逐条比对矩阵 ===');
  let tenantChecked = 0;
  for (const row of gets.filter((r) => r.audience === 'tenant')) {
    const path = fillParams(row.path);
    for (const role of ['OWNER', 'ADMIN', 'EDITOR', 'VIEWER']) {
      const allowed = row.tenantRoles.includes(role);
      const status = await req('GET', path, { token: roleTokens[role], slug: 'demo' });
      // 模块门控:站点没开该模块 → 403(后台)。只有当本站**确实没开**所需模块时,
      // 被拒才算预期;模块开着还被拒 = 真实越权缺陷,必须判失败。
      const missingModule = row.modules.filter((m) => !enabledModules.includes(m));
      if (allowed) {
        check(
          `${role} 应可访问 GET ${row.path}`,
          !DENIED(status) || missingModule.length > 0,
          { status, missingModule },
        );
      } else {
        check(`${role} 应被拒 GET ${row.path}`, DENIED(status), { status });
      }
      tenantChecked++;
    }
  }
  console.log(`  ✔ 租户后台断言 ${tenantChecked} 次`);

  console.log('=== 平台后台 GET:租户身份与匿名一律拒 ===');
  let platformChecked = 0;
  for (const row of gets.filter((r) => r.audience === 'platform')) {
    const path = fillParams(row.path);
    const asTenant = await req('GET', path, { token: ownerToken, slug: 'demo' });
    check(`租户 token 访问平台 GET ${row.path} 应被拒`, DENIED(asTenant), asTenant);
    const anon = await req('GET', path);
    check(`匿名访问平台 GET ${row.path} 应被拒`, DENIED(anon), anon);
    // 平台超管应放行(SUPER_ADMIN 之外的平台角色由各自 e2e 覆盖)
    const asPlatform = await req('GET', path, { token: platformToken });
    const superOnly =
      row.platformRoles.length === 0 || row.platformRoles.includes('SUPER_ADMIN');
    if (superOnly) {
      check(`平台超管应可访问 GET ${row.path}`, !DENIED(asPlatform), asPlatform);
    }
    platformChecked += 3;
  }
  console.log(`  ✔ 平台后台断言 ${platformChecked} 次`);

  console.log('=== 渠道后台 GET:租户身份拒 ===');
  for (const row of gets.filter((r) => r.audience === 'reseller')) {
    const path = fillParams(row.path);
    const asTenant = await req('GET', path, { token: ownerToken, slug: 'demo' });
    check(`租户 token 访问渠道 GET ${row.path} 应被拒`, DENIED(asTenant), asTenant);
    const anon = await req('GET', path);
    check(`匿名访问渠道 GET ${row.path} 应被拒`, DENIED(anon), anon);
  }

  console.log('=== 买家门户 GET:租户后台 token 不通用 ===');
  for (const row of gets.filter((r) => r.audience === 'customer')) {
    const path = fillParams(row.path);
    const anon = await req('GET', path, { slug: 'demo' });
    check(`匿名访问买家门户 GET ${row.path} 应被拒`, DENIED(anon), anon);
    const asTenantUser = await req('GET', path, { token: ownerToken, slug: 'demo' });
    check(
      `租户后台 token 访问买家门户 GET ${row.path} 应被拒(身份不通用)`,
      DENIED(asTenantUser),
      asTenantUser,
    );
  }

  console.log('=== 公开 GET:匿名可达(不得 401/403) ===');
  for (const row of gets.filter((r) => r.audience === 'public')) {
    const path = fillParams(row.path);
    const status = await req('GET', path, { slug: 'demo' });
    // 模块未启用 → 404,属预期;这里只断言不是认证/授权拒绝。
    check(`匿名应可达公开 GET ${row.path}`, !DENIED(status), status);
  }

  console.log('=== 仅登录类 GET:匿名拒、任意登录身份可 ===');
  for (const row of gets.filter((r) => r.audience === 'authed')) {
    const path = fillParams(row.path);
    check(`匿名访问 GET ${row.path} 应被拒`, DENIED(await req('GET', path)), row.path);
    check(
      `已登录访问 GET ${row.path} 应放行`,
      !DENIED(await req('GET', path, { token: ownerToken, slug: 'demo' })),
      row.path,
    );
  }

  // ---------------------------------------------------------------
  console.log('=== 代表性写路由越权(不做全量写扫描) ===');
  const writeProbes: Array<{
    name: string;
    method: string;
    path: string;
    role: string;
    body?: any;
  }> = [
    { name: 'VIEWER 不能建产品', method: 'POST', path: '/admin/products', role: 'VIEWER', body: { title: 'x', slug: `p-${uniq}`, type: 'IN_STOCK', variants: [] } },
    { name: 'EDITOR 不能改成员角色', method: 'PATCH', path: '/admin/members/role', role: 'EDITOR', body: { membershipId: 'x', role: 'ADMIN' } },
    { name: 'ADMIN 不能邀请成员(OWNER 专属)', method: 'POST', path: '/admin/members/invite', role: 'ADMIN', body: { email: `x-${uniq}@demo.com`, role: 'VIEWER', initialPassword: 'pass12345678' } },
    { name: 'EDITOR 不能看线索(买家 PII)', method: 'GET', path: '/admin/leads', role: 'EDITOR' },
    { name: 'VIEWER 不能发布页面', method: 'PATCH', path: '/admin/pages/zzzz/status', role: 'VIEWER', body: { status: 'PUBLISHED' } },
  ];
  for (const probe of writeProbes) {
    const status = await req(probe.method, probe.path, {
      token: roleTokens[probe.role],
      slug: 'demo',
      body: probe.body,
    });
    check(probe.name, DENIED(status), status);
  }

  console.log('=== 跨租户:demo token 换个 slug 一律拒 ===');
  const otherSlug = `qa-${uniq}`;
  await fetch(`${BASE}/platform/tenants`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${platformToken}` },
    body: JSON.stringify({
      slug: otherSlug,
      name: 'AuthZ QA',
      ownerEmail: `authz-${uniq}@demo.com`,
      ownerPassword: 'qapass12345',
    }),
  });
  const crossProbes = ['/admin/products', '/admin/pages', '/admin/leads', '/admin/media'];
  for (const p of crossProbes) {
    const status = await req('GET', p, { token: ownerToken, slug: otherSlug });
    check(`demo token 带他站 slug 访问 ${p} 应被拒`, DENIED(status), status);
  }

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) {
    console.log('失败明细:');
    for (const f of failures) console.log('  -', f);
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
