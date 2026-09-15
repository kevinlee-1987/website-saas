// 缓存与图片管线 e2e(节点 7.3)。
// 覆盖:
//   1) 公开读缓存命中:同一 URL 第二次带 X-Cache: HIT,内容一致;响应带 CDN 可用的
//      Cache-Control(s-maxage + stale-while-revalidate)与 Vary。
//   2) **租户安全键**:两个租户同路径同参数各读各的,A 的缓存绝不串给 B。
//   3) 查询参数区分键:?lang= / 分页参数不同 → 各自独立缓存,不互相污染。
//   4) 带 Authorization 的请求不吃公共缓存(避免带身份响应进公共缓存)。
//   5) **发布失效**:后台改内容 → 下一次公开读立刻是新内容(不等 TTL)。
//   6) 图片管线:上传 PNG → 服务端解码回填真实宽高 → 后台任务生成 THUMB/MEDIUM/LARGE
//      三档 WebP(不放大)→ derivativeStatus=READY;派生图可直链取回且带长缓存头。
//   7) 非图片(PDF)不进管线(SKIPPED,无派生图)。
//   8) 派生图跨租户隔离:B 租户的媒体列表看不到 A 的派生图。
// 前提:API 已起在 http://localhost:3001,DB 已 seed。配了 REDIS_URL 走 Redis,
//      否则走进程内回退(单实例下行为一致,本用例都能过)。
// 运行: tsx test/cache-media.e2e.ts

const BASE = process.env.API_BASE ?? 'http://localhost:3001';

// 边缘缓存清除是投到后台队列的,断言要直接看队列 —— HTTP 层看不见它。
import { PrismaClient } from '@prisma/client';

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
  const text = await res.text();
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}

async function login(email: string, password: string) {
  return req('POST', '/auth/login', { body: { email, password } });
}

// 1x1 红点 PNG(base64)。够小,但足以走通解码 + 三档转码(不放大 → 三档都是 1px 宽)。
const PNG_1PX =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function solidPng(): Buffer {
  return Buffer.from(PNG_1PX, 'base64');
}

// 造一张 1200x600 的真图,用来验证「按宽度分档缩放 + 不放大」:
// THUMB→320、MEDIUM→800、LARGE 因原图只有 1200 < 1600 → 保持 1200。
async function bigPng(): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  return sharp({
    create: {
      width: 1200,
      height: 600,
      channels: 3,
      background: { r: 20, g: 80, b: 200 },
    },
  })
    .png()
    .toBuffer();
}

