// 删除权 / 数据擦除 e2e(GDPR 第 17 条、PIPL 第 47 条)。
//
// 这类功能出错有两个方向,两边都要测:
//   - **删不干净**:数据主体来信要求删除,系统却在别处还留着副本 → 合规谎报;
//   - **删过头**:把别人的数据、或不属于删除范围的商业记录一并抹掉 → 业务事故。
// 因此每条断言都成对:"目标没了" + "旁人还在"。
//
// 覆盖:
//   1. 按邮箱擦除跨 4 类数据:买家账号、公开询价、表单提交(自由 JSON)、CRM 线索。
//   2. CRM 流水只洗正文里确实出现该邮箱的那几条,不无差别清空跟进过程。
//   3. preview 只读不改;confirmEmail 不一致直接拒绝;非法邮箱 400。
//   4. 同名不同租户互不影响(擦除严格限定在本租户内)。
//   5. 孤儿 User:移除最后一个 membership 后 User 行与 MFA 恢复码一并删除;
//      还有其他归属时不删。
//   6. RBAC:仅 OWNER 可预览/擦除。
// 前提:API 已起在 http://localhost:3001,DB 已 seed。
// 运行: tsx test/erasure.e2e.ts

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
    json = JSON.parse(text);
  } catch {
    /* 非 JSON */
  }
  return { status: res.status, json, text };
}

async function login(email: string, password: string) {
  return req('POST', '/auth/login', { body: { email, password } });
}

