// 自测脚本:验收 Phase4-④ B2B 采购门户 + 客户分组价目表(后端)。
// 前提:API 已起在 http://localhost:3001,DB 已 seed,B2bModule 已接进 app.module。
// 运行(由 Commander 整合后,THROTTLE_DISABLED=1):tsx test/b2b.e2e.ts
// 本 sub-agent 不自行启动 :3001,仅保证编译通过。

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

const demoSlug = 'demo';
const stamp = Date.now();

async function main() {
  console.log('=== 登录 ===');
  const ownerLogin = await login('owner@demo.com', 'demo1234');
  check('demo owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken: string = ownerLogin.json?.token;

  // ---- 准备一个 PUBLISHED 产品(带变体)供阶梯价/门户测试 ----
  console.log('=== 准备产品 + 变体 ===');
  const prodSlug = `b2b-test-${stamp}`;
  const createProduct = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: demoSlug,
    body: {
      title: `B2B Test Product ${stamp}`,
      slug: prodSlug,
      moq: 1,
      variants: [{ sku: `B2B-SKU-${stamp}`, attrs: { color: 'red' }, basePrice: '100.00' }],
    },
  });
  check('建产品 201', createProduct.status === 201, createProduct.json);
  const productId: string = createProduct.json?.id;
  const variantId: string = createProduct.json?.variants?.[0]?.id;
  check('变体 id 存在', !!variantId, createProduct.json?.variants);

  const publish = await req('PATCH', `/admin/products/${productId}/status`, {
    token: ownerToken,
    slug: demoSlug,
    body: { status: 'PUBLISHED' },
  });
  check('发布产品 200', publish.status === 200, publish.status);

  // ============================================================
  console.log('=== 1. 客户分组 ===');
  const groupSlug = `wholesale-${stamp}`;
  const createGroup = await req('POST', '/admin/customer-groups', {
    token: ownerToken,
    slug: demoSlug,
    body: { name: 'Wholesale', slug: groupSlug, note: '批发客户' },
  });
  check('建分组 201', createGroup.status === 201, createGroup.json);
  const groupId: string = createGroup.json?.id;
  check('分组 customerCount=0', createGroup.json?.customerCount === 0, createGroup.json);

  // slug 非法 → 400
  const badGroup = await req('POST', '/admin/customer-groups', {
    token: ownerToken,
    slug: demoSlug,
    body: { name: 'Bad', slug: 'Has Space!' },
  });
  check('非法 slug → 400', badGroup.status === 400, badGroup.status);

  const listGroups = await req('GET', '/admin/customer-groups', {
    token: ownerToken,
    slug: demoSlug,
  });
  check('分组列表含新建', Array.isArray(listGroups.json) && listGroups.json.some((g: any) => g.id === groupId), listGroups.status);

  // ============================================================
  console.log('=== 2. 买家账号 ===');
  const buyerEmail = `buyer-${stamp}@demo.com`;
  const createBuyer = await req('POST', '/admin/customers', {
    token: ownerToken,
    slug: demoSlug,
    body: { email: buyerEmail, name: 'Buyer One', password: 'buyerpw1', groupId },
  });
  check('建买家 201', createBuyer.status === 201, createBuyer.json);
  const buyerId: string = createBuyer.json?.id;
  check('买家 groupName=Wholesale', createBuyer.json?.groupName === 'Wholesale', createBuyer.json);
  check('返回体不含 password', !('password' in (createBuyer.json ?? {})), Object.keys(createBuyer.json ?? {}));

  // password < 8 → 400
  const shortPw = await req('POST', '/admin/customers', {
    token: ownerToken,
    slug: demoSlug,
    body: { email: `x-${stamp}@demo.com`, password: 'short' },
  });
  check('密码<8 → 400', shortPw.status === 400, shortPw.status);

  const listCustomers = await req('GET', '/admin/customers', {
    token: ownerToken,
    slug: demoSlug,
  });
  check('买家列表不含哈希', Array.isArray(listCustomers.json) && listCustomers.json.every((c: any) => !('password' in c)), listCustomers.status);

  // ============================================================
  console.log('=== 3. 阶梯价 PUT/GET/effective ===');
  const setTiers = await req('PUT', '/admin/price-tiers', {
    token: ownerToken,
    slug: demoSlug,
    body: {
      groupId,
      variantId,
      tiers: [{ minQty: 1, price: '90.00' }, { minQty: 100, price: '70.00' }],
    },
  });
  check('设阶梯 200', setTiers.status === 200, setTiers.json);
  check('阶梯升序 2 档', Array.isArray(setTiers.json?.tiers) && setTiers.json.tiers.length === 2, setTiers.json?.tiers);
  check('basePrice 带出', setTiers.json?.basePrice === '100.00', setTiers.json?.basePrice);

  const getTiers = await req('GET', `/admin/price-tiers?groupId=${groupId}&variantId=${variantId}`, {
    token: ownerToken,
    slug: demoSlug,
  });
  check('GET 阶梯 200', getTiers.status === 200, getTiers.status);
  check('GET 阶梯 sku 带出', !!getTiers.json?.sku, getTiers.json);

  const eff1 = await req('GET', `/admin/price-tiers/effective?variantId=${variantId}&qty=1&groupId=${groupId}`, {
    token: ownerToken,
    slug: demoSlug,
  });
  check('effective qty=1 → 90', eff1.json?.unitPrice === '90.00', eff1.json);

  const eff100 = await req('GET', `/admin/price-tiers/effective?variantId=${variantId}&qty=100&groupId=${groupId}`, {
    token: ownerToken,
    slug: demoSlug,
  });
  check('effective qty=100 → 70', eff100.json?.unitPrice === '70.00', eff100.json);

  // ============================================================
  console.log('=== 4. 买家登录 + me ===');
  const buyerLogin = await req('POST', '/site/customer/login', {
    slug: demoSlug,
    body: { email: buyerEmail, password: 'buyerpw1' },
  });
  check('买家登录 200', buyerLogin.status === 200, buyerLogin.json);
  const buyerToken: string = buyerLogin.json?.token;
  check('登录返回 groupName', buyerLogin.json?.customer?.groupName === 'Wholesale', buyerLogin.json?.customer);

  const me = await req('GET', '/site/customer/me', { token: buyerToken, slug: demoSlug });
  check('me 200', me.status === 200, me.status);
  check('me email 正确', me.json?.email === buyerEmail, me.json);
  check('me groupName 正确', me.json?.groupName === 'Wholesale', me.json);

  // ============================================================
  console.log('=== 5. 门户产品价 ===');
  const portalProducts = await req('GET', '/site/customer/products', { token: buyerToken, slug: demoSlug });
  check('门户产品 200', portalProducts.status === 200, portalProducts.status);
  const portalProd = (portalProducts.json ?? []).find((p: any) => p.productId === productId);
  check('门户含该产品', !!portalProd, portalProducts.json?.length);
  const portalVar = portalProd?.variants?.find((v: any) => v.variantId === variantId);
  check('门户 groupPrice=90', portalVar?.groupPrice === '90.00', portalVar);
  check('门户 tiers 含 2 档', Array.isArray(portalVar?.tiers) && portalVar.tiers.length === 2, portalVar?.tiers);
  check('门户 moq=1', portalVar?.moq === 1, portalVar?.moq);

  // ============================================================
  console.log('=== 6. 创建报价(分组阶梯定价 + MOQ) ===');
  const quote100 = await req('POST', '/site/customer/quotes', {
    token: buyerToken,
    slug: demoSlug,
    body: { items: [{ productId, variantId, qty: 100 }] },
  });
  check('建报价 201', quote100.status === 201, quote100.json);
  check('报价 status=PENDING', quote100.json?.status === 'PENDING', quote100.json?.status);
  check('报价 unitPrice=70', quote100.json?.items?.[0]?.unitPrice === '70.00', quote100.json?.items);
  check('报价 total=7000', quote100.json?.total === '7000.00', quote100.json?.total);
  check('默认 incoterm=FOB', quote100.json?.incoterm === 'FOB', quote100.json?.incoterm);
  const quoteId: string = quote100.json?.id;

  // qty=1 → unitPrice=90
  const quote1 = await req('POST', '/site/customer/quotes', {
    token: buyerToken,
    slug: demoSlug,
    body: { items: [{ productId, variantId, qty: 1 }] },
  });
  check('qty=1 报价 unitPrice=90', quote1.json?.items?.[0]?.unitPrice === '90.00', quote1.json?.items);

  // ---- MOQ 校验:给变体设 MOQ=10 阶梯,再 qty<10 → 400 ----
  console.log('=== 6b. MOQ 强校验 ===');
  await req('PUT', '/admin/price-tiers', {
    token: ownerToken,
    slug: demoSlug,
    body: { groupId, variantId, tiers: [{ minQty: 10, price: '80.00' }, { minQty: 100, price: '70.00' }] },
  });
  const belowMoq = await req('POST', '/site/customer/quotes', {
    token: buyerToken,
    slug: demoSlug,
    body: { items: [{ productId, variantId, qty: 5 }] },
  });
  check('qty<MOQ(10) → 400', belowMoq.status === 400, belowMoq.status);
  // 恢复原阶梯
  await req('PUT', '/admin/price-tiers', {
    token: ownerToken,
    slug: demoSlug,
    body: { groupId, variantId, tiers: [{ minQty: 1, price: '90.00' }, { minQty: 100, price: '70.00' }] },
  });

  // ============================================================
  console.log('=== 7. 查报价 + 复购 ===');
  const listQuotes = await req('GET', '/site/customer/quotes', { token: buyerToken, slug: demoSlug });
  check('报价列表 200', listQuotes.status === 200, listQuotes.status);
  check('列表含自己的报价', Array.isArray(listQuotes.json) && listQuotes.json.some((q: any) => q.id === quoteId), listQuotes.json?.length);

  const getQuote = await req('GET', `/site/customer/quotes/${quoteId}`, { token: buyerToken, slug: demoSlug });
  check('单条报价 200', getQuote.status === 200, getQuote.status);

  const reorder = await req('POST', `/site/customer/quotes/${quoteId}/reorder`, { token: buyerToken, slug: demoSlug });
  check('复购 201', reorder.status === 201, reorder.json);
  check('复购新报价 PENDING', reorder.json?.status === 'PENDING', reorder.json?.status);
  check('复购 id 与原不同', reorder.json?.id && reorder.json.id !== quoteId, reorder.json?.id);
  check('复购按当前阶梯重算 unitPrice=70', reorder.json?.items?.[0]?.unitPrice === '70.00', reorder.json?.items);

  // ============================================================
  console.log('=== 8. 三身份隔离 ===');
  // customer token 访问 /admin/customers → 401/403
  const custHitsAdmin = await req('GET', '/admin/customers', { token: buyerToken, slug: demoSlug });
  check('customer token 访问 /admin/customers → 401/403', custHitsAdmin.status === 401 || custHitsAdmin.status === 403, custHitsAdmin.status);

  // tenant token 访问 /site/customer/quotes → 401/403
  const tenantHitsPortal = await req('GET', '/site/customer/quotes', { token: ownerToken, slug: demoSlug });
  check('tenant token 访问 /site/customer/quotes → 401/403', tenantHitsPortal.status === 401 || tenantHitsPortal.status === 403, tenantHitsPortal.status);

  // 无 token 访问门户 → 401
  const noTokenPortal = await req('GET', '/site/customer/quotes', { slug: demoSlug });
  check('无 token 访问门户 → 401', noTokenPortal.status === 401, noTokenPortal.status);

  // 另一买家不能看本买家报价
  console.log('=== 8b. 跨买家隔离 ===');
  const buyer2Email = `buyer2-${stamp}@demo.com`;
  await req('POST', '/admin/customers', {
    token: ownerToken,
    slug: demoSlug,
    body: { email: buyer2Email, password: 'buyer2pw1', groupId },
  });
  const buyer2Login = await req('POST', '/site/customer/login', {
    slug: demoSlug,
    body: { email: buyer2Email, password: 'buyer2pw1' },
  });
  const buyer2Token: string = buyer2Login.json?.token;
  const buyer2SeesQuote = await req('GET', `/site/customer/quotes/${quoteId}`, { token: buyer2Token, slug: demoSlug });
  check('另一买家看不到本买家报价 → 404', buyer2SeesQuote.status === 404, buyer2SeesQuote.status);

  // ============================================================
  console.log('=== 9. DISABLED 买家登录失败 + 改密自测 ===');
  // 用一次性账号:建 → 停用 → 登录失败
  const disEmail = `disabled-${stamp}@demo.com`;
  const disCreate = await req('POST', '/admin/customers', {
    token: ownerToken,
    slug: demoSlug,
    body: { email: disEmail, password: 'disabledpw1' },
  });
  const disId: string = disCreate.json?.id;
  await req('PATCH', `/admin/customers/${disId}`, {
    token: ownerToken,
    slug: demoSlug,
    body: { status: 'DISABLED' },
  });
  const disLogin = await req('POST', '/site/customer/login', {
    slug: demoSlug,
    body: { email: disEmail, password: 'disabledpw1' },
  });
  check('DISABLED 买家登录失败 → 401', disLogin.status === 401, disLogin.status);

  // 改密自测(一次性账号):重置密码 → 旧密码失败、新密码成功
  const pwEmail = `pwreset-${stamp}@demo.com`;
  const pwCreate = await req('POST', '/admin/customers', {
    token: ownerToken,
    slug: demoSlug,
    body: { email: pwEmail, password: 'oldpassword1' },
  });
  const pwId: string = pwCreate.json?.id;
  await req('PATCH', `/admin/customers/${pwId}`, {
    token: ownerToken,
    slug: demoSlug,
    body: { password: 'newpassword2' },
  });
  const oldPwLogin = await req('POST', '/site/customer/login', {
    slug: demoSlug,
    body: { email: pwEmail, password: 'oldpassword1' },
  });
  check('改密后旧密码登录失败 → 401', oldPwLogin.status === 401, oldPwLogin.status);
  const newPwLogin = await req('POST', '/site/customer/login', {
    slug: demoSlug,
    body: { email: pwEmail, password: 'newpassword2' },
  });
  check('改密后新密码登录成功 → 200', newPwLogin.status === 200, newPwLogin.status);

  // ============================================================
  console.log('=== 10. 删分组保护 ===');
  const delGroupWithMembers = await req('DELETE', `/admin/customer-groups/${groupId}`, {
    token: ownerToken,
    slug: demoSlug,
  });
  check('有成员分组拒删 → 409', delGroupWithMembers.status === 409, delGroupWithMembers.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
