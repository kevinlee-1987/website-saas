// 表单模块 e2e:建表单 → 公开 GET 字段定义 → 公开 submit(必填校验、丢多余 key)→ ADMIN 看提交。
// 覆盖:slug 撞车 409、非法字段定义 400、跨租户隔离(看不到他人提交)。
// 前提:API 已起在 http://localhost:3001,FormModule 已接入 app.module,DB 已 seed。
// 注意:Sub-agent B 不自行启动 :3001,整合运行由 Commander 收口时执行。
// 运行: tsx test/form.e2e.ts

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

async function main() {
  console.log('=== 登录 ===');
  const ownerLogin = await req('POST', '/auth/login', {
    body: { email: 'owner@demo.com', password: 'demo1234' },
  });
  check('owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken = ownerLogin.json?.token;

  const adminLogin = await req('POST', '/auth/login', {
    body: { email: (process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com'), password: (process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me') },
  });
  const adminToken = adminLogin.json?.token;

  // 第二租户(跨租户越权测试)
  const slug2 = 'qa-' + Math.random().toString(36).slice(2, 7);
  const createT2 = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: {
      slug: slug2,
      name: 'QA Form Tenant',
      ownerEmail: `o-${slug2}@demo.com`,
      ownerPassword: 'qapass12345',
    },
  });
  check('平台建第二租户 201', createT2.status === 201, createT2.status);
  const t2Login = await req('POST', '/auth/login', {
    body: { email: `o-${slug2}@demo.com`, password: 'qapass12345' },
  });
  const t2Token = t2Login.json?.token;

  const uniq = Math.random().toString(36).slice(2, 7);
  const formSlug = `contact-${uniq}`;

  console.log('=== 建表单 ===');
  const created = await req('POST', '/admin/forms', {
    token: ownerToken,
    slug: 'demo',
    body: {
      name: '联系我们',
      slug: formSlug,
      fields: [
        { key: 'name', label: '姓名', type: 'text', required: true },
        { key: 'email', label: '邮箱', type: 'email', required: true },
        { key: 'phone', label: '电话', type: 'tel' },
        {
          key: 'topic',
          label: '主题',
          type: 'select',
          required: true,
          options: ['售前', '售后', '合作'],
        },
        { key: 'msg', label: '留言', type: 'textarea' },
      ],
    },
  });
  check('建表单 201', created.status === 201, created.status);
  const formId = created.json?.id;
  check('返回字段定义 5 项', Array.isArray(created.json?.fields) && created.json.fields.length === 5, created.json?.fields?.length);

  // slug 撞车 → 409
  const dup = await req('POST', '/admin/forms', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'Dup', slug: formSlug, fields: [] },
  });
  check('表单 slug 撞车 409', dup.status === 409, dup.status);

  console.log('=== 非法字段定义 400 ===');
  // 非法 key
  const badKey = await req('POST', '/admin/forms', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'X', slug: `bad-key-${uniq}`, fields: [{ key: 'bad key!', label: 'L', type: 'text' }] },
  });
  check('非法 key 被拒 400', badKey.status === 400, badKey.status);

  // 非法 type
  const badType = await req('POST', '/admin/forms', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'X', slug: `bad-type-${uniq}`, fields: [{ key: 'k', label: 'L', type: 'date' }] },
  });
  check('非法 type 被拒 400', badType.status === 400, badType.status);

  // select 无 options
  const badSelect = await req('POST', '/admin/forms', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'X', slug: `bad-sel-${uniq}`, fields: [{ key: 'k', label: 'L', type: 'select' }] },
  });
  check('select 无 options 被拒 400', badSelect.status === 400, badSelect.status);

  // 字段超 30
  const tooMany = await req('POST', '/admin/forms', {
    token: ownerToken,
    slug: 'demo',
    body: {
      name: 'X',
      slug: `too-many-${uniq}`,
      fields: Array.from({ length: 31 }, (_, i) => ({ key: `f${i}`, label: 'L', type: 'text' })),
    },
  });
  check('字段超 30 被拒 400', tooMany.status === 400, tooMany.status);

  // 非法 slug
  const badSlug = await req('POST', '/admin/forms', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'X', slug: 'Bad Slug!', fields: [] },
  });
  check('非法 slug 被拒 400', badSlug.status === 400, badSlug.status);

  console.log('=== 公开 GET 字段定义 ===');
  const pub = await req('GET', `/site/forms/${formSlug}`, { slug: 'demo' });
  check('公开 GET 表单 200', pub.status === 200, pub.status);
  check('公开返回字段定义', Array.isArray(pub.json?.fields) && pub.json.fields.length === 5, pub.json?.fields);
  // 公开读不存在 → 404
  const pubMissing = await req('GET', `/site/forms/no-such-${uniq}`, { slug: 'demo' });
  check('公开读不存在 404', pubMissing.status === 404, pubMissing.status);

  console.log('=== 公开 submit ===');
  // 必填缺失 → 400(缺 email)
  const missReq = await req('POST', `/site/forms/${formSlug}/submit`, {
    slug: 'demo',
    body: { data: { name: '张三', topic: '售前' } },
  });
  check('必填缺失 400', missReq.status === 400, missReq.status);

  // email 格式非法 → 400
  const badEmail = await req('POST', `/site/forms/${formSlug}/submit`, {
    slug: 'demo',
    body: { data: { name: '张三', email: 'not-an-email', topic: '售前' } },
  });
  check('email 非法 400', badEmail.status === 400, badEmail.status);

  // select 不在选项内 → 400
  const badOpt = await req('POST', `/site/forms/${formSlug}/submit`, {
    slug: 'demo',
    body: { data: { name: '张三', email: 'a@b.com', topic: '不存在' } },
  });
  check('select 越界 400', badOpt.status === 400, badOpt.status);

  // 正常提交 + 丢弃多余 key(extra 不在定义内)
  const ok = await req('POST', `/site/forms/${formSlug}/submit`, {
    slug: 'demo',
    body: {
      data: {
        name: '张三',
        email: 'zhangsan@example.com',
        topic: '售前',
        extra: '应被丢弃',
        evil: 'x'.repeat(50),
      },
    },
  });
  check('正常提交 201', ok.status === 201, ok.status);
  check('提交丢弃多余 key extra', ok.json?.data && ok.json.data.extra === undefined, ok.json?.data);
  check('提交丢弃多余 key evil', ok.json?.data && ok.json.data.evil === undefined, ok.json?.data);
  check('提交保留定义内 key', ok.json?.data?.name === '张三' && ok.json?.data?.email === 'zhangsan@example.com', ok.json?.data);

  console.log('=== ADMIN 看提交 ===');
  const subs = await req('GET', `/admin/forms/${formId}/submissions`, { token: ownerToken, slug: 'demo' });
  check('看提交 200', subs.status === 200, subs.status);
  check('提交列表含 1 条', Array.isArray(subs.json) && subs.json.length === 1, subs.json?.length);
  check('提交 data 正确', subs.json?.[0]?.data?.name === '张三', subs.json?.[0]?.data);

  console.log('=== 守卫 / 跨租户隔离 ===');
  // 无 token 看提交 → 401
  const noAuth = await req('GET', `/admin/forms/${formId}/submissions`, { slug: 'demo' });
  check('无 token 看提交 401', noAuth.status === 401, noAuth.status);

  // 无 token 列表单 → 401
  const listNoAuth = await req('GET', '/admin/forms', { slug: 'demo' });
  check('无 token 列表单 401', listNoAuth.status === 401, listNoAuth.status);

  // t2 token + demo slug → 403(无 demo membership)
  const crossList = await req('GET', '/admin/forms', { token: t2Token, slug: 'demo' });
  check('t2 token + demo slug 列表单 403', crossList.status === 403, crossList.status);

  // t2 owner 在自己租户看不到 demo 的表单(列表为空 / 不含本 formId)
  const t2List = await req('GET', '/admin/forms', { token: t2Token, slug: slug2 });
  check('t2 列自己表单 200', t2List.status === 200, t2List.status);
  check('t2 看不到 demo 表单', Array.isArray(t2List.json) && !t2List.json.some((f: any) => f.id === formId), t2List.json);

  // t2 owner 用自己 slug 拿 demo 的 formId 看提交 → 404(跨租户隔离,看不到他人提交)
  const crossSub = await req('GET', `/admin/forms/${formId}/submissions`, { token: t2Token, slug: slug2 });
  check('跨租户拿他人 formId 看提交 404', crossSub.status === 404, crossSub.status);

  // 公开读用 slug2 拿 demo 的 form slug → 404(form 属于 demo,不属于 slug2)
  const crossPub = await req('GET', `/site/forms/${formSlug}`, { slug: slug2 });
  check('跨租户公开读他人 form 404', crossPub.status === 404, crossPub.status);

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
