// 核心用户旅程 e2e(节点 7 全量验收)。
//
// 与各模块专属 e2e 的区别:那些验证「单个模块的行为正确」,本用例验证**跨模块串联**——
// 一个新客户从开通到收到并跟进第一条询盘的完整链路,任何一环断了都会在这里暴露。
//
// 旅程:
//   1. 平台超管开通新租户(含 OWNER 账号)→ 2. OWNER 登录、站点初始为空
//   3. 配站点(站名/模块)→ 4. 建产品(草稿不外泄 → 发布可见)
//   5. 建页面 + 建表单 → 6. 建文章并发布
//   7. 访客视角:产品/页面/文章/sitemap/robots 只暴露已发布内容
//   8. 访客提交询价 + 表单询盘 → 9. 两条线索自动汇入 CRM
//   10. 分配负责人、推进阶段、留跟进记录
//   11. 后台出报价 → 转订单 → 线索自动 WON
//   12. 漏斗数字与旅程一致 → 13. 编辑后重新发布,访客立刻看到新内容(缓存失效)
//   14. 全程另一租户看不到本租户任何数据
//
// 前提:API 已起在 http://localhost:3001,DB 已 seed。
// 运行: tsx test/journey.e2e.ts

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
    /* 非 JSON(sitemap/robots) */
  }
  return { status: res.status, json, text };
}

async function login(email: string, password: string) {
  return req('POST', '/auth/login', { body: { email, password } });
}