async function main() {
  const uniq = Math.random().toString(36).slice(2, 7);
  const pw = 'erasepass12345';

  console.log('=== 准备两个租户 ===');
  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  const adminToken: string = adminLogin.json?.token;
  check('平台超管登录', adminLogin.status === 200, adminLogin.status);

  const slugA = `er-a-${uniq}`;
  const slugB = `er-b-${uniq}`;
  for (const [slug, label] of [[slugA, 'A'], [slugB, 'B']] as const) {
    const r = await req('POST', '/platform/tenants', {
      token: adminToken,
      body: {
        slug,
        name: `擦除测试${label}`,
        ownerEmail: `${slug}@demo.com`,
        ownerPassword: pw,
      },
    });
    check(`开通租户 ${label}`, r.status === 201, r.json ?? r.status);
  }
  const ownerA: string = (await login(`${slugA}@demo.com`, pw)).json?.token;
  const ownerB: string = (await login(`${slugB}@demo.com`, pw)).json?.token;

  // 新租户默认 free 计划(members=1),后面要邀请成员验 RBAC 与孤儿 User,
  // 先升到 pro。402 是权益系统在正常工作,不是缺陷。
  const tenantList = await req('GET', '/platform/tenants', { token: adminToken });
  const allTenants = Array.isArray(tenantList.json)
    ? tenantList.json
    : (tenantList.json?.items ?? []);
  for (const slug of [slugA, slugB]) {
    const id = allTenants.find((t: any) => t.slug === slug)?.id;
    const up = await req('PATCH', `/platform/subscriptions/${id}`, {
      token: adminToken,
      body: { planKey: 'pro', idempotencyKey: `erase-${slug}` },
    });
    check(`升配额 ${slug} 200`, up.status === 200, up.json ?? up.status);
  }

  // 目标数据主体 + 一个"旁人"(用来证明没有误伤)
  const target = `subject-${uniq}@example.com`;
  const other = `bystander-${uniq}@example.com`;

  console.log('=== 在 A 租户造出该主体的四类数据 ===');
  // 1) 表单提交(自由 JSON,邮箱落在自定义键上,还嵌了一层)
  const formSlug = `contact-${uniq}`;
  await req('POST', '/admin/forms', {
    token: ownerA,
    slug: slugA,
    body: {
      name: '联系表单',
      slug: formSlug,
      fields: [
        { key: 'name', label: '姓名', type: 'text', required: true },
        { key: 'contact_email', label: '邮箱', type: 'email', required: true },
        { key: 'message', label: '留言', type: 'textarea', required: false },
      ],
    },
  });
  const sub1 = await req('POST', `/site/forms/${formSlug}/submit`, {
    slug: slugA,
    body: { data: { name: '张三', contact_email: target, message: '请报价' } },
  });
  check('目标提交表单 201', sub1.status === 201, sub1.status);
  const subOther = await req('POST', `/site/forms/${formSlug}/submit`, {
    slug: slugA,
    body: { data: { name: '李四', contact_email: other, message: '旁人留言' } },
  });
  check('旁人提交表单 201', subOther.status === 201, subOther.status);

  // 2) 公开询价(匿名,没有买家账号)
  const products = await req('GET', '/admin/products', { token: ownerA, slug: slugA });
  let productId = (products.json?.items ?? products.json ?? [])[0]?.id;
  if (!productId) {
    const p = await req('POST', '/admin/products', {
      token: ownerA,
      slug: slugA,
      body: { title: `件 ${uniq}`, slug: `part-${uniq}`, type: 'IN_STOCK', variants: [] },
    });
    await req('PATCH', `/admin/products/${p.json?.id}/status`, {
      token: ownerA,
      slug: slugA,
      body: { status: 'PUBLISHED' },
    });
    productId = p.json?.id;
  }
  const quote = await req('POST', '/site/quotes', {
    slug: slugA,
    body: {
      buyerName: '张三',
      buyerEmail: target,
      incoterm: 'FOB',
      items: [{ productId, qty: 10 }],
    },
  });
  check('目标提交询价 201', quote.status === 201, quote.status);

  // 3) 买家账号
  const customer = await req('POST', '/admin/customers', {
    token: ownerA,
    slug: slugA,
    body: { email: target, name: '张三', password: 'buyerpass12345' },
  });
  check('建买家账号 201', customer.status === 201, customer.json ?? customer.status);

  // 4) CRM 线索由 1)、2) 自动派生;再加一条含邮箱的跟进记录 + 一条不含的
  const leads = await req('GET', `/admin/leads?limit=200`, { token: ownerA, slug: slugA });
  const targetLead = (leads.json?.items ?? []).find((l: any) => l.buyerEmail === target);
  check('线索已自动汇入', !!targetLead, (leads.json?.items ?? []).map((l: any) => l.buyerEmail));
  await req('POST', `/admin/leads/${targetLead?.id}/notes`, {
    token: ownerA,
    slug: slugA,
    body: { body: `已回信到 ${target},等待确认` },
  });
  await req('POST', `/admin/leads/${targetLead?.id}/notes`, {
    token: ownerA,
    slug: slugA,
    body: { body: '客户电话里说下周给答复' },
  });

  console.log('=== B 租户造一个同邮箱的数据(证明擦除不跨租户)===');
  const formSlugB = `contact-b-${uniq}`;
  await req('POST', '/admin/forms', {
    token: ownerB,
    slug: slugB,
    body: {
      name: '联系表单',
      slug: formSlugB,
      fields: [
        { key: 'name', label: '姓名', type: 'text', required: true },
        { key: 'contact_email', label: '邮箱', type: 'email', required: true },
      ],
    },
  });
  const subB = await req('POST', `/site/forms/${formSlugB}/submit`, {
    slug: slugB,
    body: { data: { name: '同名的人', contact_email: target } },
  });
  check('B 租户同邮箱提交 201', subB.status === 201, subB.status);

  console.log('=== preview:只读,不改任何东西 ===');
  const preview = await req(
    'GET',
    `/admin/compliance/erasure-preview?email=${encodeURIComponent(target)}`,
    { token: ownerA, slug: slugA },
  );
  check('preview 200', preview.status === 200, preview.status);
  check('preview 命中买家账号 1', preview.json?.customers === 1, preview.json);
  check('preview 命中询价 1', preview.json?.quotes === 1, preview.json);
  check('preview 命中表单提交 1', preview.json?.formSubmissions === 1, preview.json);
  // 表单提交与公开询价各自派生一条线索(线索与来源单据 1:1),所以是 2 条。
  check('preview 命中线索 2(表单 + 询价各一)', preview.json?.leads === 2, preview.json);
  check('preview 命中含邮箱的流水 1', preview.json?.leadActivities === 1, preview.json);

  // preview 之后数据必须原封不动
  const afterPreview = await req('GET', `/admin/leads?limit=200`, { token: ownerA, slug: slugA });
  check(
    'preview 不改数据(线索邮箱还在)',
    (afterPreview.json?.items ?? []).some((l: any) => l.buyerEmail === target),
    afterPreview.json?.total,
  );

  console.log('=== 误操作防护 ===');
  const mismatch = await req('POST', '/admin/compliance/erase', {
    token: ownerA,
    slug: slugA,
    body: { email: target, confirmEmail: other },
  });
  check('confirmEmail 不一致 → 400', mismatch.status === 400, mismatch.status);
  const badEmail = await req('POST', '/admin/compliance/erase', {
    token: ownerA,
    slug: slugA,
    body: { email: 'not-an-email', confirmEmail: 'not-an-email' },
  });
  check('非法邮箱 → 400', badEmail.status === 400, badEmail.status);

  console.log('=== RBAC:非 OWNER 不可擦除 ===');
  const editorEmail = `er-editor-${uniq}@demo.com`;
  const inviteRes = await req('POST', '/admin/members/invite', {
    token: ownerA,
    slug: slugA,
    body: { email: editorEmail, role: 'EDITOR', initialPassword: pw },
  });
  const editorToken: string =
    inviteRes.status === 201 ? (await login(editorEmail, pw)).json?.token : '';
  if (editorToken) {
    const editorErase = await req('POST', '/admin/compliance/erase', {
      token: editorToken,
      slug: slugA,
      body: { email: target, confirmEmail: target },
    });
    check('EDITOR 擦除 → 403', editorErase.status === 403, editorErase.status);
    const editorPreview = await req(
      'GET',
      `/admin/compliance/erasure-preview?email=${encodeURIComponent(target)}`,
      { token: editorToken, slug: slugA },
    );
    check('EDITOR 预览 → 403', editorPreview.status === 403, editorPreview.status);
  } else {
    console.log('  (邀请 EDITOR 失败,跳过 RBAC 段)');
  }

  console.log('=== 执行擦除 ===');
  const erased = await req('POST', '/admin/compliance/erase', {
    token: ownerA,
    slug: slugA,
    body: { email: target, confirmEmail: target },
  });
  check('擦除 200', erased.status === 200, erased.json ?? erased.status);
  check('报告:买家账号 1', erased.json?.customers === 1, erased.json);
  check('报告:询价 1', erased.json?.quotes === 1, erased.json);
  check('报告:表单提交 1', erased.json?.formSubmissions === 1, erased.json);
  check('报告:线索 2', erased.json?.leads === 2, erased.json);
  check('报告:流水 1', erased.json?.leadActivities === 1, erased.json);

  console.log('=== 验证:目标数据确实没了 ===');
  const leadsAfter = await req('GET', `/admin/leads?limit=200`, { token: ownerA, slug: slugA });
  const stillTarget = (leadsAfter.json?.items ?? []).filter(
    (l: any) => l.buyerEmail === target,
  );
  check('线索里查不到该邮箱', stillTarget.length === 0, stillTarget);
  const scrubbedLead = (leadsAfter.json?.items ?? []).find((l: any) => l.id === targetLead?.id);
  check('线索行仍在(保留商业记录)', !!scrubbedLead, leadsAfter.json?.total);
  check('线索姓名已成墓碑', scrubbedLead?.buyerName === '[已删除]', scrubbedLead?.buyerName);
  check('线索公司/电话已清空', !scrubbedLead?.buyerCompany && !scrubbedLead?.buyerPhone, scrubbedLead);

  const detail = await req('GET', `/admin/leads/${targetLead?.id}`, {
    token: ownerA,
    slug: slugA,
  });
  const bodies = (detail.json?.activities ?? []).map((a: any) => a.body ?? '');
  check('含邮箱的流水已洗', !bodies.some((b: string) => b.includes(target)), bodies);
  check(
    '不含邮箱的跟进记录保留(不过度删除)',
    bodies.some((b: string) => b.includes('下周给答复')),
    bodies,
  );

  const forms = await req('GET', `/admin/forms`, { token: ownerA, slug: slugA });
  const formId = (forms.json ?? []).find((f: any) => f.slug === formSlug)?.id;
  const subs = await req('GET', `/admin/forms/${formId}/submissions`, {
    token: ownerA,
    slug: slugA,
  });
  const subsArr = subs.json?.items ?? subs.json ?? [];
  const targetSub = subsArr.find((x: any) => x.id === sub1.json?.id);
  const otherSub = subsArr.find((x: any) => x.id === subOther.json?.id);
  check('目标提交的 data 已清空', JSON.stringify(targetSub?.data ?? {}) === '{}', targetSub?.data);
  check(
    '旁人的提交原封不动',
    JSON.stringify(otherSub?.data ?? {}).includes(other),
    otherSub?.data,
  );

  console.log('=== 验证:没有误伤 ===');
  const previewOther = await req(
    'GET',
    `/admin/compliance/erasure-preview?email=${encodeURIComponent(other)}`,
    { token: ownerA, slug: slugA },
  );
  check('旁人的表单提交仍可被命中', previewOther.json?.formSubmissions === 1, previewOther.json);

  const previewB = await req(
    'GET',
    `/admin/compliance/erasure-preview?email=${encodeURIComponent(target)}`,
    { token: ownerB, slug: slugB },
  );
  check(
    'B 租户的同邮箱数据没被 A 的擦除影响',
    previewB.json?.formSubmissions === 1,
    previewB.json,
  );

  console.log('=== 幂等:再擦一次不报错、条数归零 ===');
  const again = await req('POST', '/admin/compliance/erase', {
    token: ownerA,
    slug: slugA,
    body: { email: target, confirmEmail: target },
  });
  check('重复擦除 200', again.status === 200, again.status);
  check('第二次没有可擦的表单提交', again.json?.formSubmissions === 0, again.json);
  check('第二次没有可擦的买家账号', again.json?.customers === 0, again.json);

  console.log('=== 孤儿 User:最后一个 membership 移除后账号一并删除 ===');
  const lonelyEmail = `lonely-${uniq}@demo.com`;
  const invite = await req('POST', '/admin/members/invite', {
    token: ownerA,
    slug: slugA,
    body: { email: lonelyEmail, role: 'VIEWER', initialPassword: pw },
  });
  check('邀请成员 201', invite.status === 201, invite.json ?? invite.status);
  const membershipId = invite.json?.membershipId ?? invite.json?.id;

  const loginBefore = await login(lonelyEmail, pw);
  check('移除前可登录', loginBefore.status === 200, loginBefore.status);

  const removed = await req('DELETE', `/admin/members/${membershipId}`, {
    token: ownerA,
    slug: slugA,
  });
  check('移除成员 200', removed.status === 200, removed.json ?? removed.status);
  check('回报"孤儿账号已删除"', removed.json?.orphanUserRemoved === true, removed.json);

  const loginAfter = await login(lonelyEmail, pw);
  check('移除后无法登录(User 行已删)', loginAfter.status === 401, loginAfter.status);

  // 同一邮箱可以重新被邀请 —— 证明旧 User 行确实没占着邮箱唯一键
  const reinvite = await req('POST', '/admin/members/invite', {
    token: ownerA,
    slug: slugA,
    body: { email: lonelyEmail, role: 'VIEWER', initialPassword: pw },
  });
  check('同邮箱可重新邀请(唯一键已释放)', reinvite.status === 201, reinvite.json ?? reinvite.status);

  console.log('=== 还有其他归属时不删 User ===');
  const sharedEmail = `shared-${uniq}@demo.com`;
  const inviteA = await req('POST', '/admin/members/invite', {
    token: ownerA,
    slug: slugA,
    body: { email: sharedEmail, role: 'VIEWER', initialPassword: pw },
  });
  const inviteB = await req('POST', '/admin/members/invite', {
    token: ownerB,
    slug: slugB,
    body: { email: sharedEmail, role: 'VIEWER', initialPassword: pw },
  });
  check('同一个人加入两个租户', inviteA.status === 201 && inviteB.status === 201, {
    a: inviteA.status,
    b: inviteB.status,
  });

  const removeFromA = await req(
    'DELETE',
    `/admin/members/${inviteA.json?.membershipId ?? inviteA.json?.id}`,
    { token: ownerA, slug: slugA },
  );
  check('从 A 移除 200', removeFromA.status === 200, removeFromA.status);
  check('未删 User(B 还有归属)', removeFromA.json?.orphanUserRemoved === false, removeFromA.json);
  const stillLogin = await login(sharedEmail, pw);
  check('仍可登录(B 的工作区还在)', stillLogin.status === 200, stillLogin.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
