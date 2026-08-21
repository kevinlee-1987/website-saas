// 自测脚本:验收 T1.8(博客 CRUD + 状态机)/ T1.9(SEO 引擎 + sitemap/robots)。
// 前提:API 已起在 http://localhost:3001,DB 已 seed,且 BlogModule 已接进 app.module。
// 运行(由 Commander 整合后):tsx test/blog.e2e.ts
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
  opts: { token?: string; slug?: string; body?: any; raw?: boolean } = {},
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
  if (opts.raw) {
    const text = await res.text().catch(() => '');
    return { status: res.status, text, json: null as any };
  }
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    /* no body */
  }
  return { status: res.status, json, text: '' };
}

async function main() {
  console.log('=== 登录 ===');
  const ownerLogin = await req('POST', '/auth/login', {
    body: { email: 'owner@demo.com', password: 'demo1234' },
  });
  check('owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken = ownerLogin.json?.token;
  check('owner token 非空', !!ownerToken);

  const adminLogin = await req('POST', '/auth/login', {
    body: { email: (process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com'), password: (process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me') },
  });
  const adminToken = adminLogin.json?.token;

  // 第二租户用于跨租户隔离测试
  const slug2 = 'qa-' + Math.random().toString(36).slice(2, 7);
  await req('POST', '/platform/tenants', {
    token: adminToken,
    body: {
      slug: slug2,
      name: 'QA Tenant',
      ownerEmail: `o-${slug2}@demo.com`,
      ownerPassword: 'qapass12345',
    },
  });

  console.log('=== T1.8 / 分类 + 标签 ===');
  const uniq = Math.random().toString(36).slice(2, 7);
  const cat = await req('POST', '/admin/post-categories', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'News ' + uniq, slug: 'news-' + uniq },
  });
  check('建分类 201', cat.status === 201, cat.status);
  const catId = cat.json?.id;

  const tag = await req('POST', '/admin/tags', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'Hot ' + uniq, slug: 'hot-' + uniq },
  });
  check('建标签 201', tag.status === 201, tag.status);
  const tagId = tag.json?.id;

  // slug 撞重 → 409
  const dupCat = await req('POST', '/admin/post-categories', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'Dup', slug: 'news-' + uniq },
  });
  check('分类 slug 撞重 409', dupCat.status === 409, dupCat.status);

  const cats = await req('GET', '/admin/post-categories', {
    token: ownerToken,
    slug: 'demo',
  });
  check('列分类 200', cats.status === 200, cats.status);

  console.log('=== T1.8 / 文章 CRUD ===');
  // P1-3 后 slug 受白名单约束(仅 a-z0-9-);sitemap XML 转义由
  // packages/seo/sitemap.test.ts 单测直接覆盖(含 & < > " ')。
  const postSlug = `hello-${uniq}`;
  const post = await req('POST', '/admin/posts', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Hello World ' + uniq,
      slug: postSlug,
      excerpt: 'an excerpt',
      content: '# Hi\n\nbody',
      categoryIds: [catId],
      tagIds: [tagId],
    },
  });
  check('建文章 201', post.status === 201, post.status);
  const postId = post.json?.id;
  check('文章默认 DRAFT', post.json?.status === 'DRAFT', post.json?.status);
  check('文章关联分类', post.json?.categoryIds?.includes(catId), post.json);
  check('文章关联标签', post.json?.tagIds?.includes(tagId), post.json);

  // slug 撞重 → 409
  const dupPost = await req('POST', '/admin/posts', {
    token: ownerToken,
    slug: 'demo',
    body: { title: 'dup', slug: postSlug, content: 'x' },
  });
  check('文章 slug 撞重 409', dupPost.status === 409, dupPost.status);

  // 跨租户挂分类被拒(用 demo 的 catId 在 slug2 建文章)
  const owner2Login = await req('POST', '/auth/login', {
    body: { email: `o-${slug2}@demo.com`, password: 'qapass12345' },
  });
  const owner2Token = owner2Login.json?.token;
  const crossCat = await req('POST', '/admin/posts', {
    token: owner2Token,
    slug: slug2,
    body: {
      title: 'x',
      slug: 'x-' + uniq,
      content: 'x',
      categoryIds: [catId], // demo 的分类
    },
  });
  check('跨租户挂他人分类被拒 400', crossCat.status === 400, crossCat.status);

  // PATCH 更新
  const patched = await req('PATCH', `/admin/posts/${postId}`, {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Hello World v2 ' + uniq,
      slug: postSlug,
      content: 'updated',
      categoryIds: [catId],
      tagIds: [],
    },
  });
  check('更新文章 200', patched.status === 200, patched.status);
  check('更新清空标签', (patched.json?.tagIds ?? []).length === 0, patched.json?.tagIds);

  console.log('=== T1.8 / 状态机 ===');
  // SCHEDULED 缺 publishAt → 400
  const schedNoTime = await req('PATCH', `/admin/posts/${postId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'SCHEDULED' },
  });
  check('SCHEDULED 缺 publishAt 400', schedNoTime.status === 400, schedNoTime.status);

  // SCHEDULED 带时间
  const sched = await req('PATCH', `/admin/posts/${postId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'SCHEDULED', publishAt: '2099-01-01T00:00:00.000Z' },
  });
  check('SCHEDULED 200', sched.status === 200, sched.status);
  check('SCHEDULED publishedAt 落地', !!sched.json?.publishedAt, sched.json);

  // PUBLISHED
  const pub = await req('PATCH', `/admin/posts/${postId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  check('PUBLISHED 200', pub.status === 200, pub.status);
  check('PUBLISHED status', pub.json?.status === 'PUBLISHED', pub.json?.status);
  check('PUBLISHED publishedAt 落地', !!pub.json?.publishedAt, pub.json);

  console.log('=== T1.9 / 挂 SeoMeta ===');
  const attach = await req('POST', '/admin/seo/attach', {
    token: ownerToken,
    slug: 'demo',
    body: {
      target: 'post',
      targetId: postId,
      seo: {
        metaTitle: 'SEO Title',
        metaDesc: 'desc',
        ogImage: '/uploads/demo/og.png',
        // 前台 storefront 挂在 /site 下,canonical 必须与真实页面 URL 同形,
        // 否则 sitemap 会按「canonical 指向他处」把该页剔除(节点 7 验收修正)。
        canonicalUrl: `/site/blog/${postSlug}`,
        noIndex: false,
        jsonLd: { '@context': 'https://schema.org', '@type': 'Article' },
        hreflang: [
          { lang: 'en', url: `/site/blog/${postSlug}?lang=en` },
          { lang: 'x-default', url: `/site/blog/${postSlug}` },
        ],
      },
    },
  });
  check('挂 SeoMeta 200/201', attach.status === 200 || attach.status === 201, attach.status);
  check('SeoMeta 返回 id', !!attach.json?.id, attach.json);
  check('SeoMeta jsonLd 回读', attach.json?.jsonLd?.['@type'] === 'Article', attach.json?.jsonLd);

  // 安全:原型污染键被拒
  const evilSeo = await req('POST', '/admin/seo/attach', {
    token: ownerToken,
    slug: 'demo',
    body: {
      target: 'post',
      targetId: postId,
      seo: { jsonLd: { constructor: { x: 1 }, ok: 'v' } },
    },
  });
  check('jsonLd 原型污染键被拒 400', evilSeo.status === 400, evilSeo.status);

  console.log('=== sitemap 分片路由 ===');
  {
    // 内容不多时 sitemap.xml 仍是扁平 urlset(绝大多数站点属于此列),
    // 但分片路由本身要能用 —— 它是内容变多后唯一的收录通道。
    const shard = await req('GET', '/site/sitemap-posts-1.xml', { slug: 'demo', raw: true });
    check('分片 200', shard.status === 200, shard.status);
    check('分片是 urlset', shard.text.includes('<urlset'), shard.text.slice(0, 80));

    // 类型名会进 Prisma 查询分支,页码会进 skip —— 都是公开端点上的输入,
    // 不能信任原样值。非法输入必须 404 而不是 500 或空 200。
    const badType = await req('GET', '/site/sitemap-bogus-1.xml', { slug: 'demo', raw: true });
    check('非法类型 → 404', badType.status === 404, badType.status);
    const badPage = await req('GET', '/site/sitemap-posts-0.xml', { slug: 'demo', raw: true });
    check('页码 0 → 404', badPage.status === 404, badPage.status);
    const negPage = await req('GET', '/site/sitemap-posts-abc.xml', { slug: 'demo', raw: true });
    check('页码非数字 → 404', negPage.status === 404, negPage.status);
    const hugePage = await req('GET', '/site/sitemap-posts-999999.xml', { slug: 'demo', raw: true });
    check('页码超范围 → 404', hugePage.status === 404, hugePage.status);
  }

  console.log('=== T1.9 / sitemap.xml ===');
  const sitemap = await req('GET', '/site/sitemap.xml', { slug: 'demo', raw: true });
  check('sitemap 200', sitemap.status === 200, sitemap.status);
  check('sitemap 是 XML', sitemap.text.includes('<urlset'), sitemap.text.slice(0, 80));
  check(
    'sitemap 含本文章 URL(带 /site 前缀,与 canonical 同形)',
    sitemap.text.includes('/site/blog/hello-' + uniq),
    sitemap.text,
  );
  check(
    'sitemap loc 节点良构',
    sitemap.text.includes('<loc>') && sitemap.text.includes('</loc>'),
    sitemap.text,
  );
  check('sitemap 含 hreflang', sitemap.text.includes('xhtml:link'), sitemap.text);
  check(
    'sitemap 含 hreflang en',
    sitemap.text.includes('hreflang="en"'),
    sitemap.text,
  );

  // DRAFT 文章不应出现
  const draft = await req('POST', '/admin/posts', {
    token: ownerToken,
    slug: 'demo',
    body: { title: 'draft', slug: 'draft-' + uniq, content: 'x' },
  });
  const sitemap2 = await req('GET', '/site/sitemap.xml', { slug: 'demo', raw: true });
  check('DRAFT 不进 sitemap', !sitemap2.text.includes('/blog/draft-' + uniq), draft.status);

  console.log('=== T1.9 / robots.txt ===');
  const robots = await req('GET', '/site/robots.txt', { slug: 'demo', raw: true });
  check('robots 200', robots.status === 200, robots.status);
  check('robots 含 User-agent', robots.text.includes('User-agent: *'), robots.text);

  console.log('=== D / 文章多语言译文 ===');
  // 存 en 译文(覆盖式)
  const setTr = await req('PATCH', `/admin/posts/${postId}/translations`, {
    token: ownerToken,
    slug: 'demo',
    body: {
      locale: 'en',
      fields: {
        title: 'Hello World EN ' + uniq,
        excerpt: 'english excerpt',
        content: 'english body',
      },
    },
  });
  check('存 en 译文 200', setTr.status === 200, setTr.status);
  check(
    'PostDto 含 translations.en.title',
    setTr.json?.translations?.en?.title === 'Hello World EN ' + uniq,
    setTr.json?.translations,
  );

  // 覆盖式合并:只传 title,excerpt/content 保留
  const mergeTr = await req('PATCH', `/admin/posts/${postId}/translations`, {
    token: ownerToken,
    slug: 'demo',
    body: { locale: 'en', fields: { title: 'Merged Title ' + uniq } },
  });
  check('覆盖合并 200', mergeTr.status === 200, mergeTr.status);
  check(
    '合并后 title 更新',
    mergeTr.json?.translations?.en?.title === 'Merged Title ' + uniq,
    mergeTr.json?.translations,
  );
  check(
    '合并后 excerpt 保留',
    mergeTr.json?.translations?.en?.excerpt === 'english excerpt',
    mergeTr.json?.translations,
  );

  // 非法 locale → 400
  const badLocale = await req('PATCH', `/admin/posts/${postId}/translations`, {
    token: ownerToken,
    slug: 'demo',
    body: { locale: 'EN_US!', fields: { title: 'x' } },
  });
  check('非法 locale 400', badLocale.status === 400, badLocale.status);

  // 非白名单字段 → 400
  const badField = await req('PATCH', `/admin/posts/${postId}/translations`, {
    token: ownerToken,
    slug: 'demo',
    body: { locale: 'ja', fields: { slug: 'hacked' } },
  });
  check('非白名单字段 400', badField.status === 400, badField.status);

  // 超长 title → 400
  const tooLong = await req('PATCH', `/admin/posts/${postId}/translations`, {
    token: ownerToken,
    slug: 'demo',
    body: { locale: 'ja', fields: { title: 'x'.repeat(301) } },
  });
  check('超长 title 400', tooLong.status === 400, tooLong.status);

  // 跨租户:slug2 改 demo 文章译文 → 404
  const crossTr = await req('PATCH', `/admin/posts/${postId}/translations`, {
    token: owner2Token,
    slug: slug2,
    body: { locale: 'en', fields: { title: 'x' } },
  });
  check('跨租户改他人文章译文 404', crossTr.status === 404, crossTr.status);

  console.log('=== 跨租户隔离 ===');
  // slug2 的 sitemap 不含 demo 的文章
  const sitemap3 = await req('GET', '/site/sitemap.xml', { slug: slug2, raw: true });
  check(
    'slug2 sitemap 不含 demo 文章',
    !sitemap3.text.includes('hello-' + uniq),
    sitemap3.text,
  );
  // demo token 带 slug2 访问文章后台 → 403
  const crossList = await req('GET', '/admin/posts', { token: ownerToken, slug: slug2 });
  check('demo token + 他人 slug 列文章 403', crossList.status === 403, crossList.status);
  // 无 token 列文章 → 401
  const noAuth = await req('GET', '/admin/posts', { slug: 'demo' });
  check('无 token 列文章 401', noAuth.status === 401, noAuth.status);

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