async function main() {
  const uniq = Math.random().toString(36).slice(2, 7);
  const slug = `journey-${uniq}`;
  const ownerEmail = `journey-${uniq}@demo.com`;
  const ownerPassword = 'journeypass12345';

  console.log('=== 1. 平台开通新客户租户 ===');
  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const created = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: { slug, name: `旅程客户 ${uniq}`, ownerEmail, ownerPassword },
  });
  check('开通租户 201', created.status === 201, created.status);

  console.log('=== 2. 客户 OWNER 登录,站点初始为空 ===');
  const ownerLogin = await login(ownerEmail, ownerPassword);
  check('OWNER 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const owner: string = ownerLogin.json?.token;
  check(
    'token 只带这一个租户的 membership',
    (ownerLogin.json?.memberships ?? []).length === 1 &&
      ownerLogin.json.memberships[0].role === 'OWNER',
    ownerLogin.json?.memberships,
  );

  const emptyProducts = await req('GET', '/admin/products', { token: owner, slug });
  const emptyList = emptyProducts.json?.items ?? emptyProducts.json ?? [];
  check('新站点无产品', Array.isArray(emptyList) && emptyList.length === 0, emptyList);

  console.log('=== 3. 配置站点 ===');
  const siteUpdate = await req('PATCH', '/admin/site', {
    token: owner,
    slug,
    body: { name: `旅程站点 ${uniq}` },
  });
  check('改站名 200', siteUpdate.status === 200, siteUpdate.status);
  const siteAfter = await req('GET', '/admin/site', { token: owner, slug });
  check('站名已生效', siteAfter.json?.name === `旅程站点 ${uniq}`, siteAfter.json?.name);
  const enabledModules: string[] = siteAfter.json?.modules ?? [];
  check('站点带模块清单', enabledModules.length > 0, enabledModules);

  console.log('=== 4. 建产品:草稿不外泄,发布后可见 ===');
  const prodSlug = `pump-${uniq}`;
  const prod = await req('POST', '/admin/products', {
    token: owner,
    slug,
    body: {
      title: `工业泵 ${uniq}`,
      slug: prodSlug,
      type: 'IN_STOCK',
      variants: [],
      description: '旅程测试产品',
      moq: 10,
    },
  });
  check('建产品 201', prod.status === 201, prod.status);
  const prodId = prod.json?.id;

  const draftPublic = await req('GET', `/site/products/${prodSlug}`, { slug });
  check('草稿产品对访客 404(不外泄)', draftPublic.status === 404, draftPublic.status);

  const pubProd = await req('PATCH', `/admin/products/${prodId}/status`, {
    token: owner,
    slug,
    body: { status: 'PUBLISHED' },
  });
  check('上架 200', pubProd.status === 200, pubProd.status);
  const livePublic = await req('GET', `/site/products/${prodSlug}`, { slug });
  check('上架后访客可见 200', livePublic.status === 200, livePublic.status);
  check('访客看到的标题正确', livePublic.json?.title === `工业泵 ${uniq}`, livePublic.json?.title);

  console.log('=== 5. 建页面与询盘表单 ===');
  const pageSlug = `about-${uniq}`;
  const page = await req('POST', '/admin/pages', {
    token: owner,
    slug,
    body: { title: '关于我们', slug: pageSlug, content: '二十年制造经验。' },
  });
  check('建页面 201', page.status === 201, page.status);
  await req('PATCH', `/admin/pages/${page.json?.id}/status`, {
    token: owner,
    slug,
    body: { status: 'PUBLISHED' },
  });
  const pagePublic = await req('GET', `/site/pages/${pageSlug}`, { slug });
  check('页面发布后访客可见', pagePublic.status === 200, pagePublic.status);

  const formSlug = `contact-${uniq}`;
  const form = await req('POST', '/admin/forms', {
    token: owner,
    slug,
    body: {
      name: '联系我们',
      slug: formSlug,
      fields: [
        { key: 'name', label: '姓名', type: 'text', required: true },
        { key: 'email', label: '邮箱', type: 'email', required: true },
        { key: 'company', label: '公司', type: 'text', required: false },
        { key: 'message', label: '需求', type: 'textarea', required: false },
      ],
    },
  });
  check('建表单 201', form.status === 201, form.status);

  console.log('=== 6. 建文章并发布 ===');
  const postSlug = `news-${uniq}`;
  const post = await req('POST', '/admin/posts', {
    token: owner,
    slug,
    body: { title: `新品发布 ${uniq}`, slug: postSlug, content: '# 新品\n\n正文内容。' },
  });
  check('建文章 201', post.status === 201, post.status);
  await req('PATCH', `/admin/posts/${post.json?.id}/status`, {
    token: owner,
    slug,
    body: { status: 'PUBLISHED' },
  });
  const postPublic = await req('GET', `/site/posts/${postSlug}`, { slug });
  check('文章发布后访客可见', postPublic.status === 200, postPublic.status);

  console.log('=== 7. 访客视角:列表与 SEO 产物只含已发布 ===');
  const publicProducts = await req('GET', '/site/products', { slug });
  check('产品列表 200', publicProducts.status === 200, publicProducts.status);
  check('列表含刚上架的产品', (publicProducts.json?.items ?? []).some((p: any) => p.slug === prodSlug), publicProducts.json?.total);

  const sitemap = await req('GET', '/site/sitemap.xml', { slug });
  check('sitemap 200', sitemap.status === 200, sitemap.status);
  // 节点 7 验收发现:sitemap 条目此前缺 /site 前缀,与 canonical 不一致且全部 404;
  // 通用页更是从未收录。下面三条锁死修复后的形态。
  check('sitemap 含已发布产品(带 /site 前缀)', sitemap.text.includes(`/site/products/${prodSlug}`), sitemap.text.slice(0, 300));
  check('sitemap 含已发布页面(带 /site 前缀)', sitemap.text.includes(`/site/pages/${pageSlug}`));
  check('sitemap 含已发布文章(带 /site 前缀)', sitemap.text.includes(`/site/blog/${postSlug}`));
  check('sitemap 含站点首页', sitemap.text.includes('<loc>') && /<loc>[^<]*\/site<\/loc>/.test(sitemap.text), sitemap.text.slice(0, 300));
  // 旧缺陷回归:逐条解析 <loc>,每个路径都必须落在 storefront 基路径 /site 下。
  const locs = [...sitemap.text.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const badLocs = locs.filter((u) => {
    const path = new URL(u).pathname.replace(/\/+$/, '');
    return path !== '/site' && !path.startsWith('/site/');
  });
  check('sitemap 每条 URL 都在 /site 下(旧缺陷回归)', badLocs.length === 0, badLocs.slice(0, 5));
  check('sitemap 条目数合理', locs.length >= 4, locs.length);

  const robots = await req('GET', '/site/robots.txt', { slug });
  check('robots 200', robots.status === 200, robots.status);
  check('robots 指向本站 sitemap', robots.text.includes('sitemap'), robots.text.slice(0, 200));

  console.log('=== 8. 访客提交询价与表单询盘 ===');
  const quoteBuyer = `buyer-quote-${uniq}@example.com`;
  const quote = await req('POST', '/site/quotes', {
    slug,
    body: {
      buyerName: '张买家',
      buyerEmail: quoteBuyer,
      incoterm: 'FOB',
      currency: 'USD',
      items: [{ productId: prodId, qty: 500 }],
    },
  });
  check('访客询价 201', quote.status === 201, quote.status);
  const quoteId = quote.json?.id;

  const formBuyer = `buyer-form-${uniq}@example.com`;
  const submit = await req('POST', `/site/forms/${formSlug}/submit`, {
    slug,
    body: {
      data: {
        name: '李询盘',
        email: formBuyer,
        company: `${uniq} 进出口`,
        message: '想要目录和报价',
      },
    },
  });
  check('访客提交表单 201', submit.status === 201, submit.status);

  console.log('=== 9. 两条线索自动汇入 CRM ===');
  const leads = await req('GET', '/admin/leads?limit=200', { token: owner, slug });
  check('线索列表 200', leads.status === 200, leads.status);
  const items = leads.json?.items ?? [];
  const quoteLead = items.find((l: any) => l.buyerEmail === quoteBuyer);
  const formLead = items.find((l: any) => l.buyerEmail === formBuyer);
  check('询价自动成线索', !!quoteLead, items.map((i: any) => i.buyerEmail));
  check('表单自动成线索', !!formLead, items.map((i: any) => i.buyerEmail));
  check('询价线索来源 QUOTE', quoteLead?.source === 'QUOTE', quoteLead?.source);
  check('表单线索来源 FORM', formLead?.source === 'FORM', formLead?.source);
  check('表单线索提取到公司', formLead?.buyerCompany === `${uniq} 进出口`, formLead?.buyerCompany);
  check('新线索都在 NEW 阶段', quoteLead?.stage === 'NEW' && formLead?.stage === 'NEW', {
    q: quoteLead?.stage,
    f: formLead?.stage,
  });

  console.log('=== 10. 分配负责人 + 推进 + 跟进记录 ===');
  const members = await req('GET', '/admin/members', { token: owner, slug });
  const me = (members.json ?? [])[0];
  const myUserId = me?.userId ?? me?.user?.id;
  check('取到成员 userId', typeof myUserId === 'string', members.json);

  const assigned = await req('PATCH', `/admin/leads/${formLead?.id}`, {
    token: owner,
    slug,
    body: { ownerUserId: myUserId, stage: 'CONTACTED', note: '已回邮件并寄目录' },
  });
  check('分配 + 推进 200', assigned.status === 200, assigned.status);
  check('负责人已分配', assigned.json?.owner?.userId === myUserId, assigned.json?.owner);
  check('阶段推进到 CONTACTED', assigned.json?.stage === 'CONTACTED', assigned.json?.stage);
  check(
    '流水同时记下阶段变更与备注',
    (assigned.json?.activities ?? []).some((a: any) => a.type === 'STAGE_CHANGE') &&
      (assigned.json?.activities ?? []).some((a: any) => a.body === '已回邮件并寄目录'),
    assigned.json?.activities?.map((a: any) => a.type),
  );

  console.log('=== 11. 后台出报价 → 转订单 → 线索自动赢单 ===');
  const priced = await req('POST', `/admin/quotes/${quoteId}/price`, {
    token: owner,
    slug,
    body: { items: [{ productId: prodId, unitPrice: '8.80' }] },
  });
  check('出报价 200', priced.status === 200, priced.status);
  const afterPrice = await req('GET', `/admin/leads/${quoteLead?.id}`, { token: owner, slug });
  check('线索自动到 QUOTED', afterPrice.json?.stage === 'QUOTED', afterPrice.json?.stage);

  const order = await req('POST', `/admin/quotes/${quoteId}/to-order`, {
    token: owner,
    slug,
  });
  check('转订单 201', order.status === 201, order.status);
  const afterOrder = await req('GET', `/admin/leads/${quoteLead?.id}`, { token: owner, slug });
  check('线索自动 WON', afterOrder.json?.stage === 'WON', afterOrder.json?.stage);
  check('记录成交时间', typeof afterOrder.json?.closedAt === 'string', afterOrder.json?.closedAt);

  console.log('=== 12. 漏斗数字与本次旅程一致 ===');
  const funnel = await req('GET', '/admin/leads/funnel', { token: owner, slug });
  check('漏斗 200', funnel.status === 200, funnel.status);
  check('本站共 2 条线索', funnel.json?.total === 2, funnel.json?.total);
  check('赢单 1 条', funnel.json?.won === 1, funnel.json?.won);
  check('进行中 1 条', funnel.json?.open === 1, funnel.json?.open);
  check('赢单率 0.5', funnel.json?.winRate === 0.5, funnel.json?.winRate);
  const bySource = new Map((funnel.json?.bySource ?? []).map((s: any) => [s.key, s]));
  check('来源分组:询价 1 条', (bySource.get('QUOTE') as any)?.total === 1, funnel.json?.bySource);
  check('来源分组:表单 1 条', (bySource.get('FORM') as any)?.total === 1, funnel.json?.bySource);

  console.log('=== 13. 改内容重新发布,访客立刻看到新的(缓存失效) ===');
  const beforeEdit = await req('GET', `/site/pages/${pageSlug}`, { slug });
  check('访客读到旧标题', beforeEdit.json?.title === '关于我们', beforeEdit.json?.title);
  await req('PATCH', `/admin/pages/${page.json?.id}`, {
    token: owner,
    slug,
    body: { title: '关于我们(2026 版)', slug: pageSlug, content: '更新后的正文。' },
  });
  await req('PATCH', `/admin/pages/${page.json?.id}/status`, {
    token: owner,
    slug,
    body: { status: 'PUBLISHED' },
  });
  const afterEdit = await req('GET', `/site/pages/${pageSlug}`, { slug });
  check('重新发布后访客立刻见新标题', afterEdit.json?.title === '关于我们(2026 版)', afterEdit.json?.title);

  console.log('=== 14. 另一租户全程看不到本租户数据 ===');
  const otherSlug = `journey2-${uniq}`;
  const otherEmail = `journey2-${uniq}@demo.com`;
  await req('POST', '/platform/tenants', {
    token: adminToken,
    body: { slug: otherSlug, name: '旁观租户', ownerEmail: otherEmail, ownerPassword },
  });
  const otherLogin = await login(otherEmail, ownerPassword);
  const other: string = otherLogin.json?.token;

  const otherLeads = await req('GET', '/admin/leads?limit=200', { token: other, slug: otherSlug });
  check('旁观租户线索为空', (otherLeads.json?.total ?? -1) === 0, otherLeads.json?.total);
  const otherProducts = await req('GET', '/admin/products', { token: other, slug: otherSlug });
  const otherItems = otherProducts.json?.items ?? otherProducts.json ?? [];
  check('旁观租户产品为空', Array.isArray(otherItems) && otherItems.length === 0, otherItems.length);
  const otherGetLead = await req('GET', `/admin/leads/${quoteLead?.id}`, {
    token: other,
    slug: otherSlug,
  });
  check('按 id 取他站线索 404', otherGetLead.status === 404, otherGetLead.status);
  const crossToken = await req('GET', '/admin/leads', { token: other, slug });
  check('旁观 token 带本站 slug 被拒', crossToken.status === 403 || crossToken.status === 401, crossToken.status);
  const otherPublicProduct = await req('GET', `/site/products/${prodSlug}`, { slug: otherSlug });
  check('他站公开前台读不到本站产品', otherPublicProduct.status === 404, otherPublicProduct.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