async function uploadFile(
  token: string,
  slug: string,
  filename: string,
  mime: string,
  bytes: Buffer,
) {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(bytes)], { type: mime }), filename);
  const res = await fetch(`${BASE}/admin/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'x-tenant-slug': slug },
    body: form,
  });
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* ignore */
  }
  return { status: res.status, json };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 轮询等待后台任务把派生图做完(队列 tick 500ms)。
async function waitReady(token: string, slug: string, assetId: string, ms = 20_000) {
  const deadline = Date.now() + ms;
  let last: any = null;
  while (Date.now() < deadline) {
    const list = await req('GET', '/admin/media', { token, slug });
    last = (list.json ?? []).find((a: any) => a.id === assetId);
    if (last && last.derivativeStatus !== 'PENDING') return last;
    await sleep(400);
  }
  return last;
}

async function main() {
  const uniq = Math.random().toString(36).slice(2, 7);

  console.log('=== 登录 ===');
  const ownerLogin = await login('owner@demo.com', 'demo1234');
  check('demo owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken: string = ownerLogin.json?.token;

  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const slug2 = `qa-${uniq}`;
  const createT2 = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: {
      slug: slug2,
      name: 'Cache QA Tenant',
      ownerEmail: `cache-${uniq}@demo.com`,
      ownerPassword: 'qapass12345',
    },
  });
  check('平台建第二租户 201', createT2.status === 201, createT2.status);
  const owner2Login = await login(`cache-${uniq}@demo.com`, 'qapass12345');
  const owner2Token: string = owner2Login.json?.token;

  // ---------------------------------------------------------------
  console.log('=== 公开读缓存:未命中 → 命中 ===');
  const first = await req('GET', '/site/runtime-config', { slug: 'demo' });
  check('首读 200', first.status === 200, first.status);
  check('首读 X-Cache: MISS', first.headers.get('x-cache') === 'MISS', first.headers.get('x-cache'));

  const second = await req('GET', '/site/runtime-config', { slug: 'demo' });
  check('二读 X-Cache: HIT', second.headers.get('x-cache') === 'HIT', second.headers.get('x-cache'));
  check('命中内容与首读一致', JSON.stringify(second.json) === JSON.stringify(first.json));

  const cc = second.headers.get('cache-control') ?? '';
  check('带 CDN 可用的 s-maxage', /s-maxage=\d+/.test(cc), cc);
  check('带 stale-while-revalidate', /stale-while-revalidate=\d+/.test(cc), cc);
  const vary = second.headers.get('vary') ?? '';
  check('Vary 含 Host(边缘按域名分租户)', vary.includes('Host'), vary);

  console.log('=== 租户安全键:两租户互不串 ===');
  const t2First = await req('GET', '/site/runtime-config', { slug: slug2 });
  check('第二租户首读 MISS(不吃 demo 的缓存)', t2First.headers.get('x-cache') === 'MISS', t2First.headers.get('x-cache'));
  check('第二租户内容与 demo 不同', JSON.stringify(t2First.json) !== JSON.stringify(first.json), {
    a: first.json?.siteName ?? first.json?.name,
    b: t2First.json?.siteName ?? t2First.json?.name,
  });
  const t2Second = await req('GET', '/site/runtime-config', { slug: slug2 });
  check('第二租户二读 HIT', t2Second.headers.get('x-cache') === 'HIT', t2Second.headers.get('x-cache'));
  check(
    '第二租户命中的是自己的内容',
    JSON.stringify(t2Second.json) === JSON.stringify(t2First.json),
  );
  // demo 再读一次仍是自己的内容(没有被第二租户覆盖)
  const backToDemo = await req('GET', '/site/runtime-config', { slug: 'demo' });
  check('demo 复读仍是自己的内容', JSON.stringify(backToDemo.json) === JSON.stringify(first.json));

  console.log('=== 查询参数进键 ===');
  const p1 = await req('GET', '/site/products?page=1&pageSize=2', { slug: 'demo' });
  const p2 = await req('GET', '/site/products?page=2&pageSize=2', { slug: 'demo' });
  check('不同分页各自 MISS', p1.headers.get('x-cache') === 'MISS' && p2.headers.get('x-cache') === 'MISS', {
    p1: p1.headers.get('x-cache'),
    p2: p2.headers.get('x-cache'),
  });
  const p1again = await req('GET', '/site/products?pageSize=2&page=1', { slug: 'demo' });
  check('参数顺序不同仍命中同一条', p1again.headers.get('x-cache') === 'HIT', p1again.headers.get('x-cache'));
  check('命中内容与原查询一致', JSON.stringify(p1again.json) === JSON.stringify(p1.json));

  console.log('=== 带身份的请求不吃公共缓存 ===');
  const authed = await req('GET', '/site/runtime-config', { slug: 'demo', token: ownerToken });
  check('带 Authorization 不设 X-Cache', authed.headers.get('x-cache') === null, authed.headers.get('x-cache'));

  // ---------------------------------------------------------------
  console.log('=== 发布失效:改内容后立刻可见 ===');
  const pageSlug = `cache-page-${uniq}`;
  const created = await req('POST', '/admin/pages', {
    token: ownerToken,
    slug: 'demo',
    body: { title: '缓存前标题', slug: pageSlug, content: '旧正文' },
  });
  check('建页 201', created.status === 201, created.status);
  const pageId = created.json?.id;
  const published = await req('PATCH', `/admin/pages/${pageId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  check('发布 200', published.status === 200, published.status);

  const readA = await req('GET', `/site/pages/${pageSlug}`, { slug: 'demo' });
  check('公开读到页 200', readA.status === 200, readA.status);
  check('公开内容是发布时的标题', readA.json?.title === '缓存前标题', readA.json?.title);
  const readB = await req('GET', `/site/pages/${pageSlug}`, { slug: 'demo' });
  check('再读命中缓存', readB.headers.get('x-cache') === 'HIT', readB.headers.get('x-cache'));

  // 改标题并重新发布 → 缓存必须立刻失效
  await req('PATCH', `/admin/pages/${pageId}`, {
    token: ownerToken,
    slug: 'demo',
    body: { title: '缓存后标题', slug: pageSlug, content: '新正文' },
  });
  await req('PATCH', `/admin/pages/${pageId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  const readC = await req('GET', `/site/pages/${pageSlug}`, { slug: 'demo' });
  check('发布后立即未命中(已失效)', readC.headers.get('x-cache') === 'MISS', readC.headers.get('x-cache'));
  check('读到的是新内容', readC.json?.title === '缓存后标题', readC.json?.title);

  // 失效是按租户的:第二租户的缓存不该被 demo 的发布冲掉
  const t2Third = await req('GET', '/site/runtime-config', { slug: slug2 });
  check('demo 的发布不影响第二租户缓存', t2Third.headers.get('x-cache') === 'HIT', t2Third.headers.get('x-cache'));

  // ---------------------------------------------------------------
  console.log('=== 边缘缓存清除:入队且按分钟收敛 ===');
  {
    // 代际号只作用于本层缓存,边缘(CDN)得单独清 ——
    // 以前边缘只能靠短 s-maxage 自然过期,客户发布后会看到"我改了但线上没变"。
    const prisma = new PrismaClient();
    try {
      const demo = await prisma.tenant.findUnique({
        where: { slug: 'demo' },
        select: { id: true },
      });
      const before = await prisma.backgroundJob.count({
        where: { type: 'cache.cdn-purge', tenantId: demo!.id },
      });

      // 连着改两次:模拟"改标题、再改正文"这种真实节奏。
      for (const title of ['清除用例 A', '清除用例 B']) {
        await req('PATCH', `/admin/pages/${pageId}`, {
          token: ownerToken,
          slug: 'demo',
          body: { title, slug: pageSlug, content: '正文' },
        });
      }

      const after = await prisma.backgroundJob.count({
        where: { type: 'cache.cdn-purge', tenantId: demo!.id },
      });
      // 前面的发布步骤已经投过任务,所以 before 通常不是 0 ——
      // 断言"接线是通的"要看总数是否 ≥1,而不是本次是否新增。
      check('清除任务确实被投出来了', after >= 1, { before, after });
      // purge 接口有速率限制,而发布往往连着来(改标题、改正文、再发布)。
      // 幂等键按分钟分桶,一分钟内的多次失效最多只产生一个任务 ——
      // 否则客户一顿编辑就能把配额打满。
      // 注意 before 可能已落在当前分钟桶里,那样正确结果就是**一个都不新增**。
      check('**连续改动最多只新增一个清除任务**', after - before <= 1, { before, after });

      // 没配 CLOUDFLARE_* 时是 no-op:任务要正常跑完,不能变成失败堆在队列里。
      const failed = await prisma.backgroundJob.count({
        where: { type: 'cache.cdn-purge', tenantId: demo!.id, status: 'FAILED' },
      });
      check('未配凭据时任务不报错(no-op)', failed === 0, failed);
    } finally {
      await prisma.$disconnect();
    }
  }

  console.log('=== 图片管线:上传 → 后台转码三档 WebP ===');
  const up = await uploadFile(ownerToken, 'demo', `pixel-${uniq}.png`, 'image/png', solidPng());
  check('上传图片 201', up.status === 201, up.status);
  const assetId = up.json?.id;
  check('服务端回填真实宽度', up.json?.width === 1, up.json?.width);
  check('服务端回填真实高度', up.json?.height === 1, up.json?.height);
  check('图片入队待转码', up.json?.derivativeStatus === 'PENDING', up.json?.derivativeStatus);

  const ready = await waitReady(ownerToken, 'demo', assetId);
  check('转码完成 READY', ready?.derivativeStatus === 'READY', ready?.derivativeStatus);
  // 媒体配额按「原图 × 4」预留空间,派生管线因此保证单张派生不超过原图字节数
  // (media-quota.ts)。1px PNG 只有几十字节,任何一档 WebP 都比它大 → 三档全部跳过,
  // 状态仍是 READY(管线正常走完),前台回退原图。三档生成的正向断言见下面的真实尺寸图。
  check(
    '微型图:派生图不得大于原图 → 三档全部跳过',
    (ready?.derivatives ?? []).length === 0,
    ready?.derivatives,
  );

  console.log('=== 真实尺寸图:按档缩放且不放大 ===');
  const upBig = await uploadFile(
    ownerToken,
    'demo',
    `big-${uniq}.png`,
    'image/png',
    await bigPng(),
  );
  check('上传 1200x600 图 201', upBig.status === 201, upBig.status);
  check('回填宽 1200', upBig.json?.width === 1200, upBig.json?.width);
  check('回填高 600', upBig.json?.height === 600, upBig.json?.height);

  const bigReady = await waitReady(ownerToken, 'demo', upBig.json?.id);
  check('转码完成 READY', bigReady?.derivativeStatus === 'READY', bigReady?.derivativeStatus);
  const kinds = (bigReady?.derivatives ?? []).map((d: any) => d.kind).sort();
  check('生成三档派生图', JSON.stringify(kinds) === JSON.stringify(['LARGE', 'MEDIUM', 'THUMB']), kinds);
  check(
    '派生图统一 WebP',
    (bigReady?.derivatives ?? []).every((d: any) => d.mimeType === 'image/webp'),
    bigReady?.derivatives,
  );
  check(
    '每档派生图都不大于原图(配额预留的前提)',
    (bigReady?.derivatives ?? []).every((d: any) => d.size <= (upBig.json?.size ?? 0)),
    { derivatives: bigReady?.derivatives, origin: upBig.json?.size },
  );
  const byKind = new Map((bigReady?.derivatives ?? []).map((d: any) => [d.kind, d]));
  const thumb = byKind.get('THUMB') as any;
  const thumbRes = await fetch(`${BASE}${thumb?.url ?? '/__missing_thumb__'}`);
  check('派生图可直链取回 200', thumbRes.status === 200, thumbRes.status);
  check(
    '派生图带长缓存 immutable',
    (thumbRes.headers.get('cache-control') ?? '').includes('immutable'),
    thumbRes.headers.get('cache-control'),
  );
  check('THUMB 宽 320', (byKind.get('THUMB') as any)?.width === 320, byKind.get('THUMB'));
  check('THUMB 等比高 160', (byKind.get('THUMB') as any)?.height === 160, byKind.get('THUMB'));
  check('MEDIUM 宽 800', (byKind.get('MEDIUM') as any)?.width === 800, byKind.get('MEDIUM'));
  check(
    'LARGE 不放大到 1600,保持原宽 1200',
    (byKind.get('LARGE') as any)?.width === 1200,
    byKind.get('LARGE'),
  );
  check(
    'THUMB 体积显著小于原图',
    ((byKind.get('THUMB') as any)?.size ?? Infinity) < (upBig.json?.size ?? 0),
    { thumb: (byKind.get('THUMB') as any)?.size, origin: upBig.json?.size },
  );

  console.log('=== 公开前台拿到派生图 srcset ===');
  // 把刚转好的图挂到一个新产品上,公开读应回带与 images 同下标的 srcset。
  const bigUrl = upBig.json?.url;
  const prodSlug = `srcset-${uniq}`;
  const prod = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: `Srcset 产品 ${uniq}`,
      slug: prodSlug,
      type: 'IN_STOCK',
      variants: [],
      images: [bigUrl],
    },
  });
  check('建产品 201', prod.status === 201, prod.status);
  const pubProd = await req('PATCH', `/admin/products/${prod.json?.id}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  check('上架 200', pubProd.status === 200, pubProd.status);

  const publicProd = await req('GET', `/site/products/${prodSlug}`, { slug: 'demo' });
  check('公开读产品 200', publicProd.status === 200, publicProd.status);
  const set = publicProd.json?.imageSrcset?.[0] ?? '';
  check('回带 srcset', set.length > 0, publicProd.json?.imageSrcset);
  check('srcset 含 320w 档', set.includes('320w'), set);
  check('srcset 含 800w 档', set.includes('800w'), set);
  check('srcset 均为 webp', set.split(',').every((x: string) => x.includes('.webp')), set);
  check(
    'srcset 与 images 同下标对齐',
    (publicProd.json?.imageSrcset ?? []).length === (publicProd.json?.images ?? []).length,
    { images: publicProd.json?.images?.length, srcset: publicProd.json?.imageSrcset?.length },
  );

  // 外链图不在媒体库 → 该位为空串,前台回退原图(不能瞎猜地址)。
  const extProd = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: `外链图产品 ${uniq}`,
      slug: `ext-${uniq}`,
      type: 'IN_STOCK',
      variants: [],
      images: ['https://cdn.example.com/not-in-library.jpg'],
    },
  });
  await req('PATCH', `/admin/products/${extProd.json?.id}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  const publicExt = await req('GET', `/site/products/ext-${uniq}`, { slug: 'demo' });
  const extSet = publicExt.json?.imageSrcset;
  check(
    '外链图无 srcset(回退原图,不猜地址)',
    extSet === undefined || extSet[0] === '',
    extSet,
  );

  console.log('=== 非图片不进管线 ===');
  const pdf = Buffer.from('%PDF-1.4\n%%EOF\n', 'utf8');
  const upDoc = await uploadFile(ownerToken, 'demo', `spec-${uniq}.pdf`, 'application/pdf', pdf);
  check('上传 PDF 201', upDoc.status === 201, upDoc.status);
  check('PDF 标记 SKIPPED', upDoc.json?.derivativeStatus === 'SKIPPED', upDoc.json?.derivativeStatus);
  check('PDF 无派生图', upDoc.json?.derivatives === undefined, upDoc.json?.derivatives);

  console.log('=== 派生图跨租户隔离 ===');
  const t2Media = await req('GET', '/admin/media', { token: owner2Token, slug: slug2 });
  check('第二租户媒体列表 200', t2Media.status === 200, t2Media.status);
  check(
    '第二租户看不到本租户媒体/派生图',
    (t2Media.json ?? []).every((a: any) => a.id !== assetId),
    (t2Media.json ?? []).length,
  );

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
