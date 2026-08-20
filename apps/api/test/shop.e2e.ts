// 商店模块 e2e:建分类 → 建产品 → 上架 → 前台询价 → 出报价 → 转订单 + 跨租户越权。
// 前提:API 已起在 http://localhost:3001,ShopModule 已接入 app.module,DB 已 seed。
// 注意:Sub-agent B 不自行启动 :3001,整合运行由 Commander 收口时执行。
// 运行: tsx test/shop.e2e.ts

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
      name: 'QA Shop Tenant',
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

  console.log('=== T1.6 / 分类 ===');
  const cat = await req('POST', '/admin/categories', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'Industrial', slug: `industrial-${uniq}` },
  });
  check('建分类 201', cat.status === 201, cat.status);
  const catId = cat.json?.id;

  // slug 撞车 → 409
  const catDup = await req('POST', '/admin/categories', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'Dup', slug: `industrial-${uniq}` },
  });
  check('分类 slug 撞车 409', catDup.status === 409, catDup.status);

  const catList = await req('GET', '/admin/categories', {
    token: ownerToken,
    slug: 'demo',
  });
  check('列分类 200', catList.status === 200, catList.status);

  console.log('=== T1.6 / 产品 ===');
  const prod = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Steel Widget',
      slug: `steel-widget-${uniq}`,
      description: 'B2B steel widget',
      categoryId: catId,
      moq: 100,
      leadTime: '30 days',
      variants: [
        // 合法 image(站内 /uploads):应原样保留。
        { sku: `SW-RED-${uniq}`, attrs: { color: 'red', size: 'M' }, basePrice: '12.50', image: '/uploads/sw-red.jpg' },
        // 非法 image(非 / 或 http(s) 协议):应被清洗为 null → 读出 undefined。
        { sku: `SW-BLUE-${uniq}`, attrs: { color: 'blue', size: 'L' }, basePrice: '13.00', image: 'javascript:alert(1)' },
      ],
    },
  });
  check('建产品 201', prod.status === 201, prod.status);
  check('产品默认 DRAFT', prod.json?.status === 'DRAFT', prod.json?.status);
  check('产品含 2 变体', prod.json?.variants?.length === 2, prod.json?.variants?.length);
  const prodId = prod.json?.id;

  // 变体 image 存取与清洗:合法保留 / 非法丢弃(undefined)
  const vRed = (prod.json?.variants ?? []).find((v: any) => v.sku === `SW-RED-${uniq}`);
  const vBlue = (prod.json?.variants ?? []).find((v: any) => v.sku === `SW-BLUE-${uniq}`);
  check('合法变体 image 保留', vRed?.image === '/uploads/sw-red.jpg', vRed?.image);
  check('非法变体 image 被清洗为空', vBlue?.image === undefined, vBlue?.image);

  // 产品 slug 撞车 → 409
  const prodDup = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: { title: 'Dup', slug: `steel-widget-${uniq}`, variants: [] },
  });
  check('产品 slug 撞车 409', prodDup.status === 409, prodDup.status);

  // 安全:变体 attrs 原型污染键被拒
  // 注意:JS 对象字面量里 `__proto__: '<字符串>'` 会被引擎丢弃(序列化成 {}),无法作为向量;
  // 用 `constructor` 键(字面量里能存活、JSON.stringify 后真实抵达服务端)。__proto__/prototype
  // 的原始 JSON 向量已由 Commander 收口 curl 验证同样被 400 拦截(sanitizeAssets 白名单)。
  const prodEvil = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Evil',
      slug: `evil-${uniq}`,
      variants: [{ sku: `EV-${uniq}`, attrs: { constructor: 'x' }, basePrice: '1.00' }],
    },
  });
  check('变体 attrs 原型污染被拒(400)', prodEvil.status === 400, prodEvil.status);

  // 负数 basePrice 被拒
  const prodNeg = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Neg',
      slug: `neg-${uniq}`,
      variants: [{ sku: `NG-${uniq}`, attrs: { color: 'x' }, basePrice: '-1.00' }],
    },
  });
  check('负数 basePrice 被拒(400)', prodNeg.status === 400, prodNeg.status);

  console.log('=== T1.6 / 发布状态机 ===');
  // PUBLISHED 前先确认未上架不可被前台询价
  const quoteBeforePub = await req('POST', '/site/quotes', {
    slug: 'demo',
    body: {
      buyerName: 'Buyer',
      buyerEmail: 'buyer@x.com',
      incoterm: 'FOB',
      items: [{ productId: prodId, qty: 100 }],
    },
  });
  check('未上架产品询价被拒(400)', quoteBeforePub.status === 400, quoteBeforePub.status);

  // 上架
  const pub = await req('PATCH', `/admin/products/${prodId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  check('上架 200', pub.status === 200, pub.status);
  check('状态 PUBLISHED', pub.json?.status === 'PUBLISHED', pub.json?.status);
  check('publishedAt 已写', !!pub.json?.publishedAt, pub.json?.publishedAt);

  // 公开读产品也带出变体 image(合法保留 / 非法不外泄)
  const pubRead = await req('GET', `/site/products/steel-widget-${uniq}`, { slug: 'demo' });
  check('公开读产品 200', pubRead.status === 200, pubRead.status);
  const pRed = (pubRead.json?.variants ?? []).find((v: any) => v.sku === `SW-RED-${uniq}`);
  const pBlue = (pubRead.json?.variants ?? []).find((v: any) => v.sku === `SW-BLUE-${uniq}`);
  check('公开读合法变体 image 保留', pRed?.image === '/uploads/sw-red.jpg', pRed?.image);
  check('公开读非法变体 image 不外泄', pBlue?.image === undefined, pBlue?.image);

  // 非法跃迁:PUBLISHED -> SCHEDULED 不在白名单
  const badTrans = await req('PATCH', `/admin/products/${prodId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'SCHEDULED', publishAt: new Date(Date.now() + 86400000).toISOString() },
  });
  check('非法状态跃迁被拒(409)', badTrans.status === 409, badTrans.status);

  console.log('=== T1.7 / 前台询价(公开) ===');
  const quote = await req('POST', '/site/quotes', {
    slug: 'demo',
    body: {
      buyerName: 'ACME Corp',
      buyerEmail: 'buyer@acme.com',
      incoterm: 'CIF',
      currency: 'USD',
      items: [{ productId: prodId, qty: 200 }],
    },
  });
  check('前台询价 201', quote.status === 201, quote.status);
  check('询价默认 PENDING', quote.json?.status === 'PENDING', quote.json?.status);
  const quoteId = quote.json?.id;

  // 无 slug → 公开询价被拒
  const quoteNoSlug = await req('POST', '/site/quotes', {
    body: {
      buyerName: 'X',
      buyerEmail: 'x@x.com',
      incoterm: 'FOB',
      items: [{ productId: prodId, qty: 1 }],
    },
  });
  check('无 slug 公开询价被拒(403)', quoteNoSlug.status === 403, quoteNoSlug.status);

  // qty=0 → DTO 校验 400
  const quoteZero = await req('POST', '/site/quotes', {
    slug: 'demo',
    body: {
      buyerName: 'X',
      buyerEmail: 'x@x.com',
      incoterm: 'FOB',
      items: [{ productId: prodId, qty: 0 }],
    },
  });
  check('qty=0 询价被拒(400)', quoteZero.status === 400, quoteZero.status);

  console.log('=== T1.7 / 后台出报价 ===');
  // EDITOR 可列询价
  const quoteList = await req('GET', '/admin/quotes', {
    token: ownerToken,
    slug: 'demo',
  });
  check('列询价 200', quoteList.status === 200, quoteList.status);

  // 出报价(CIF:货值 200*15=3000,运费 200,保险率 0.011)
  const price = await req('POST', `/admin/quotes/${quoteId}/price`, {
    token: ownerToken,
    slug: 'demo',
    body: {
      items: [{ productId: prodId, unitPrice: '15.00' }],
      freight: '200',
      insuranceRate: '0.011',
    },
  });
  check('出报价 200', price.status === 200, price.status);
  check('报价后 QUOTED', price.json?.status === 'QUOTED', price.json?.status);
  check('报价 total 非空', !!price.json?.total, price.json?.total);

  console.log('=== T1.7 / 转订单 ===');
  const toOrder = await req('POST', `/admin/quotes/${quoteId}/to-order`, {
    token: ownerToken,
    slug: 'demo',
  });
  check('转订单 201', toOrder.status === 201, toOrder.status);
  check('订单默认 DRAFT', toOrder.json?.status === 'DRAFT', toOrder.json?.status);
  check('订单 total = 报价 total', toOrder.json?.total === price.json?.total, toOrder.json);
  const orderId = toOrder.json?.id;

  // 重复转订单 → 409
  const toOrderDup = await req('POST', `/admin/quotes/${quoteId}/to-order`, {
    token: ownerToken,
    slug: 'demo',
  });
  check('重复转订单被拒(409)', toOrderDup.status === 409, toOrderDup.status);

  console.log('=== T1.7 / 订单状态机 ===');
  const orderList = await req('GET', '/admin/orders', { token: ownerToken, slug: 'demo' });
  check('列订单 200', orderList.status === 200, orderList.status);

  const orderSubmit = await req('PATCH', `/admin/orders/${orderId}`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'SUBMITTED' },
  });
  check('订单 DRAFT->SUBMITTED 200', orderSubmit.status === 200, orderSubmit.status);

  // 非法跃迁 SUBMITTED -> COMPLETED
  const orderBad = await req('PATCH', `/admin/orders/${orderId}`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'COMPLETED' },
  });
  check('订单非法跃迁被拒(409)', orderBad.status === 409, orderBad.status);

  console.log('=== 跨租户越权防护 ===');
  // t2 token + demo slug → 403(无 demo membership)
  const crossSlug = await req('GET', '/admin/products', { token: t2Token, slug: 'demo' });
  check('t2 token + demo slug 列产品被拒(403)', crossSlug.status === 403, crossSlug.status);

  // t2 用自己 slug 看不到 demo 的产品/订单
  const t2Products = await req('GET', '/admin/products', { token: t2Token, slug: slug2 });
  check('t2 列产品 200', t2Products.status === 200, t2Products.status);
  check(
    't2 看不到 demo 产品',
    Array.isArray(t2Products.json?.items) &&
      !t2Products.json.items.some((p: any) => p.id === prodId),
    t2Products.json,
  );

  // t2 直接按 id 取 demo 产品 → 404(租户隔离)
  const t2GetDemoProd = await req('GET', `/admin/products/${prodId}`, {
    token: t2Token,
    slug: slug2,
  });
  check('t2 跨租户取 demo 产品 404', t2GetDemoProd.status === 404, t2GetDemoProd.status);

  // t2 对 demo 的 quote 出报价 → 404
  const t2PriceDemoQuote = await req('POST', `/admin/quotes/${quoteId}/price`, {
    token: t2Token,
    slug: slug2,
    body: { items: [{ productId: prodId, unitPrice: '1.00' }] },
  });
  check('t2 跨租户出报价 404', t2PriceDemoQuote.status === 404, t2PriceDemoQuote.status);

  // 权限:VIEWER 不能出报价(此处用无 token 验证未认证;角色细分由 RBAC 守卫保证)
  const noAuthPrice = await req('POST', `/admin/quotes/${quoteId}/price`, {
    slug: 'demo',
    body: { items: [{ productId: prodId, unitPrice: '1.00' }] },
  });
  check('无 token 出报价被拒(401)', noAuthPrice.status === 401, noAuthPrice.status);

  // 前台跨租户询价:用 slug2 询价 demo 的产品 → 该产品不属于 slug2 → 400
  const crossQuote = await req('POST', '/site/quotes', {
    slug: slug2,
    body: {
      buyerName: 'X',
      buyerEmail: 'x@x.com',
      incoterm: 'FOB',
      items: [{ productId: prodId, qty: 1 }],
    },
  });
  check('跨租户前台询价被拒(400)', crossQuote.status === 400, crossQuote.status);

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
