// 公开站点前台读 e2e:建产品 → 上架 → GET /site/products 能查到 →
// GET /site/products/:slug 详情正确 → DRAFT 不出现在列表且详情 404 →
// GET /site/categories → 跨租户隔离(slug2 看不到 demo 产品)。
// 公开端点不带 token,带 x-tenant-slug。
// 前提:API 已起在 http://localhost:3001,ShopModule 已接入,DB 已 seed。
// 注意:Sub-agent B 不自行启动 :3001,整合运行由 Commander 收口时执行。
// 运行: tsx test/site-shop.e2e.ts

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

  // 第二租户(跨租户隔离测试)
  const slug2 = 'qa-' + Math.random().toString(36).slice(2, 7);
  const createT2 = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: {
      slug: slug2,
      name: 'QA Site Tenant',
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

  console.log('=== 准备:建分类 + 建产品(demo) ===');
  const cat = await req('POST', '/admin/categories', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'Site Cat', slug: `site-cat-${uniq}` },
  });
  check('建分类 201', cat.status === 201, cat.status);
  const catSlug = `site-cat-${uniq}`;

  const prodSlug = `site-widget-${uniq}`;
  const prod = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Site Widget',
      slug: prodSlug,
      description: 'public widget',
      categoryId: cat.json?.id,
      moq: 50,
      leadTime: '20 days',
      variants: [
        { sku: `STW-${uniq}`, attrs: { color: 'red' }, basePrice: '9.90' },
      ],
    },
  });
  check('建产品 201', prod.status === 201, prod.status);
  const prodId = prod.json?.id;

  // 第二个产品保持 DRAFT(不上架)
  const draftSlug = `site-draft-${uniq}`;
  const draft = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Site Draft',
      slug: draftSlug,
      variants: [{ sku: `DFT-${uniq}`, attrs: { color: 'x' }, basePrice: '1.00' }],
    },
  });
  check('建 DRAFT 产品 201', draft.status === 201, draft.status);
  const draftId = draft.json?.id;

  console.log('=== 产品图片清洗:建带 images 的产品 ===');
  // 合法:站内 /uploads + http(s) 外链;非法:javascript:、data:、空串、非字符串 → 丢弃。
  const imgSlug = `site-img-${uniq}`;
  const imgProd = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Site Img',
      slug: imgSlug,
      images: [
        '/uploads/a.png',
        'https://cdn.example.com/b.jpg',
        'http://cdn.example.com/c.jpg',
        'javascript:alert(1)', // 非法协议 → 丢
        'data:image/png;base64,xxx', // 非法协议 → 丢
        '  ', // 空白 → 丢
        '/uploads/a.png', // 重复 → 去重
        123, // 非字符串 → 丢(DTO each:string 会拦,但清洗也兜底)
      ],
      variants: [{ sku: `IMG-${uniq}`, attrs: { color: 'g' }, basePrice: '2.00' }],
    },
  });
  check('建带 images 产品 201', imgProd.status === 201, imgProd.status);
  const imgProdId = imgProd.json?.id;
  const cleanedImgs = imgProd.json?.images;
  check(
    'create 返回清洗后 images(3 张合法 + 去重)',
    Array.isArray(cleanedImgs) &&
      cleanedImgs.length === 3 &&
      cleanedImgs[0] === '/uploads/a.png' &&
      cleanedImgs.includes('https://cdn.example.com/b.jpg') &&
      cleanedImgs.includes('http://cdn.example.com/c.jpg'),
    cleanedImgs,
  );
  check(
    '非法协议 url 被丢弃',
    Array.isArray(cleanedImgs) &&
      !cleanedImgs.some((u: string) => u.startsWith('javascript:') || u.startsWith('data:')),
    cleanedImgs,
  );

  // admin 详情读出也带 images(读出再过白名单)
  const imgAdminGet = await req('GET', `/admin/products/${imgProdId}`, {
    token: ownerToken,
    slug: 'demo',
  });
  check(
    'admin 详情返回 images',
    Array.isArray(imgAdminGet.json?.images) && imgAdminGet.json.images.length === 3,
    imgAdminGet.json?.images,
  );

  // update 不传 images → 不回归(保留原 images)
  const imgUpdate = await req('PATCH', `/admin/products/${imgProdId}`, {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Site Img v2',
      slug: imgSlug,
      variants: [{ sku: `IMG-${uniq}`, attrs: { color: 'g' }, basePrice: '2.00' }],
    },
  });
  check('update 不传 images 200', imgUpdate.status === 200, imgUpdate.status);
  check(
    'update 不传 images → 保留原值(不回归)',
    Array.isArray(imgUpdate.json?.images) && imgUpdate.json.images.length === 3,
    imgUpdate.json?.images,
  );

  // update 传 images → 覆盖
  const imgUpdate2 = await req('PATCH', `/admin/products/${imgProdId}`, {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Site Img v3',
      slug: imgSlug,
      images: ['/uploads/only.png'],
      variants: [{ sku: `IMG-${uniq}`, attrs: { color: 'g' }, basePrice: '2.00' }],
    },
  });
  check(
    'update 传 images → 覆盖为新值',
    Array.isArray(imgUpdate2.json?.images) &&
      imgUpdate2.json.images.length === 1 &&
      imgUpdate2.json.images[0] === '/uploads/only.png',
    imgUpdate2.json?.images,
  );

  // 上架 img 产品,验证公开读返回清洗后的 images
  await req('PATCH', `/admin/products/${imgProdId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  const imgPublic = await req('GET', `/site/products/${imgSlug}`, { slug: 'demo' });
  check(
    '公开详情返回清洗后 images',
    Array.isArray(imgPublic.json?.images) &&
      imgPublic.json.images.length === 1 &&
      imgPublic.json.images[0] === '/uploads/only.png',
    imgPublic.json?.images,
  );

  console.log('=== 上架第一个产品 ===');
  const pub = await req('PATCH', `/admin/products/${prodId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  check('上架 200', pub.status === 200, pub.status);

  console.log('=== GET /site/products(公开,带 slug) ===');
  const list = await req('GET', '/site/products', { slug: 'demo' });
  check('公开列产品 200', list.status === 200, list.status);
  check('返回 PublicList 形状', typeof list.json?.total === 'number' && Array.isArray(list.json?.items), list.json);
  check('page 默认 1', list.json?.page === 1, list.json?.page);
  check('pageSize 默认 24', list.json?.pageSize === 24, list.json?.pageSize);
  check(
    '已上架产品出现在列表',
    Array.isArray(list.json?.items) && list.json.items.some((p: any) => p.id === prodId),
    list.json?.items,
  );
  check(
    'DRAFT 产品不出现在列表',
    Array.isArray(list.json?.items) && !list.json.items.some((p: any) => p.id === draftId),
    list.json?.items,
  );

  console.log('=== 分页钳制 ===');
  const clamp = await req('GET', '/site/products?page=0&pageSize=999', { slug: 'demo' });
  check('page=0 钳到 1', clamp.json?.page === 1, clamp.json?.page);
  check('pageSize=999 钳到 48', clamp.json?.pageSize === 48, clamp.json?.pageSize);

  console.log('=== 按 category slug 过滤 ===');
  const byCat = await req('GET', `/site/products?category=${catSlug}`, { slug: 'demo' });
  check('按分类过滤 200', byCat.status === 200, byCat.status);
  check(
    '过滤后含目标产品',
    Array.isArray(byCat.json?.items) && byCat.json.items.some((p: any) => p.id === prodId),
    byCat.json?.items,
  );

  // 不存在的分类 slug → 空列表(不报错)
  const badCat = await req('GET', '/site/products?category=nope-xyz', { slug: 'demo' });
  check('未知分类返回空列表 200', badCat.status === 200 && badCat.json?.total === 0, badCat.json);

  console.log('=== GET /site/products/:slug 详情 ===');
  const detail = await req('GET', `/site/products/${prodSlug}`, { slug: 'demo' });
  check('详情 200', detail.status === 200, detail.status);
  check('详情 slug 正确', detail.json?.slug === prodSlug, detail.json?.slug);
  check('详情 status PUBLISHED', detail.json?.status === 'PUBLISHED', detail.json?.status);
  check('详情含变体', Array.isArray(detail.json?.variants) && detail.json.variants.length === 1, detail.json?.variants);
  // 不传 images 建的产品:读出不报错,images 缺省(undefined / 不外泄)。
  check('无 images 产品详情不回归(images 缺省)', detail.json?.images === undefined, detail.json?.images);

  // DRAFT 详情 → 404
  const draftDetail = await req('GET', `/site/products/${draftSlug}`, { slug: 'demo' });
  check('DRAFT 产品详情 404', draftDetail.status === 404, draftDetail.status);

  // 不存在 slug → 404
  const missDetail = await req('GET', `/site/products/does-not-exist-${uniq}`, { slug: 'demo' });
  check('不存在产品详情 404', missDetail.status === 404, missDetail.status);

  console.log('=== GET /site/categories ===');
  const cats = await req('GET', '/site/categories', { slug: 'demo' });
  check('公开列分类 200', cats.status === 200, cats.status);
  check(
    '分类含目标分类',
    Array.isArray(cats.json) && cats.json.some((c: any) => c.slug === catSlug),
    cats.json,
  );

  console.log('=== 多语言:存 en 译文 ===');
  const setTr = await req('PATCH', `/admin/products/${prodId}/translations`, {
    token: ownerToken,
    slug: 'demo',
    body: { locale: 'en', fields: { title: 'EN Widget', description: 'english desc' } },
  });
  check('存 en 译文 200', setTr.status === 200, setTr.status);
  check(
    '返回含 translations.en.title',
    setTr.json?.translations?.en?.title === 'EN Widget',
    setTr.json?.translations,
  );

  // 非白名单键被忽略;非 BCP-47 locale → 400
  const setTrBadLocale = await req('PATCH', `/admin/products/${prodId}/translations`, {
    token: ownerToken,
    slug: 'demo',
    body: { locale: 'EN_US!', fields: { title: 'x' } },
  });
  check('非法 locale 被拒(400)', setTrBadLocale.status === 400, setTrBadLocale.status);

  const setTrIgnore = await req('PATCH', `/admin/products/${prodId}/translations`, {
    token: ownerToken,
    slug: 'demo',
    body: { locale: 'ja', fields: { title: 'JA Widget', evilKey: 'dropme' } },
  });
  check('非白名单键被忽略', setTrIgnore.json?.translations?.ja?.evilKey === undefined, setTrIgnore.json?.translations?.ja);
  check('多语言覆盖式保留 en', setTrIgnore.json?.translations?.en?.title === 'EN Widget', setTrIgnore.json?.translations);

  const republishTranslation = await req('PATCH', `/admin/products/${prodId}/status`, {
    token: ownerToken, slug: 'demo', body: { status: 'PUBLISHED' },
  });
  check('译文重新发布后才进入公开快照', republishTranslation.status === 200, republishTranslation.status);

  console.log('=== 多语言:公开读按 lang 叠加 ===');
  // 列表 ?lang=en → title 被 en 译文覆盖
  const listEn = await req('GET', '/site/products?lang=en', { slug: 'demo' });
  const itemEn = listEn.json?.items?.find((p: any) => p.id === prodId);
  check('列表 ?lang=en 标题用译文', itemEn?.title === 'EN Widget', itemEn?.title);
  check('列表 ?lang=en 描述用译文', itemEn?.description === 'english desc', itemEn?.description);

  // 详情 ?lang=en → 覆盖
  const detailEn = await req('GET', `/site/products/${prodSlug}?lang=en`, { slug: 'demo' });
  check('详情 ?lang=en 标题用译文', detailEn.json?.title === 'EN Widget', detailEn.json?.title);
  check('详情 ?lang=en slug 不变', detailEn.json?.slug === prodSlug, detailEn.json?.slug);

  // 不带 lang → 原文
  const detailBase = await req('GET', `/site/products/${prodSlug}`, { slug: 'demo' });
  check('不带 lang 返回原文标题', detailBase.json?.title === 'Site Widget', detailBase.json?.title);
  check('不带 lang 返回原文描述', detailBase.json?.description === 'public widget', detailBase.json?.description);

  // 无该语言译文 → 回退原文
  const detailFr = await req('GET', `/site/products/${prodSlug}?lang=fr`, { slug: 'demo' });
  check('无 fr 译文回退原文', detailFr.json?.title === 'Site Widget', detailFr.json?.title);

  console.log('=== 多语言:跨租户隔离 ===');
  // t2 owner 用自己 slug 对 demo 产品存译文 → 404(租户隔离:产品不属于 slug2)
  const t2SetTr = await req('PATCH', `/admin/products/${prodId}/translations`, {
    token: t2Token,
    slug: slug2,
    body: { locale: 'en', fields: { title: 'hack' } },
  });
  check('跨租户存译文 404', t2SetTr.status === 404, t2SetTr.status);

  console.log('=== 无 slug → 403 ===');
  const noSlug = await req('GET', '/site/products');
  check('无 slug 公开列产品被拒(403)', noSlug.status === 403, noSlug.status);

  console.log('=== 跨租户隔离(slug2 看不到 demo 产品) ===');
  const t2List = await req('GET', '/site/products', { slug: slug2 });
  check('t2 公开列产品 200', t2List.status === 200, t2List.status);
  check(
    't2 列表看不到 demo 产品',
    Array.isArray(t2List.json?.items) && !t2List.json.items.some((p: any) => p.id === prodId),
    t2List.json?.items,
  );

  // t2 按 demo 的产品 slug 取详情 → 404(租户隔离)
  const t2Detail = await req('GET', `/site/products/${prodSlug}`, { slug: slug2 });
  check('t2 跨租户取 demo 产品详情 404', t2Detail.status === 404, t2Detail.status);

  // t2 看不到 demo 分类
  const t2Cats = await req('GET', '/site/categories', { slug: slug2 });
  check(
    't2 列分类看不到 demo 分类',
    Array.isArray(t2Cats.json) && !t2Cats.json.some((c: any) => c.slug === catSlug),
    t2Cats.json,
  );

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
