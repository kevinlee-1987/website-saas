// 自测脚本:验收公开站点文章读端点(GET /site/posts、GET /site/posts/:slug)。
// 前提:API 已起在 http://localhost:3001,DB 已 seed,BlogModule 已接进 app.module。
// 运行(由 Commander 整合后):tsx test/site-blog.e2e.ts
// 本 sub-agent 不自行启动 :3001,仅保证编译通过。
//
// 覆盖:建文章→发布→GET /site/posts 能查到(且列表项无 content)→
//       GET /site/posts/:slug 详情有 content+seo→DRAFT 不出现且详情 404→跨租户隔离。
// 公开端点不带 token、带 x-tenant-slug。slug 受白名单约束(仅 ^[a-z0-9-]{1,80}$)。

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
  const owner2Login = await req('POST', '/auth/login', {
    body: { email: `o-${slug2}@demo.com`, password: 'qapass12345' },
  });
  const owner2Token = owner2Login.json?.token;

  const uniq = Math.random().toString(36).slice(2, 7);

  console.log('=== 建文章 + 发布(demo 租户) ===');
  const pubSlug = `pub-${uniq}`;
  const created = await req('POST', '/admin/posts', {
    token: ownerToken,
    slug: 'demo',
    body: {
      title: 'Public Post ' + uniq,
      slug: pubSlug,
      excerpt: 'public excerpt',
      content: '# Public\n\nfull body content here',
    },
  });
  check('建文章 201', created.status === 201, created.status);
  const pubId = created.json?.id;

  // 挂 SeoMeta(验证详情 seo 字段)
  await req('POST', '/admin/seo/attach', {
    token: ownerToken,
    slug: 'demo',
    body: {
      target: 'post',
      targetId: pubId,
      seo: {
        metaTitle: 'Meta Title ' + uniq,
        metaDesc: 'meta desc',
        canonicalUrl: `/blog/${pubSlug}`,
        noIndex: false,
        jsonLd: { '@context': 'https://schema.org', '@type': 'Article' },
        hreflang: [{ lang: 'en', url: `/en/blog/${pubSlug}` }],
      },
    },
  });

  const pub = await req('PATCH', `/admin/posts/${pubId}/status`, {
    token: ownerToken,
    slug: 'demo',
    body: { status: 'PUBLISHED' },
  });
  check('发布 200', pub.status === 200, pub.status);

  // 另建一篇 DRAFT(不应出现在公开列表/详情)
  const draftSlug = `draft-${uniq}`;
  const draft = await req('POST', '/admin/posts', {
    token: ownerToken,
    slug: 'demo',
    body: { title: 'Draft ' + uniq, slug: draftSlug, content: 'draft body' },
  });
  check('建 DRAFT 201', draft.status === 201, draft.status);

  console.log('=== GET /site/posts(公开列表,不带 token) ===');
  const list = await req('GET', '/site/posts', { slug: 'demo' });
  check('列表 200', list.status === 200, list.status);
  check('列表有分页包裹 items', Array.isArray(list.json?.items), list.json);
  check('列表 page 默认 1', list.json?.page === 1, list.json?.page);
  check('列表 pageSize 默认 24', list.json?.pageSize === 24, list.json?.pageSize);
  check('列表 total 为数字', typeof list.json?.total === 'number', list.json?.total);

  const found = (list.json?.items ?? []).find((p: any) => p.slug === pubSlug);
  check('已发布文章出现在列表', !!found, list.json);
  check('列表项无 content 正文', found && found.content === undefined, found);
  check('列表项含 slug/title', !!found?.slug && !!found?.title, found);
  check('列表项含 publishedAt', !!found?.publishedAt, found);

  const draftInList = (list.json?.items ?? []).find(
    (p: any) => p.slug === draftSlug,
  );
  check('DRAFT 不出现在列表', !draftInList, draftInList);

  console.log('=== 分页钳制 ===');
  const clampList = await req('GET', '/site/posts?page=0&pageSize=999', {
    slug: 'demo',
  });
  check('page=0 钳为 1', clampList.json?.page === 1, clampList.json?.page);
  check('pageSize=999 钳为 48', clampList.json?.pageSize === 48, clampList.json?.pageSize);

  console.log('=== GET /site/posts/:slug(公开详情) ===');
  const detail = await req('GET', `/site/posts/${pubSlug}`, { slug: 'demo' });
  check('详情 200', detail.status === 200, detail.status);
  check('详情含完整 content', detail.json?.content?.includes('full body content'), detail.json);
  check('详情 status=PUBLISHED', detail.json?.status === 'PUBLISHED', detail.json?.status);
  check('详情含 seo', !!detail.json?.seo, detail.json);
  check('详情 seo.metaTitle', detail.json?.seo?.metaTitle === 'Meta Title ' + uniq, detail.json?.seo);
  check('详情 seo.jsonLd 回读', detail.json?.seo?.jsonLd?.['@type'] === 'Article', detail.json?.seo?.jsonLd);
  check('详情 seo.hreflang 回读', detail.json?.seo?.hreflang?.[0]?.lang === 'en', detail.json?.seo?.hreflang);

  console.log('=== DRAFT 详情 404 ===');
  const draftDetail = await req('GET', `/site/posts/${draftSlug}`, { slug: 'demo' });
  check('DRAFT 详情 404', draftDetail.status === 404, draftDetail.status);

  const missDetail = await req('GET', `/site/posts/nope-${uniq}`, { slug: 'demo' });
  check('不存在 slug 详情 404', missDetail.status === 404, missDetail.status);

  console.log('=== D / 公开读按 lang 叠加 ===');
  // 给已发布文章存 en 译文
  const setTr = await req('PATCH', `/admin/posts/${pubId}/translations`, {
    token: ownerToken,
    slug: 'demo',
    body: {
      locale: 'en',
      fields: {
        title: 'EN Title ' + uniq,
        excerpt: 'en excerpt',
        content: '# EN\n\nenglish full body',
      },
    },
  });
  check('存 en 译文 200', setTr.status === 200, setTr.status);
  const republishTranslation = await req('PATCH', `/admin/posts/${pubId}/status`, {
    token: ownerToken, slug: 'demo', body: { status: 'PUBLISHED' },
  });
  check('译文重新发布后才进入公开快照', republishTranslation.status === 200, republishTranslation.status);

  // 列表 ?lang=en:命中覆盖 title/excerpt,仍不含 content
  const listEn = await req('GET', '/site/posts?lang=en', { slug: 'demo' });
  const foundEn = (listEn.json?.items ?? []).find((p: any) => p.slug === pubSlug);
  check('列表 lang=en 覆盖 title', foundEn?.title === 'EN Title ' + uniq, foundEn);
  check('列表 lang=en 覆盖 excerpt', foundEn?.excerpt === 'en excerpt', foundEn);
  check('列表 lang=en 仍无 content', foundEn && foundEn.content === undefined, foundEn);

  // 列表不传 lang:返回原文
  const listZh = await req('GET', '/site/posts', { slug: 'demo' });
  const foundZh = (listZh.json?.items ?? []).find((p: any) => p.slug === pubSlug);
  check('列表无 lang 返原文 title', foundZh?.title === 'Public Post ' + uniq, foundZh);

  // 详情 ?lang=en:覆盖 title/excerpt/content
  const detailEn = await req('GET', `/site/posts/${pubSlug}?lang=en`, { slug: 'demo' });
  check('详情 lang=en 覆盖 title', detailEn.json?.title === 'EN Title ' + uniq, detailEn.json);
  check(
    '详情 lang=en 覆盖 content',
    detailEn.json?.content?.includes('english full body'),
    detailEn.json,
  );

  // 详情未命中语言(ja 无译文):回退基础原文
  const detailJa = await req('GET', `/site/posts/${pubSlug}?lang=ja`, { slug: 'demo' });
  check(
    '详情 lang=ja 未命中回退原文',
    detailJa.json?.content?.includes('full body content'),
    detailJa.json,
  );

  // 详情不传 lang:返回原文
  const detailZh = await req('GET', `/site/posts/${pubSlug}`, { slug: 'demo' });
  check('详情无 lang 返原文 title', detailZh.json?.title === 'Public Post ' + uniq, detailZh.json);

  console.log('=== 缺租户 → 403 ===');
  const noTenant = await req('GET', '/site/posts');
  check('缺 x-tenant-slug 列表 403', noTenant.status === 403, noTenant.status);

  console.log('=== 跨租户隔离 ===');
  // slug2 公开列表不含 demo 的文章
  const list2 = await req('GET', '/site/posts', { slug: slug2 });
  check('列表 200(slug2)', list2.status === 200, list2.status);
  const leak = (list2.json?.items ?? []).find((p: any) => p.slug === pubSlug);
  check('slug2 列表不含 demo 文章', !leak, list2.json);
  // slug2 访问 demo 文章详情 → 404(不跨租户暴露)
  const crossDetail = await req('GET', `/site/posts/${pubSlug}`, { slug: slug2 });
  check('slug2 访问 demo 文章详情 404', crossDetail.status === 404, crossDetail.status);

  // 避免未用变量告警
  void owner2Token;

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
