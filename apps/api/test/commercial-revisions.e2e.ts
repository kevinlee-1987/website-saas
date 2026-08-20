const BASE = process.env.API_BASE ?? 'http://localhost:3001';
let passed = 0;
let failed = 0;

function check(name: string, condition: boolean, extra?: unknown) {
  if (condition) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; console.log(`  FAIL  ${name}`, extra ?? ''); }
}

async function request(method: string, path: string,
  options: { token?: string; tenantSlug?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = {};
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.tenantSlug) headers['x-tenant-slug'] = options.tenantSlug;
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${BASE}${path}`, { method, headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body) });
  const json = await response.json().catch(() => null);
  return { status: response.status, json };
}

async function main() {
  console.log('=== 节点 7.1：内容修订版本与发布快照 ===');
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const slug = `revision-${suffix}`;
  const ownerEmail = `revision-${suffix}@example.com`;
  const password = 'Commercial123!';
  let tenantId = '';
  const platform = await request('POST', '/auth/login', { body: {
    email: process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@example.com',
    password: process.env.PLATFORM_ADMIN_PASSWORD ?? 'Admin123456!',
  } });
  const platformToken = platform.json?.token;
  check('平台管理员登录', platform.status === 200 && !!platformToken, platform.json);

  try {
    const createdTenant = await request('POST', '/platform/tenants', { token: platformToken,
      body: { slug, name: 'Revision Acceptance', ownerEmail, ownerPassword: password, plan: 'pro' } });
    tenantId = createdTenant.json?.id ?? '';
    check('创建验收 Workspace', createdTenant.status === 201 && !!tenantId, createdTenant.json);
    const login = await request('POST', '/auth/login', { body: { email: ownerEmail, password } });
    const token = login.json?.token;
    check('Workspace OWNER 登录', login.status === 200 && !!token, login.json);

    const page = await request('POST', '/admin/pages', { token, tenantSlug: slug,
      body: { title: 'Page v1', slug: 'revision-page', content: 'page-one' } });
    const product = await request('POST', '/admin/products', { token, tenantSlug: slug,
      body: { title: 'Product v1', slug: 'revision-product', description: 'product-one',
        variants: [{ sku: `REV-${suffix}`, attrs: { color: 'blue' }, basePrice: '10.00' }] } });
    const post = await request('POST', '/admin/posts', { token, tenantSlug: slug,
      body: { title: 'Post v1', slug: 'revision-post', content: 'post-one' } });
    check('页面/产品/文章创建即产生 v1', [page, product, post].every((item) =>
      item.status === 201 && item.json?.revisionVersion === 1), { page, product, post });

    for (const [type, id] of [['page', page.json.id], ['product', product.json.id], ['post', post.json.id]]) {
      const published = await request('PATCH', `/admin/${type === 'post' ? 'posts' : `${type}s`}/${id}/status`,
        { token, tenantSlug: slug, body: { status: 'PUBLISHED' } });
      check(`${type} 发布固定 v1`, published.status === 200 &&
        published.json?.publishedRevisionVersion === 1 && published.json?.hasUnpublishedChanges === false,
        published.json);
    }

    const pageV2 = await request('PATCH', `/admin/pages/${page.json.id}`, { token, tenantSlug: slug,
      body: { title: 'Page v2', slug: 'revision-page-new', content: 'page-two' } });
    const productV2 = await request('PATCH', `/admin/products/${product.json.id}`, { token, tenantSlug: slug,
      body: { title: 'Product v2', slug: 'revision-product-new', description: 'product-two',
        variants: [{ sku: `REV-${suffix}-2`, attrs: { color: 'red' }, basePrice: '20.00' }] } });
    const postV2 = await request('PATCH', `/admin/posts/${post.json.id}`, { token, tenantSlug: slug,
      body: { title: 'Post v2', slug: 'revision-post-new', content: 'post-two' } });
    check('编辑产生 v2 且标记未发布变更', [pageV2, productV2, postV2].every((item) =>
      item.status === 200 && item.json?.revisionVersion === 2 && item.json?.hasUnpublishedChanges === true),
      { pageV2, productV2, postV2 });

    const publicPage = await request('GET', '/site/pages/revision-page', { tenantSlug: slug });
    const publicProduct = await request('GET', '/site/products/revision-product', { tenantSlug: slug });
    const publicPost = await request('GET', '/site/posts/revision-post', { tenantSlug: slug });
    check('编辑已发布内容不会污染公开 Page v1', publicPage.status === 200 && publicPage.json?.content === 'page-one');
    check('编辑已发布内容不会污染公开 Product v1', publicProduct.status === 200 && publicProduct.json?.description === 'product-one');
    check('编辑已发布内容不会污染公开 Post v1', publicPost.status === 200 && publicPost.json?.content === 'post-one');
    const newSlugs = await Promise.all([
      request('GET', '/site/pages/revision-page-new', { tenantSlug: slug }),
      request('GET', '/site/products/revision-product-new', { tenantSlug: slug }),
      request('GET', '/site/posts/revision-post-new', { tenantSlug: slug }),
    ]);
    check('未重新发布前新 slug 均不可见', newSlugs.every((item) => item.status === 404));

    const history = await request('GET', `/admin/content-revisions/page/${page.json.id}`,
      { token, tenantSlug: slug });
    check('修订历史按版本返回', history.status === 200 &&
      history.json?.items?.map((item: any) => item.version).join(',') === '2,1', history.json);
    const diff = await request('GET', `/admin/content-revisions/page/${page.json.id}/diff?from=1&to=2`,
      { token, tenantSlug: slug });
    check('差异明确指出变更字段', diff.status === 200 &&
      ['title', 'slug', 'content'].every((field) => diff.json?.changedFields?.includes(field)), diff.json);

    const restore = await request('POST', `/admin/content-revisions/page/${page.json.id}/1/restore`,
      { token, tenantSlug: slug });
    check('恢复旧版会创建新的 v3 而非改写历史', restore.status === 201 &&
      restore.json?.version === 3 && restore.json?.restoredFromVersion === 1, restore.json);
    const restoredPage = await request('GET', `/admin/pages/${page.json.id}`, { token, tenantSlug: slug });
    check('恢复只更新工作副本，公开发布仍固定', restoredPage.json?.content === 'page-one' &&
      restoredPage.json?.hasUnpublishedChanges === true);

    const other = await request('POST', '/platform/tenants', { token: platformToken,
      body: { slug: `${slug}-other`, name: 'Revision Other',
        ownerEmail: `other-${ownerEmail}`, ownerPassword: password, plan: 'free' } });
    const otherLogin = await request('POST', '/auth/login', { body: { email: `other-${ownerEmail}`, password } });
    const cross = await request('GET', `/admin/content-revisions/page/${page.json.id}`,
      { token: otherLogin.json?.token, tenantSlug: `${slug}-other` });
    check('其他 Workspace 读取修订返回 404', cross.status === 404);
    if (other.json?.id) await request('DELETE', `/platform/tenants/${other.json.id}`, { token: platformToken });
  } finally {
    if (tenantId) await request('DELETE', `/platform/tenants/${tenantId}`, { token: platformToken });
  }
  console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
