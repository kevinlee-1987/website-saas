// 自定义域名 e2e(stub 模式可跑,无需真 CF):
//   ADMIN+ 加域名 → 列出(status PENDING、cnameTarget 来自 CF_FALLBACK_ORIGIN)→ refresh → 删除;
//   非法 hostname 400;重复 hostname 409;跨租户 refresh/delete 他人域名 404;
//   VIEWER/EDITOR 加域名被拒(需 ADMIN)。
// 前提:API 已起在 http://localhost:3001,DB 已 seed(slug=demo, owner@demo.com/demo1234)。
// stub 模式:.env 未配 CF_API_TOKEN/CF_ZONE_ID 时,CF 调用走 stub(create→pending,
//            get→pending,delete→空操作),应用层全链路可跑。真实模式需 CF 凭据,
//            状态会随 CF 签证推进到 ACTIVE。
// 运行: tsx test/domain.e2e.ts(本任务不自行运行,仅保证 tsc 通过)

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
  console.log('=== 自定义域名(Cloudflare for SaaS / stub)===');

  const adminLogin = await login((process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com'), (process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me'));
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const platformToken = adminLogin.json?.token;

  // 一次性租户 A(本租户)
  const slugA = 'dom-' + Math.random().toString(36).slice(2, 7);
  const ownerA = `owner-${slugA}@demo.com`;
  const createA = await req('POST', '/platform/tenants', {
    token: platformToken,
    body: { slug: slugA, name: 'Domain E2E A', ownerEmail: ownerA, ownerPassword: 'ownerpass1234', plan: 'pro' },
  });
  check('建测试租户 A 201', createA.status === 201, createA.status);

  // 一次性租户 B(他人,用于跨租户越权测试)
  const slugB = 'dom-' + Math.random().toString(36).slice(2, 7);
  const ownerB = `owner-${slugB}@demo.com`;
  const createB = await req('POST', '/platform/tenants', {
    token: platformToken,
    body: { slug: slugB, name: 'Domain E2E B', ownerEmail: ownerB, ownerPassword: 'ownerpass1234', plan: 'pro' },
  });
  check('建测试租户 B 201', createB.status === 201, createB.status);
  const tenantIdA = createA.json?.id;
  const tenantIdB = createB.json?.id;

  // OWNER(>= ADMIN) 登录两租户
  const ownerALogin = await login(ownerA, 'ownerpass1234');
  const ownerAToken = ownerALogin.json?.token;
  const ownerBLogin = await login(ownerB, 'ownerpass1234');
  const ownerBToken = ownerBLogin.json?.token;
  check('OWNER A/B 登录', !!ownerAToken && !!ownerBToken);

  // --- 加域名(OWNER 满足 ADMIN+)---
  const host = `e2e-${slugA}.example.com`;
  const add = await req('POST', '/admin/domains', {
    token: ownerAToken,
    slug: slugA,
    body: { hostname: host },
  });
  check('加域名 201', add.status === 201, add.status);
  check('加域名返回 PENDING(stub)', add.json?.status === 'PENDING', add.json?.status);
  const domainId = add.json?.id;

  // --- 列出 ---
  const listed = await req('GET', '/admin/domains', { token: ownerAToken, slug: slugA });
  check('列域名 200', listed.status === 200, listed.status);
  const found = Array.isArray(listed.json)
    ? listed.json.find((d: any) => d.id === domainId)
    : null;
  check('列表含刚加域名', !!found, listed.json);
  check('cnameTarget 字段存在(来自 CF_FALLBACK_ORIGIN env)', found ? 'cnameTarget' in found : false);

  // --- 非法 hostname → 400 ---
  for (const bad of ['http://acme.com', 'acme.com/path', 'not a host', 'acme', '-bad.com']) {
    const r = await req('POST', '/admin/domains', {
      token: ownerAToken,
      slug: slugA,
      body: { hostname: bad },
    });
    check(`非法 hostname "${bad}" → 400`, r.status === 400, r.status);
  }

  // --- 重复 hostname → 409 ---
  const dup = await req('POST', '/admin/domains', {
    token: ownerAToken,
    slug: slugA,
    body: { hostname: host },
  });
  check('重复 hostname → 409', dup.status === 409, dup.status);

  // --- refresh(本租户)→ 200 ---
  const refresh = await req('POST', `/admin/domains/${domainId}/refresh`, {
    token: ownerAToken,
    slug: slugA,
  });
  check('refresh 本租户域名 200', refresh.status === 200, refresh.status);

  // --- 跨租户 refresh 他人域名 → 404 ---
  const refreshForeign = await req('POST', `/admin/domains/${domainId}/refresh`, {
    token: ownerBToken,
    slug: slugB,
  });
  check('跨租户 refresh 他人域名 → 404', refreshForeign.status === 404, refreshForeign.status);

  // --- 跨租户 delete 他人域名 → 404 ---
  const delForeign = await req('DELETE', `/admin/domains/${domainId}`, {
    token: ownerBToken,
    slug: slugB,
  });
  check('跨租户 delete 他人域名 → 404', delForeign.status === 404, delForeign.status);

  // --- VIEWER/EDITOR 加域名被拒(需 ADMIN)---
  for (const role of ['VIEWER', 'EDITOR'] as const) {
    const memberEmail = `${role.toLowerCase()}-${slugA}@demo.com`;
    const inv = await req('POST', '/admin/members/invite', {
      token: ownerAToken,
      slug: slugA,
      body: { email: memberEmail, role, initialPassword: 'memberpass1234' },
    });
    check(`邀请 ${role} 201`, inv.status === 201, inv.status);
    const mLogin = await login(memberEmail, 'memberpass1234');
    const mAdd = await req('POST', '/admin/domains', {
      token: mLogin.json?.token,
      slug: slugA,
      body: { hostname: `${role.toLowerCase()}-${slugA}.example.com` },
    });
    check(`${role} 加域名被拒 → 403`, mAdd.status === 403, mAdd.status);
  }

  // --- delete(本租户)→ 200,删后列表不再含 ---
  const del = await req('DELETE', `/admin/domains/${domainId}`, {
    token: ownerAToken,
    slug: slugA,
  });
  check('删本租户域名 200', del.status === 200, del.status);
  const afterDel = await req('GET', '/admin/domains', { token: ownerAToken, slug: slugA });
  const stillThere = Array.isArray(afterDel.json)
    ? afterDel.json.some((d: any) => d.id === domainId)
    : true;
  check('删后列表不含该域名', !stillThere);

  // --- 防抢占:ROOT_DOMAIN 本身不可绑(默认 localhost)→ 400 ---
  const rootBind = await req('POST', '/admin/domains', {
    token: ownerAToken,
    slug: slugA,
    body: { hostname: (process.env.ROOT_DOMAIN ?? 'localhost') + '' === 'localhost' ? 'sub.localhost' : `sub.${process.env.ROOT_DOMAIN}` },
  });
  // localhost 不是合法 FQDN(无 TLD),sub.localhost 同理 → 400(FQDN 或防抢占其一兜住)。
  check('绑定平台域子域被拒(400)', rootBind.status === 400, rootBind.status);

  // 清理:硬删两租户(级联删 Domain/成员)
  await req('DELETE', `/platform/tenants/${tenantIdA}`, { token: platformToken });
  await req('DELETE', `/platform/tenants/${tenantIdB}`, { token: platformToken });

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
