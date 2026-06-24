// 文章/产品富内容 e2e:Post(blocks + coverImage)与 Product(blocks)复用 page 的 sanitizeBlocks。
// 覆盖:
//   - 建带 blocks(含合法/非法 video)+ coverImage 的文章 → 公开读返回清洗后 blocks、coverImage
//   - 非法 video url(evil.com / javascript:)被丢;合法 youtube/vimeo/mp4/uploads 保留
//   - 非法 coverImage(协议非法)被丢
//   - 列表项含 coverImage、不含 blocks(减载荷)
//   - 不传 blocks/coverImage 不回归(保留原值)
//   - 产品带 blocks 同理(公开读返回清洗后 blocks)
// 前提:API 已起在 http://localhost:3001,DB 已 seed,BlogModule/ShopModule/PageModule 已接入。
// 本 sub-agent 不自行启动 :3001,仅保证编译通过。运行(整合后):tsx test/content-blocks.e2e.ts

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

// 一份脏 blocks:含合法 richText、合法 video(youtube)、非法 video(evil.com→url 丢)、
//   非法 video(javascript:→url 丢)、合法 video(直链 mp4)、合法 video(/uploads 本地)。
function dirtyBlocks() {
  return [
    { id: 'rt-1', type: 'richText', props: { markdown: '# 详情\n\n正文' } },
    { id: 'v-yt', type: 'video', props: { url: 'https://www.youtube.com/watch?v=abc123', caption: 'YT' } },
    { id: 'v-evil', type: 'video', props: { url: 'https://evil.com/x.php', caption: '坏源' } },
    { id: 'v-js', type: 'video', props: { url: 'javascript:alert(1)', caption: 'XSS' } },
    { id: 'v-mp4', type: 'video', props: { url: 'https://cdn.example.com/clip.mp4', caption: '直链' } },
    { id: 'v-local', type: 'video', props: { url: '/uploads/intro.mp4' } },
  ];
}

function assertVideoCleanup(label: string, blocks: any[]) {
  const byId = (id: string) => blocks.find((b) => b.id === id);
  check(`${label}: youtube url 保留`, byId('v-yt')?.props?.url === 'https://www.youtube.com/watch?v=abc123', byId('v-yt')?.props);
  check(`${label}: evil.com url 被丢`, byId('v-evil')?.props?.url === undefined, byId('v-evil')?.props);
  check(`${label}: javascript: url 被丢`, byId('v-js')?.props?.url === undefined, byId('v-js')?.props);
  check(`${label}: 直链 mp4 保留`, byId('v-mp4')?.props?.url === 'https://cdn.example.com/clip.mp4', byId('v-mp4')?.props);
  check(`${label}: /uploads 本地保留`, byId('v-local')?.props?.url === '/uploads/intro.mp4', byId('v-local')?.props);
}

