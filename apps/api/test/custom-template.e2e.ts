// 可复用自定义模板 e2e(P2):平台 SUPER_ADMIN CRUD + 租户 assign + 公开读生效解析。
// 覆盖:
//   1) 平台建/列/取/发布模板;写入即消毒(<script> 被剥离)。
//   2) 非超管(租户 token)访问 /platform/custom-templates → 403(平台守卫)。
//   3) key 全局唯一冲突 → 409。
//   4) 租户 picker /admin/custom-templates 仅回已发布,不带 html/css。
//   5) custom 页 assign 已发布模板 → 公开读用模板内容覆盖内联(生效解析在 API 读路径)。
//   6) 模板变更不污染已发布快照；重新发布后才切换生效内容。
//   7) 删除模板 → 引用页 customTemplateId 置空(SetNull)、回退内联。
// 安全铁律:模板零租户数据,跨租户共享同一份不泄漏(html/css 与 tenantId 无关,结构上不可能带租户数据)。
// 前提:API 已起在 http://localhost:3001,CustomTemplateModule/PageModule 已接入,DB 已 seed。
// 运行: tsx test/custom-template.e2e.ts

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
  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const ownerLogin = await login('owner@demo.com', 'demo1234');
  check('demo owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken: string = ownerLogin.json?.token;

  const uniq = Math.random().toString(36).slice(2, 7);
  const key = `tpl-${uniq}`;

  console.log('=== 平台建模板(写入消毒:剥离 <script>)===');
  const tplHtml =
    '<section class="tpl-hero"><h1>模板标题</h1><div data-sb-block="productGrid" data-sb-props=\'{"limit":4}\'></div></section><script>alert(1)</script>';
  const created = await req('POST', '/platform/custom-templates', {
    token: adminToken,
    body: { key, name: '仿站模板A', customHtml: tplHtml, customCss: '.tpl-hero{padding:40px}' },
  });
  check('建模板 201', created.status === 201, created.status);
  const tplId = created.json?.id;
  check('返回 id', typeof tplId === 'string' && tplId.length > 0, created.json);
  check('新建默认未发布', created.json?.isPublished === false, created.json?.isPublished);
  check(
    '写入消毒:<script> 被剥离',
    typeof created.json?.customHtml === 'string' && !created.json.customHtml.includes('<script'),
    created.json?.customHtml,
  );
  check(
    'data-sb-block 插槽保留',
    (created.json?.customHtml ?? '').includes('data-sb-block="productGrid"'),
    created.json?.customHtml,
  );

  console.log('=== key 唯一冲突 → 409 ===');
  const dup = await req('POST', '/platform/custom-templates', {
    token: adminToken,
    body: { key, name: '重复key', customHtml: '<div></div>', customCss: '' },
  });
  check('重复 key 409', dup.status === 409, dup.status);

  console.log('=== 非超管访问平台库 → 403 ===');
  const forbidden = await req('GET', '/platform/custom-templates', { token: ownerToken, slug: 'demo' });
  check('租户 token 访问平台库被拒(401/403)', forbidden.status === 401 || forbidden.status === 403, forbidden.status);

  console.log('=== 未发布时租户 picker 不可见 ===');
  const picker0 = await req('GET', '/admin/custom-templates', { token: ownerToken, slug: 'demo' });
  check('picker 200', picker0.status === 200, picker0.status);
  check(
    '未发布模板不在 picker',
    Array.isArray(picker0.json) && !picker0.json.some((t: any) => t.id === tplId),
    picker0.json,
  );

  console.log('=== 建 custom 页(内联内容,先不绑模板)===');
  const pageSlug = `ct-page-${uniq}`;
  const inlineHtml = '<section class="inline">内联原始内容</section>';
  const page = await req('POST', '/admin/pages', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: '自定义页',
      slug: pageSlug,
      content: '回退正文',
      renderMode: 'custom',
      customHtml: inlineHtml,
      customCss: '.inline{color:#000}',
    },
  });
  check('建 custom 页 201', page.status === 201, page.status);
  const pageId = page.json?.id;
  check('renderMode=custom', page.json?.renderMode === 'custom', page.json?.renderMode);

  await req('PATCH', `/admin/pages/${pageId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });

  console.log('=== 未绑模板:公开读回内联 ===');
  const pub0 = await req('GET', `/site/pages/${pageSlug}`, { slug: 'demo' });
  check('公开读 200', pub0.status === 200, pub0.status);
  check('未绑模板 → 内联内容', (pub0.json?.customHtml ?? '').includes('内联原始内容'), pub0.json?.customHtml);

  console.log('=== 发布模板 → picker 可见 → assign 到页 ===');
  const publish = await req('PATCH', `/platform/custom-templates/${tplId}/publish`, {
    token: adminToken,
    body: { isPublished: true },
  });
  check('发布 200', publish.status === 200 && publish.json?.isPublished === true, publish.status);

  const picker1 = await req('GET', '/admin/custom-templates', { token: ownerToken, slug: 'demo' });
  const pickerItem = (picker1.json ?? []).find((t: any) => t.id === tplId);
  check('已发布模板进 picker', !!pickerItem, picker1.json);
  check('picker 不带 html/css', pickerItem && !('customHtml' in pickerItem) && !('customCss' in pickerItem), pickerItem);

  const assign = await req('PATCH', `/admin/pages/${pageId}`, {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: '自定义页',
      slug: pageSlug,
      content: '回退正文',
      renderMode: 'custom',
      customHtml: inlineHtml,
      customCss: '.inline{color:#000}',
      customTemplateId: tplId,
    },
  });
  check('assign 200', assign.status === 200, assign.status);
  check('回显 customTemplateId', assign.json?.customTemplateId === tplId, assign.json?.customTemplateId);

  const beforeRepublish = await req('GET', `/site/pages/${pageSlug}`, { slug: 'demo' });
  check('assign 后未重发仍保持旧公开快照', (beforeRepublish.json?.customHtml ?? '').includes('内联原始内容'));
  const republishTemplate = await req('PATCH', `/admin/pages/${pageId}/status`, {
    token: ownerToken, slug: 'demo', body: { status: 'PUBLISHED' },
  });
  check('显式重新发布模板页 200', republishTemplate.status === 200, republishTemplate.status);

  console.log('=== 绑已发布模板:重新发布后公开读使用冻结模板内容 ===');
  const pub1 = await req('GET', `/site/pages/${pageSlug}`, { slug: 'demo' });
  check('公开读用模板标题', (pub1.json?.customHtml ?? '').includes('模板标题'), pub1.json?.customHtml);
  check('公开读不含内联内容', !(pub1.json?.customHtml ?? '').includes('内联原始内容'), pub1.json?.customHtml);
  check('公开读保留模板插槽', (pub1.json?.customHtml ?? '').includes('data-sb-block="productGrid"'), pub1.json?.customHtml);

  console.log('=== 模板下架:已发布快照不被平台模板变更污染 ===');
  await req('PATCH', `/platform/custom-templates/${tplId}/publish`, {
    token: adminToken,
    body: { isPublished: false },
  });
  const pub2 = await req('GET', `/site/pages/${pageSlug}`, { slug: 'demo' });
  check('下架后仍显示已发布模板快照', (pub2.json?.customHtml ?? '').includes('模板标题'), pub2.json?.customHtml);
  const republishFallback = await req('PATCH', `/admin/pages/${pageId}/status`, {
    token: ownerToken, slug: 'demo', body: { status: 'PUBLISHED' },
  });
  check('下架后重新发布 200', republishFallback.status === 200, republishFallback.status);
  const fallback = await req('GET', `/site/pages/${pageSlug}`, { slug: 'demo' });
  check('重新发布后回退内联', (fallback.json?.customHtml ?? '').includes('内联原始内容'), fallback.json?.customHtml);

  console.log('=== 删除模板:引用页 customTemplateId 置空(SetNull)===');
  await req('PATCH', `/platform/custom-templates/${tplId}/publish`, {
    token: adminToken,
    body: { isPublished: true },
  });
  const del = await req('DELETE', `/platform/custom-templates/${tplId}`, { token: adminToken });
  check('删除 200', del.status === 200, del.status);
  const pageAfter = await req('GET', `/admin/pages/${pageId}`, { token: ownerToken, slug: 'demo' });
  check(
    '引用页 customTemplateId 已解绑',
    pageAfter.json?.customTemplateId == null,
    pageAfter.json?.customTemplateId,
  );
  const pub3 = await req('GET', `/site/pages/${pageSlug}`, { slug: 'demo' });
  check('删除后公开读回内联', (pub3.json?.customHtml ?? '').includes('内联原始内容'), pub3.json?.customHtml);

  console.log('=== 写入错误收口:不再冒 500 ===');
  // 绑一个查无此物的模板 id:FK(P2003)以前直接冒成 500,前端只看到"服务器错误",
  // 而这明明是用户自己能改对的输入。
  // 注意:PATCH 走的是完整 upsert DTO(title/slug/content 必填),body 给全,
  // 否则拿到的 400 是 DTO 校验挡下来的,根本没走到 FK —— 那样这条断言等于没测。
  const badBind = await req('PATCH', `/admin/pages/${pageId}`, {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: '自定义页',
      slug: pageSlug,
      content: '回退正文',
      renderMode: 'custom',
      customHtml: inlineHtml,
      customTemplateId: 'ctpl_does_not_exist',
    },
  });
  check('绑不存在的模板 → 400(不是 500)', badBind.status === 400, badBind.status);

  // publishedSlug 唯一约束:页面改过 slug 之后,别的页面可以合法占用它的旧 slug,
  // 发布那一刻才撞上。以前不接住就是 500。
  const takenSlug = `ct-taken-${uniq}`;
  const pgA = await req('POST', '/admin/pages', {
    token: ownerToken, slug: 'demo',
    body: { title: 'A', slug: takenSlug, content: 'a' },
  });
  const pgAId = pgA.json?.id;
  await req('PATCH', `/admin/pages/${pgAId}/status`, {
    token: ownerToken, slug: 'demo', body: { status: 'PUBLISHED' },
  });
  const renameA = await req('PATCH', `/admin/pages/${pgAId}`, {
    token: ownerToken, slug: 'demo',
    body: { title: 'A', slug: `${takenSlug}-renamed`, content: 'a' },
  });
  check('A 改 slug 200', renameA.status === 200, renameA.status);
  const pgB = await req('POST', '/admin/pages', {
    token: ownerToken, slug: 'demo',
    body: { title: 'B', slug: takenSlug, content: 'b' },
  });
  check('B 用 A 的旧 slug 建页 201(slug 唯一约束不冲突)', pgB.status === 201, pgB.status);
  const publishB = await req('PATCH', `/admin/pages/${pgB.json?.id}/status`, {
    token: ownerToken, slug: 'demo', body: { status: 'PUBLISHED' },
  });
  check('B 发布 → 409(不是 500)', publishB.status === 409, publishB.status);

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
