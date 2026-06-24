// 页面区块 e2e:建带 blocks 的页面 → 发布 → 公开 GET 返回清洗后的 blocks。
// 覆盖清洗规则:非法 type 整块丢、超 50 截断、url/image 非法字段丢、超长截断、
//   未知字段键丢、number 钳上限/负数钳 0、select 越界回退、list 超 max 截断、id 缺失补。
// 前提:API 已起在 http://localhost:3001,PageModule 已接入 app.module,DB 已 seed。
// 注意:Sub-agent D 不自行启动 :3001,整合运行由 Commander 收口时执行。
// 运行: tsx test/page-blocks.e2e.ts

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

  const uniq = Math.random().toString(36).slice(2, 7);
  const slug = `page-blocks-${uniq}`;

  // 构造一份"脏" blocks:含合法块、非法 type、超长文本、非法 url、未知字段键、
  // number 越界、select 越界、list 超 max、id 缺失,再加一坨块把总数顶过 50。
  const validBlocks = [
    // 0: hero —— id 缺失(应补)、heading 超长(200 截断)、ctaUrl 非法(丢)、bgImage 合法
    {
      type: 'hero',
      props: {
        heading: 'H'.repeat(300),
        subheading: '副标题',
        ctaLabel: '点我',
        ctaUrl: 'javascript:alert(1)', // 非法协议 → 丢字段
        bgImage: 'https://cdn.example.com/a.png',
        evilKey: '<script>alert(1)</script>', // 未知键 → 丢
      },
    },
    // 1: richText —— markdown 原样存(限长内)
    {
      id: 'rt-1',
      type: 'richText',
      props: { markdown: '# 标题\n\n正文 **加粗**' },
    },
    // 2: productGrid —— limit 越界(>24 钳 24),categorySlug 合法
    {
      id: 'pg-1',
      type: 'productGrid',
      props: { heading: '产品', categorySlug: 'shoes', limit: 999 },
    },
    // 3: imageText —— imageSide select 越界(回退 left),image 站内路径合法
    {
      id: 'it-1',
      type: 'imageText',
      props: {
        image: '/uploads/x.jpg',
        heading: '图文',
        body: '正文',
        imageSide: 'center', // 不在 options → 回退第一个 left
      },
    },
    // 4: features —— list 超 max(12)截断,每项白名单字段
    {
      id: 'ft-1',
      type: 'features',
      props: {
        heading: '特性',
        items: Array.from({ length: 20 }, (_, i) => ({
          title: `T${i}`,
          desc: 'd',
          junk: 'x', // 子项未知键 → 丢
        })),
      },
    },
    // 5: gallery —— images list,合法 url 保留,非法项内字段丢
    {
      id: 'gl-1',
      type: 'gallery',
      props: {
        images: [
          { url: 'https://cdn.example.com/1.png' },
          { url: 'ftp://bad/2.png' }, // 非法协议 → url 字段丢(变空对象项)
          { url: '/local/3.png' },
        ],
      },
    },
    // 6: 非法 type → 整块丢
    { id: 'bad-1', type: 'totallyUnknownBlock', props: { x: 1 } },
  ];
  // 顶过 50:再塞 60 个合法 cta 块,总数 67 → 应截到 50
  const filler = Array.from({ length: 60 }, (_, i) => ({
    id: `cta-${i}`,
    type: 'cta',
    props: { heading: `C${i}` },
  }));
  const dirtyBlocks = [...validBlocks, ...filler];

  console.log('=== 建带 blocks 的页面 ===');
  const created = await req('POST', '/admin/pages', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: '区块页',
      slug,
      content: '回退正文',
      blocks: dirtyBlocks,
    },
  });
  check('建页面 201', created.status === 201, created.status);
  const pageId = created.json?.id;
  const cblocks: any[] = created.json?.blocks ?? [];
  check('返回 blocks 为数组', Array.isArray(cblocks), created.json?.blocks);
  check('超 50 截断(<=50)', cblocks.length <= 50, cblocks.length);

  // 非法 type 整块被丢:不应有 totallyUnknownBlock
  check(
    '非法 type 整块被丢',
    !cblocks.some((b) => b.type === 'totallyUnknownBlock'),
    cblocks.map((b) => b.type).slice(0, 8),
  );

  const hero = cblocks.find((b) => b.type === 'hero');
  check('hero 块存在', !!hero, cblocks);
  check('id 缺失被补', typeof hero?.id === 'string' && hero.id.length > 0, hero?.id);
  check('heading 超长截断到 200', hero?.props?.heading?.length === 200, hero?.props?.heading?.length);
  check('非法 ctaUrl 字段被丢', hero?.props?.ctaUrl === undefined, hero?.props?.ctaUrl);
  check('合法 bgImage 保留', hero?.props?.bgImage === 'https://cdn.example.com/a.png', hero?.props?.bgImage);
  check('未知键 evilKey 被丢', hero?.props?.evilKey === undefined, hero?.props);

  const rt = cblocks.find((b) => b.type === 'richText');
  check('markdown 原样存', rt?.props?.markdown === '# 标题\n\n正文 **加粗**', rt?.props?.markdown);

  const pg = cblocks.find((b) => b.type === 'productGrid');
  check('number 越界钳到 max 24', pg?.props?.limit === 24, pg?.props?.limit);

  const it = cblocks.find((b) => b.type === 'imageText');
  check('select 越界回退第一个 left', it?.props?.imageSide === 'left', it?.props?.imageSide);
  check('站内 image 路径保留', it?.props?.image === '/uploads/x.jpg', it?.props?.image);

  const ft = cblocks.find((b) => b.type === 'features');
  check('list 超 max 截断到 12', Array.isArray(ft?.props?.items) && ft.props.items.length === 12, ft?.props?.items?.length);
  check('list 子项未知键被丢', ft?.props?.items?.[0]?.junk === undefined, ft?.props?.items?.[0]);

  const gl = cblocks.find((b) => b.type === 'gallery');
  check('gallery 合法 url 保留', gl?.props?.images?.[0]?.url === 'https://cdn.example.com/1.png', gl?.props?.images);
  check('gallery 非法协议 url 字段被丢', gl?.props?.images?.[1]?.url === undefined, gl?.props?.images?.[1]);

  console.log('=== 发布 + 公开读 ===');
  const pub1 = await req('PATCH', `/admin/pages/${pageId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  check('发布 200', pub1.status === 200, pub1.status);

  const pub = await req('GET', `/site/pages/${slug}`, { slug: 'demo' });
  check('公开读 200', pub.status === 200, pub.status);
  check('公开读返回 blocks 数组', Array.isArray(pub.json?.blocks), pub.json?.blocks);
  check('公开读 blocks <=50', (pub.json?.blocks?.length ?? 99) <= 50, pub.json?.blocks?.length);
  check(
    '公开读无非法 type',
    !(pub.json?.blocks ?? []).some((b: any) => b.type === 'totallyUnknownBlock'),
    (pub.json?.blocks ?? []).map((b: any) => b.type).slice(0, 8),
  );

  console.log('=== 更新:blocks 覆盖 ===');
  const upd = await req('PATCH', `/admin/pages/${pageId}`, {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: '区块页',
      slug,
      content: '回退正文',
      blocks: [{ id: 'only', type: 'cta', props: { heading: '唯一块' } }],
    },
  });
  check('更新 200', upd.status === 200, upd.status);
  check('blocks 覆盖为 1 块', Array.isArray(upd.json?.blocks) && upd.json.blocks.length === 1, upd.json?.blocks?.length);

  console.log('=== 不传 blocks:不回归(保持原值) ===');
  const updNoBlocks = await req('PATCH', `/admin/pages/${pageId}`, {
    token: ownerToken,
    slug: 'demo',
    body: { title: '区块页改', slug, content: '改后正文' },
  });
  check('不传 blocks 更新 200', updNoBlocks.status === 200, updNoBlocks.status);
  check('不传 blocks 时原 blocks 保留', Array.isArray(updNoBlocks.json?.blocks) && updNoBlocks.json.blocks.length === 1, updNoBlocks.json?.blocks?.length);
  check('content 正常更新', updNoBlocks.json?.content === '改后正文', updNoBlocks.json?.content);

  console.log('=== 现有流程不回归:不带 blocks 建页 ===');
  const plainSlug = `plain-${uniq}`;
  const plain = await req('POST', '/admin/pages', {
    token: ownerToken,
    slug: 'demo',
    body: { title: '普通页', slug: plainSlug, content: '正文' },
  });
  check('普通页建成 201', plain.status === 201, plain.status);
  check('无 blocks 字段(undefined)', plain.json?.blocks === undefined, plain.json?.blocks);

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
