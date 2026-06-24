// 自测脚本:验收「文章作者 + 产品规格表/文档 + media PDF 放行」三块。
// 覆盖:
//   1) 文章带 author → 建文章/PATCH 写入 → 公开读 /site/posts/:slug 返回 author;不传 author 不回归。
//   2) 产品带 specs(超长截断/空 label 丢行)+ documents(非法 url 丢、name 兜底)→ 上架 →
//      公开读 /site/products/:slug 清洗后返回;不传不回归。
//   3) media:传 PDF 成功、传非法类型(SVG / text)被拒;/uploads PDF 静态响应带 attachment+nosniff。
// 前提:API 已起在 http://localhost:3001,DB 已 seed。
// 运行: tsx test/author-specs-docs.e2e.ts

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

  // ===================================================================
  console.log('=== 1) 文章作者 author ===');
  const postSlug = `author-${uniq}`;
  const post = await req('POST', '/admin/posts', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Authored Post ' + uniq,
      slug: postSlug,
      content: 'body',
      author: '  Kevin Lee  ', // 带空白,期望 trim
    },
  });
  check('建带 author 文章 201', post.status === 201, post.status);
  check('author trim 后回写', post.json?.author === 'Kevin Lee', post.json?.author);
  const postId = post.json?.id;

  // 不传 author 的文章 → author 应为 undefined(不回归)
  const postNoAuthor = await req('POST', '/admin/posts', {
    token: ownerToken,
    slug: 'demo',
    body: { title: 'No Author ' + uniq, slug: `noauthor-${uniq}`, content: 'b' },
  });
  check('不传 author → undefined(不回归)', postNoAuthor.json?.author === undefined, postNoAuthor.json?.author);

  // PATCH 改 author(不传其它新增字段不应回归)
  const patched = await req('PATCH', `/admin/posts/${postId}`, {
    token: ownerToken,
    slug: 'demo',
    body: { title: 'Authored v2 ' + uniq, slug: postSlug, content: 'b2', author: 'Jane' },
  });
  check('PATCH 改 author 200', patched.status === 200, patched.status);
  check('PATCH 后 author=Jane', patched.json?.author === 'Jane', patched.json?.author);

  // 发布 → 公开读返回 author
  const pub = await req('PATCH', `/admin/posts/${postId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  check('文章发布 200', pub.status === 200, pub.status);
  const pubDetail = await req('GET', `/site/posts/${postSlug}`, { slug: 'demo' });
  check('公开读文章 200', pubDetail.status === 200, pubDetail.status);
  check('公开读返回 author=Jane', pubDetail.json?.author === 'Jane', pubDetail.json?.author);

  // author 超长(>120)→ DTO 400
  const longAuthor = await req('POST', '/admin/posts', {
    token: ownerToken,
    slug: 'demo',
    body: { title: 't', slug: `la-${uniq}`, content: 'b', author: 'A'.repeat(121) },
  });
  check('author 超长被拒(400)', longAuthor.status === 400, longAuthor.status);

  // ===================================================================
  console.log('=== 2) 产品规格表 specs + 文档 documents ===');
  const prodSlug = `specprod-${uniq}`;
  const prod = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Spec Product ' + uniq,
      slug: prodSlug,
      variants: [{ sku: `SP-${uniq}`, attrs: { color: 'red' }, basePrice: '9.99' }],
      specs: [
        { label: '材质', value: '不锈钢' },
        { label: '  尺寸  ', value: '  10cm  ' }, // trim
        { label: '', value: '应被丢弃' }, // label 空 → 丢行
        { label: '描述', value: 'V'.repeat(400) }, // value 超长(>300)→ 截断
        'not-an-object', // 脏元素 → 丢
      ],
      documents: [
        { name: '规格书', url: '/uploads/demo/spec.pdf' }, // 合法站内
        { name: '外部资料', url: 'https://example.com/datasheet.pdf' }, // 合法外链
        { name: '坏链', url: 'javascript:alert(1)' }, // 非法协议 → 丢
        { name: '', url: '/uploads/demo/manual-v2.pdf' }, // name 空 → url 文件名兜底
        { url: 'ftp://x/y' }, // 非白名单协议 → 丢
      ],
    },
  });
  check('建带 specs/documents 产品 201', prod.status === 201, prod.status);
  const prodId = prod.json?.id;

  const specs = prod.json?.specs ?? [];
  check('specs 清洗后 3 行(空 label 丢、脏元素丢)', specs.length === 3, specs);
  check('specs label trim', specs[1]?.label === '尺寸' && specs[1]?.value === '10cm', specs[1]);
  check('specs value 截断到 300', (specs[2]?.value?.length ?? 0) === 300, specs[2]?.value?.length);

  const docs = prod.json?.documents ?? [];
  check('documents 清洗后 3 项(非法 url 丢 2 项)', docs.length === 3, docs);
  check('documents 保留站内 + 外链', docs[0]?.url === '/uploads/demo/spec.pdf' && docs[1]?.url === 'https://example.com/datasheet.pdf', docs);
  check('documents name 空 → 文件名兜底', docs[2]?.name === 'manual-v2.pdf', docs[2]);

  // 不传 specs/documents → 不回归(undefined)
  const prodNo = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Plain ' + uniq,
      slug: `plain-${uniq}`,
      variants: [{ sku: `PL-${uniq}`, attrs: { x: '1' }, basePrice: '1.00' }],
    },
  });
  check('不传 specs → undefined(不回归)', prodNo.json?.specs === undefined, prodNo.json?.specs);
  check('不传 documents → undefined(不回归)', prodNo.json?.documents === undefined, prodNo.json?.documents);

  // 超过 30 行 specs → 截断到 30
  const manySpecs = Array.from({ length: 40 }, (_, i) => ({ label: `L${i}`, value: `${i}` }));
  const prodMany = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Many ' + uniq,
      slug: `many-${uniq}`,
      variants: [{ sku: `MN-${uniq}`, attrs: { x: '1' }, basePrice: '1.00' }],
      specs: manySpecs,
    },
  });
  check('specs 上限 30 截断', (prodMany.json?.specs?.length ?? 0) === 30, prodMany.json?.specs?.length);

  // 发布 → 公开读返回清洗后的 specs/documents
  await req('PATCH', `/admin/products/${prodId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  const prodPub = await req('GET', `/site/products/${prodSlug}`, { slug: 'demo' });
  check('公开读产品 200', prodPub.status === 200, prodPub.status);
  check('公开读 specs 3 行', (prodPub.json?.specs?.length ?? 0) === 3, prodPub.json?.specs);
  check('公开读 documents 3 项', (prodPub.json?.documents?.length ?? 0) === 3, prodPub.json?.documents);

  // ===================================================================
  console.log('=== 3) media:PDF 放行 + 非法类型拒 ===');
  // 合法 PDF(最小 PDF 文件头)
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'utf-8');
  const pdfForm = new FormData();
  pdfForm.append('file', new Blob([pdf], { type: 'application/pdf' }), 'spec.pdf');
  const pdfRes = await fetch(`${BASE}/admin/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}`, 'x-tenant-slug': 'demo' },
    body: pdfForm as any,
  });
  const pdfJson: any = await pdfRes.json().catch(() => null);
  check('PDF 上传 201', pdfRes.status === 201, pdfRes.status);
  check('PDF 返回 /uploads url', typeof pdfJson?.url === 'string' && pdfJson.url.startsWith('/uploads/'), pdfJson);

  // 该 PDF 静态可访问且带下载安全头(本地回退场景)
  if (typeof pdfJson?.url === 'string' && pdfJson.url.startsWith('/uploads/')) {
    const fileRes = await fetch(`${BASE}${pdfJson.url}`);
    check('PDF 静态访问 200', fileRes.status === 200, fileRes.status);
    check(
      'PDF 响应带 Content-Disposition: attachment',
      (fileRes.headers.get('content-disposition') ?? '').toLowerCase().includes('attachment'),
      fileRes.headers.get('content-disposition'),
    );
    check(
      'PDF 响应带 X-Content-Type-Options: nosniff',
      (fileRes.headers.get('x-content-type-options') ?? '').toLowerCase() === 'nosniff',
      fileRes.headers.get('x-content-type-options'),
    );
  }

  // 非法类型:SVG(存储型 XSS 向量)→ 拒
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf-8');
  const svgForm = new FormData();
  svgForm.append('file', new Blob([svg], { type: 'image/svg+xml' }), 'evil.svg');
  const svgRes = await fetch(`${BASE}/admin/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}`, 'x-tenant-slug': 'demo' },
    body: svgForm as any,
  });
  check('SVG 上传被拒(400)', svgRes.status === 400, svgRes.status);

  // 非法类型:text/plain → 拒
  const txt = Buffer.from('hello', 'utf-8');
  const txtForm = new FormData();
  txtForm.append('file', new Blob([txt], { type: 'text/plain' }), 'note.txt');
  const txtRes = await fetch(`${BASE}/admin/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}`, 'x-tenant-slug': 'demo' },
    body: txtForm as any,
  });
  check('text/plain 上传被拒(400)', txtRes.status === 400, txtRes.status);

  // 伪造扩展名:PDF mime 配 .exe 扩展名 → 拒(MIME/扩展名必须配对)
  const fakeForm = new FormData();
  fakeForm.append('file', new Blob([pdf], { type: 'application/pdf' }), 'evil.exe');
  const fakeRes = await fetch(`${BASE}/admin/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}`, 'x-tenant-slug': 'demo' },
    body: fakeForm as any,
  });
  check('PDF mime + .exe 扩展名被拒(400)', fakeRes.status === 400, fakeRes.status);

  // 图片仍可上传(不回归)
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  );
  const pngForm = new FormData();
  pngForm.append('file', new Blob([png], { type: 'image/png' }), 'pixel.png');
  const pngRes = await fetch(`${BASE}/admin/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}`, 'x-tenant-slug': 'demo' },
    body: pngForm as any,
  });
  check('图片上传仍 201(不回归)', pngRes.status === 201, pngRes.status);

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
