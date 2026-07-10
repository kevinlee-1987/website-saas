// 自测脚本:合规 —— 数据导出(OWNER)+ 买家抹除(删除权)。
// 前提:API 已起在 :3001,DB 已 seed(slug=demo, owner@demo.com/demo1234)。
// 运行:tsx test/compliance.e2e.ts(或经 run-all)。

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
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* 非 JSON */
  }
  return { status: res.status, json, text };
}

async function main() {
  console.log('=== 合规:数据导出 + 买家抹除 ===');
  const slug = 'demo';
  const ownerLogin = await req('POST', '/auth/login', {
    body: { email: 'owner@demo.com', password: 'demo1234' },
  });
  const ownerToken: string = ownerLogin.json?.token;
  check('owner 登录', !!ownerToken, ownerLogin.status);

  // 无 token 导出 → 401
  const noAuth = await req('GET', '/admin/compliance/export', { slug });
  check('无 token 导出 → 401', noAuth.status === 401, noAuth.status);

  // 建一次性买家(带唯一邮箱)
  const email = `dsr-${Date.now()}@example.com`;
  const created = await req('POST', '/admin/customers', {
    token: ownerToken,
    slug,
    body: { email, name: 'DSR 测试买家', password: 'dsr12345' },
  });
  const cid: string = created.json?.id;
  check('建买家', created.status === 201 && !!cid, created.status);

  // 导出:200 + 含该买家 + 不含 password 字段
  const exp = await req('GET', '/admin/compliance/export', { token: ownerToken, slug });
  check('导出 200', exp.status === 200, exp.status);
  check('导出含刚建买家', (exp.json?.customers ?? []).some((c: any) => c.email === email), exp.json?.counts);
  check('导出不含 password 字段', !exp.text.toLowerCase().includes('password'));
  check('导出含顶层 tenant/counts/quotes', !!exp.json?.tenant && !!exp.json?.counts && Array.isArray(exp.json?.quotes));

  // 抹除该买家 → 删除权
  const erase = await req('DELETE', `/admin/customers/${cid}`, { token: ownerToken, slug });
  check('抹除 200 + erased:true', erase.status === 200 && erase.json?.erased === true, erase.status);

  // 抹除后再导出:不含该买家
  const exp2 = await req('GET', '/admin/compliance/export', { token: ownerToken, slug });
  check('抹除后导出不含该买家', !(exp2.json?.customers ?? []).some((c: any) => c.email === email));

  // 抹除不存在的 id → 404
  const eraseGone = await req('DELETE', `/admin/customers/no-such-id`, { token: ownerToken, slug });
  check('抹除不存在买家 → 404', eraseGone.status === 404, eraseGone.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