async function main() {
  console.log('=== 登录 ===');
  const ownerLogin = await req('POST', '/auth/login', {
    body: { email: 'owner@demo.com', password: 'demo1234' },
  });
  check('owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const token = ownerLogin.json?.token;

  const uniq = Math.random().toString(36).slice(2, 7);

  // ====================================================================
  // 文章:blocks + coverImage
  // ====================================================================
  console.log('\n=== 文章:建带 blocks + coverImage ===');
  const postSlug = `post-blocks-${uniq}`;
  const createdPost = await req('POST', '/admin/posts', {
    token,
    slug: 'demo',
    body: {
      title: '区块文章',
      slug: postSlug,
      content: '回退正文',
      coverImage: 'https://cdn.example.com/cover.png',
      blocks: dirtyBlocks(),
    },
  });
  check('建文章 201', createdPost.status === 201, createdPost.status);
  const postId = createdPost.json?.id;
  check('返回 coverImage', createdPost.json?.coverImage === 'https://cdn.example.com/cover.png', createdPost.json?.coverImage);
  check('返回 blocks 数组', Array.isArray(createdPost.json?.blocks), createdPost.json?.blocks);
  assertVideoCleanup('文章建', createdPost.json?.blocks ?? []);

  console.log('=== 文章:非法 coverImage 被丢 ===');
  const badCover = await req('POST', '/admin/posts', {
    token,
    slug: 'demo',
    body: {
      title: '坏封面',
      slug: `post-badcover-${uniq}`,
      content: '正文',
      coverImage: 'javascript:alert(1)',
      blocks: [],
    },
  });
  check('坏封面建文章 201', badCover.status === 201, badCover.status);
  check('非法 coverImage 被丢(undefined)', badCover.json?.coverImage === undefined, badCover.json?.coverImage);

  console.log('=== 文章:发布 + 公开读 ===');
  const pubPost = await req('PATCH', `/admin/posts/${postId}/status`, {
    token,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  check('发布文章 200', pubPost.status === 200, pubPost.status);

  const detail = await req('GET', `/site/posts/${postSlug}`, { slug: 'demo' });
  check('公开读文章 200', detail.status === 200, detail.status);
  check('公开读含 coverImage', detail.json?.coverImage === 'https://cdn.example.com/cover.png', detail.json?.coverImage);
  check('公开读详情含 blocks', Array.isArray(detail.json?.blocks), detail.json?.blocks);
  assertVideoCleanup('文章公开读', detail.json?.blocks ?? []);

  const list = await req('GET', '/site/posts', { slug: 'demo' });
  check('公开列表 200', list.status === 200, list.status);
  const listItem = (list.json?.items ?? []).find((p: any) => p.slug === postSlug);
  check('列表项存在', !!listItem, list.json?.items?.length);
  check('列表项含 coverImage(缩略)', listItem?.coverImage === 'https://cdn.example.com/cover.png', listItem?.coverImage);
  check('列表项不含 blocks(减载荷)', listItem?.blocks === undefined, listItem?.blocks);

  console.log('=== 文章:不传 blocks/coverImage 不回归 ===');
  const updNo = await req('PATCH', `/admin/posts/${postId}`, {
    token,
    slug: 'demo',
    body: { title: '改标题', slug: postSlug, content: '改后正文' },
  });
  check('不传更新 200', updNo.status === 200, updNo.status);
  check('coverImage 保留', updNo.json?.coverImage === 'https://cdn.example.com/cover.png', updNo.json?.coverImage);
  check('blocks 保留(仍有 6 块)', Array.isArray(updNo.json?.blocks) && updNo.json.blocks.length === 6, updNo.json?.blocks?.length);
  check('content 已更新', updNo.json?.content === '改后正文', updNo.json?.content);

  console.log('=== 文章:不带 blocks 建文章不回归 ===');
  const plainPost = await req('POST', '/admin/posts', {
    token,
    slug: 'demo',
    body: { title: '普通文章', slug: `plain-post-${uniq}`, content: '正文' },
  });
  check('普通文章 201', plainPost.status === 201, plainPost.status);
  check('无 blocks(空数组或 undefined)', plainPost.json?.blocks === undefined || (Array.isArray(plainPost.json?.blocks) && plainPost.json.blocks.length === 0), plainPost.json?.blocks);
  check('无 coverImage(undefined)', plainPost.json?.coverImage === undefined, plainPost.json?.coverImage);

  // ====================================================================
  // 产品:blocks
  // ====================================================================
  console.log('\n=== 产品:建带 blocks ===');
  const prodSlug = `prod-blocks-${uniq}`;
  const createdProd = await req('POST', '/admin/products', {
    token,
    slug: 'demo',
    body: {
      title: '区块产品',
      slug: prodSlug,
      description: '描述',
      blocks: dirtyBlocks(),
      variants: [{ sku: `SKU-${uniq}`, attrs: { color: 'red' }, basePrice: '9.99' }],
    },
  });
  check('建产品 201', createdProd.status === 201, createdProd.status);
  const prodId = createdProd.json?.id;
  check('返回 blocks 数组', Array.isArray(createdProd.json?.blocks), createdProd.json?.blocks);
  assertVideoCleanup('产品建', createdProd.json?.blocks ?? []);

  console.log('=== 产品:发布 + 公开读 ===');
  const pubProd = await req('PATCH', `/admin/products/${prodId}/status`, {
    token,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  check('发布产品 200', pubProd.status === 200, pubProd.status);

  const prodDetail = await req('GET', `/site/products/${prodSlug}`, { slug: 'demo' });
  check('公开读产品 200', prodDetail.status === 200, prodDetail.status);
  check('公开读产品含 blocks', Array.isArray(prodDetail.json?.blocks), prodDetail.json?.blocks);
  assertVideoCleanup('产品公开读', prodDetail.json?.blocks ?? []);

  console.log('=== 产品:不传 blocks 不回归 ===');
  const updProd = await req('PATCH', `/admin/products/${prodId}`, {
    token,
    slug: 'demo',
    body: {
      title: '改产品',
      slug: prodSlug,
      description: '改描述',
      variants: [{ sku: `SKU-${uniq}`, attrs: { color: 'red' }, basePrice: '9.99' }],
    },
  });
  check('不传 blocks 更新产品 200', updProd.status === 200, updProd.status);
  check('产品 blocks 保留(仍有 6 块)', Array.isArray(updProd.json?.blocks) && updProd.json.blocks.length === 6, updProd.json?.blocks?.length);

  console.log('=== 产品:不带 blocks 建产品不回归 ===');
  const plainProd = await req('POST', '/admin/products', {
    token,
    slug: 'demo',
    body: {
      title: '普通产品',
      slug: `plain-prod-${uniq}`,
      variants: [{ sku: `PSKU-${uniq}`, attrs: {}, basePrice: '1.00' }],
    },
  });
  check('普通产品 201', plainProd.status === 201, plainProd.status);
  check('无 blocks(undefined)', plainProd.json?.blocks === undefined, plainProd.json?.blocks);

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
