// 案例 / 工程业绩模块 e2e(portfolio)。
// 覆盖:
//   1) 后台 CRUD + slug 唯一冲突 409 + 非法 slug/年份 400。
//   2) 发布状态机:草稿不外泄 → 发布可见 → 归档下线;非法跃迁 409。
//   3) **发布快照固定**:发布后改标题/slug,公开读仍是发布时的内容与旧 slug;
//      新 slug 在重新发布前 404;重新发布后才切换(与 page/product/post 同语义)。
//   4) 回收站:软删即下线且释放 slug;可恢复。
//   5) 公开读:列表按 industry 筛选、行业聚合、多语言覆盖、封面 srcset。
//   6) SEO:已发布案例进 sitemap 且带 /site 前缀。
//   7) 模块门控:站点未启用 portfolio → 后台 403 / 公开前台 404。
//   8) 跨租户:他站看不到、按 id 取 404。
//   9) RBAC:VIEWER 不能写。
// 前提:API 已起在 http://localhost:3001,DB 已 seed。
// 运行: tsx test/portfolio.e2e.ts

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
    /* 非 JSON */
  }
  return { status: res.status, json, text };
}

async function login(email: string, password: string) {
  return req('POST', '/auth/login', { body: { email, password } });
}

async function main() {
  const uniq = Math.random().toString(36).slice(2, 7);

  console.log('=== 准备:开一个启用 portfolio 的租户 ===');
  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const slug = `pf-${uniq}`;
  const ownerEmail = `pf-${uniq}@demo.com`;
  const ownerPassword = 'pfpass12345678';
  const created = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: { slug, name: `案例站 ${uniq}`, ownerEmail, ownerPassword },
  });
  check('开通租户 201', created.status === 201, created.status);

  const ownerLogin = await login(ownerEmail, ownerPassword);
  const owner: string = ownerLogin.json?.token;
  check('OWNER 登录', ownerLogin.status === 200, ownerLogin.status);

  // 该站默认蓝图未必带 portfolio;显式启用,顺带验证模块门控确实生效。
  const beforeEnable = await req('GET', '/admin/portfolio', { token: owner, slug });
  const gatedOff = beforeEnable.status === 403;
  console.log(`  (未启用 portfolio 时后台状态码: ${beforeEnable.status})`);

  // 模块由行业蓝图决定(Site.modules 只有 apply-blueprint 会写),这里套用带 portfolio 的 B2B 蓝图。
  const site = await req('GET', '/admin/site', { token: owner, slug });
  const modules: string[] = site.json?.modules ?? [];
  if (!modules.includes('portfolio')) {
    const applied = await req('POST', '/admin/site/apply-blueprint/b2b-classic', {
      token: owner,
      slug,
    });
    check('套用 B2B 蓝图 200/201', applied.status === 200 || applied.status === 201, applied.json ?? applied.status);
    check(
      'B2B 蓝图带 portfolio 模块(B2B 采购方要看同行业案例)',
      (applied.json?.modules ?? []).includes('portfolio'),
      applied.json?.modules,
    );
    if (gatedOff) {
      check('模块门控生效(启用前后台 403)', true);
    }
  }

  console.log('=== 后台 CRUD ===');
  const itemSlug = `case-${uniq}`;
  const create = await req('POST', '/admin/portfolio', {
    token: owner,
    slug,
    body: {
      title: `年产 5 万吨污水处理项目 ${uniq}`,
      slug: itemSlug,
      summary: '为某市政集团交付的全流程处理线',
      client: '某市政集团',
      industry: '环保工程',
      location: '越南',
      year: 2024,
      scale: '日处理 15 万吨',
      coverImage: '/uploads/demo/case-cover.png',
      images: ['/uploads/demo/a.png', 'javascript:alert(1)', '/uploads/demo/b.png'],
      content: '## 项目背景\n\n正文内容。',
      sortOrder: 10,
    },
  });
  check('建案例 201', create.status === 201, create.json ?? create.status);
  const itemId = create.json?.id;
  check('结构化字段回显', create.json?.client === '某市政集团' && create.json?.year === 2024, create.json);
  check('图集剔除非法 url(javascript:)', (create.json?.images ?? []).length === 2, create.json?.images);

  const dupe = await req('POST', '/admin/portfolio', {
    token: owner,
    slug,
    body: { title: '重复', slug: itemSlug },
  });
  check('slug 撞车 409', dupe.status === 409, dupe.status);

  const badSlug = await req('POST', '/admin/portfolio', {
    token: owner,
    slug,
    body: { title: 'x', slug: 'Bad Slug!' },
  });
  check('非法 slug 400', badSlug.status === 400, badSlug.status);

  const badYear = await req('POST', '/admin/portfolio', {
    token: owner,
    slug,
    body: { title: 'x', slug: `y-${uniq}`, year: 12 },
  });
  check('非法年份 400', badYear.status === 400, badYear.status);

  console.log('=== 草稿不外泄 → 发布可见 ===');
  const draftPublic = await req('GET', `/site/portfolio/${itemSlug}`, { slug });
  check('草稿对访客 404', draftPublic.status === 404, draftPublic.status);

  const published = await req('PATCH', `/admin/portfolio/${itemId}/status`, {
    token: owner,
    slug,
    body: { status: 'PUBLISHED' },
  });
  check('发布 200', published.status === 200, published.json ?? published.status);

  const livePublic = await req('GET', `/site/portfolio/${itemSlug}`, { slug });
  check('发布后访客可见 200', livePublic.status === 200, livePublic.status);
  check('公开详情标题正确', livePublic.json?.title?.includes(uniq), livePublic.json?.title);
  check('公开详情不含回收站字段', livePublic.json?.deletedAt === undefined, livePublic.json?.deletedAt);

  const publicList = await req('GET', '/site/portfolio', { slug });
  check('公开列表 200', publicList.status === 200, publicList.status);
  check('列表含该案例', (publicList.json?.items ?? []).some((i: any) => i.slug === itemSlug), publicList.json?.total);
  check('列表项省正文', (publicList.json?.items ?? [])[0]?.content === undefined, publicList.json?.items?.[0]);

  console.log('=== 发布快照固定:改了不重发,线上不变 ===');
  const newSlug = `case-${uniq}-v2`;
  await req('PATCH', `/admin/portfolio/${itemId}`, {
    token: owner,
    slug,
    body: { title: '改后的标题(未重新发布)', slug: newSlug, summary: '改后摘要' },
  });
  const stillOld = await req('GET', `/site/portfolio/${itemSlug}`, { slug });
  check('旧 slug 仍可访问', stillOld.status === 200, stillOld.status);
  check('公开内容仍是发布时的标题', stillOld.json?.title?.includes(uniq), stillOld.json?.title);
  const newSlugBefore = await req('GET', `/site/portfolio/${newSlug}`, { slug });
  check('新 slug 重新发布前 404', newSlugBefore.status === 404, newSlugBefore.status);

  await req('PATCH', `/admin/portfolio/${itemId}/status`, {
    token: owner,
    slug,
    body: { status: 'PUBLISHED' },
  });
  const newSlugAfter = await req('GET', `/site/portfolio/${newSlug}`, { slug });
  check('重新发布后新 slug 生效', newSlugAfter.status === 200, newSlugAfter.status);
  check('内容切到新标题', newSlugAfter.json?.title === '改后的标题(未重新发布)', newSlugAfter.json?.title);
  const oldSlugAfter = await req('GET', `/site/portfolio/${itemSlug}`, { slug });
  check('旧 slug 重新发布后失效 404', oldSlugAfter.status === 404, oldSlugAfter.status);

  console.log('=== 局部更新不得清空未传字段(回归) ===');
  const beforePatch = await req('GET', `/admin/portfolio/${itemId}`, { token: owner, slug });
  check('改前 industry 仍在', beforePatch.json?.industry === '环保工程', beforePatch.json?.industry);
  check('改前 sortOrder 仍是 10', beforePatch.json?.sortOrder === 10, beforePatch.json?.sortOrder);
  // 与 blog/page/product 同风格:PATCH 必带 title+slug,其余字段可选;
  // 「可选字段不传 = 不动」才是这里要锁的语义。
  const patchOnlySummary = await req('PATCH', `/admin/portfolio/${itemId}`, {
    token: owner,
    slug,
    body: { title: '改后的标题(未重新发布)', slug: newSlug, summary: '只改摘要' },
  });
  check('局部更新 200', patchOnlySummary.status === 200, patchOnlySummary.json ?? patchOnlySummary.status);
  const afterPatch = await req('GET', `/admin/portfolio/${itemId}`, { token: owner, slug });
  check('只改摘要:摘要已变', afterPatch.json?.summary === '只改摘要', afterPatch.json?.summary);
  check('只改摘要:industry 未被清空', afterPatch.json?.industry === '环保工程', afterPatch.json?.industry);
  check('只改摘要:sortOrder 未被清空', afterPatch.json?.sortOrder === 10, afterPatch.json?.sortOrder);
  check('只改摘要:client 未被清空', afterPatch.json?.client === '某市政集团', afterPatch.json?.client);
  check('只改摘要:图集未被清空', (afterPatch.json?.images ?? []).length === 2, afterPatch.json?.images);

  console.log('=== 行业筛选与聚合 ===');
  const second = await req('POST', '/admin/portfolio', {
    token: owner,
    slug,
    body: {
      title: `钢结构厂房 ${uniq}`,
      slug: `case2-${uniq}`,
      industry: '建筑工程',
      sortOrder: 5,
    },
  });
  await req('PATCH', `/admin/portfolio/${second.json?.id}/status`, {
    token: owner,
    slug,
    body: { status: 'PUBLISHED' },
  });

  const industries = await req('GET', '/site/portfolio/industries', { slug });
  check('行业聚合 200', industries.status === 200, industries.status);
  const inds = (industries.json ?? []).map((i: any) => i.industry).sort();
  check('聚合出两个行业', JSON.stringify(inds) === JSON.stringify(['建筑工程', '环保工程']), industries.json);

  const filtered = await req('GET', '/site/portfolio?industry=建筑工程', { slug });
  check('按行业筛选只回该行业', (filtered.json?.items ?? []).every((i: any) => i.industry === '建筑工程'), filtered.json?.items);
  check('按行业筛选命中 1 条', filtered.json?.total === 1, filtered.json?.total);

  const sorted = await req('GET', '/site/portfolio', { slug });
  check(
    'sortOrder 大的排前面',
    (sorted.json?.items ?? [])[0]?.slug === newSlug,
    (sorted.json?.items ?? []).map((i: any) => `${i.slug}:${i.sortOrder}`),
  );

  console.log('=== 多语言覆盖 ===');
  await req('PATCH', `/admin/portfolio/${itemId}/translations`, {
    token: owner,
    slug,
    body: { locale: 'en', fields: { title: 'Wastewater Plant', summary: 'Turnkey delivery' } },
  });
  await req('PATCH', `/admin/portfolio/${itemId}/status`, {
    token: owner,
    slug,
    body: { status: 'PUBLISHED' },
  });
  const en = await req('GET', `/site/portfolio/${newSlug}?lang=en`, { slug });
  check('英文覆盖标题', en.json?.title === 'Wastewater Plant', en.json?.title);
  const zh = await req('GET', `/site/portfolio/${newSlug}`, { slug });
  check('不传 lang 仍是原文', zh.json?.title === '改后的标题(未重新发布)', zh.json?.title);

  console.log('=== SEO:进 sitemap 且带 /site 前缀 ===');
  const sitemap = await req('GET', '/site/sitemap.xml', { slug });
  check('sitemap 200', sitemap.status === 200, sitemap.status);
  check(
    'sitemap 含案例(带 /site 前缀)',
    sitemap.text.includes(`/site/portfolio/${newSlug}`),
    sitemap.text.slice(0, 400),
  );

  console.log('=== 回收站:软删即下线并释放 slug ===');
  const del = await req('DELETE', `/admin/portfolio/${second.json?.id}`, { token: owner, slug });
  check('软删 200', del.status === 200, del.status);
  const deletedPublic = await req('GET', `/site/portfolio/case2-${uniq}`, { slug });
  check('删除后公开 404', deletedPublic.status === 404, deletedPublic.status);
  const trash = await req('GET', '/admin/portfolio?deleted=true', { token: owner, slug });
  check('回收站可见', (trash.json?.items ?? []).some((i: any) => i.id === second.json?.id), trash.json?.total);
  const normalList = await req('GET', '/admin/portfolio', { token: owner, slug });
  check('默认列表排除回收站', !(normalList.json?.items ?? []).some((i: any) => i.id === second.json?.id), normalList.json?.total);

  // 回收站里的行仍占着 slug(与文章回收站同口径):同名再建应 409,
  // 想复用得先改名或彻底删除。这条锁住语义,免得日后被"顺手放开"。
  const reuse = await req('POST', '/admin/portfolio', {
    token: owner,
    slug,
    body: { title: '复用 slug', slug: `case2-${uniq}` },
  });
  check('回收站中的 slug 仍被占用 → 409', reuse.status === 409, reuse.status);

  const restored = await req('POST', `/admin/portfolio/${second.json?.id}/restore`, {
    token: owner,
    slug,
  });
  check('恢复 200', restored.status === 200, restored.status);
  check('恢复后不在回收站', restored.json?.deletedAt === undefined, restored.json?.deletedAt);
  // 软删只置 deletedAt,不动发布状态 → 恢复后无需重新发布即回到线上。
  const afterRestore = await req('GET', `/site/portfolio/case2-${uniq}`, { slug });
  check('恢复后公开读立刻回来(无需重发)', afterRestore.status === 200, afterRestore.status);

  console.log('=== 状态机:非法跃迁 ===');
  const archived = await req('PATCH', `/admin/portfolio/${itemId}/status`, {
    token: owner,
    slug,
    body: { status: 'ARCHIVED' },
  });
  check('归档 200', archived.status === 200, archived.status);
  const afterArchive = await req('GET', `/site/portfolio/${newSlug}`, { slug });
  check('归档后公开 404', afterArchive.status === 404, afterArchive.status);
  const badJump = await req('PATCH', `/admin/portfolio/${itemId}/status`, {
    token: owner,
    slug,
    body: { status: 'SCHEDULED' },
  });
  check('ARCHIVED 直跳 SCHEDULED → 409', badJump.status === 409, badJump.status);

  console.log('=== 模块门控:未启用的站点一律拒 ===');
  const otherSlug = `pf2-${uniq}`;
  const otherEmail = `pf2-${uniq}@demo.com`;
  await req('POST', '/platform/tenants', {
    token: adminToken,
    body: { slug: otherSlug, name: '未启用站', ownerEmail: otherEmail, ownerPassword },
  });
  const otherLogin = await login(otherEmail, ownerPassword);
  const other: string = otherLogin.json?.token;
  // corp-clean(精简企业官网)有意不含 portfolio —— 拿它来验模块门控。
  const appliedCorp = await req('POST', '/admin/site/apply-blueprint/corp-clean', {
    token: other,
    slug: otherSlug,
  });
  check(
    'corp-clean 蓝图不含 portfolio',
    !(appliedCorp.json?.modules ?? []).includes('portfolio'),
    appliedCorp.json?.modules,
  );
  const gatedAdmin = await req('GET', '/admin/portfolio', { token: other, slug: otherSlug });
  check('未启用模块 → 后台 403', gatedAdmin.status === 403, gatedAdmin.status);
  const gatedPublic = await req('GET', '/site/portfolio', { slug: otherSlug });
  check('未启用模块 → 公开前台 404', gatedPublic.status === 404, gatedPublic.status);

  console.log('=== 跨租户隔离 ===');
  const crossGet = await req('GET', `/admin/portfolio/${itemId}`, {
    token: other,
    slug: otherSlug,
  });
  check('他站按 id 取 → 403/404', crossGet.status === 403 || crossGet.status === 404, crossGet.status);
  const crossToken = await req('GET', '/admin/portfolio', { token: other, slug });
  check('他站 token 带本站 slug → 拒', crossToken.status === 401 || crossToken.status === 403, crossToken.status);

  console.log('=== 版本历史(与 page/product/post 同一套) ===');
  {
    // 案例此前是四类可发布内容里**唯一没有版本时间线**的:改错了只能手工找回。
    const item = await req('POST', '/admin/portfolio', {
      token: owner, slug,
      body: {
        title: '版本历史用例 v1',
        slug: `rev-${uniq}`,
        summary: '第一版摘要',
        industry: '化工',
        content: '第一版正文',
      },
    });
    check('建案例 201', item.status === 201, item.json ?? item.status);
    const id = item.json?.id;

    const list0 = await req('GET', `/admin/content-revisions/portfolio/${id}`, {
      token: owner, slug,
    });
    check('版本列表 200', list0.status === 200, list0.status);
    // 建的时候就要落基线 —— 没有它,第一次编辑后就再也回不到最初的样子。
    check('创建即有第 1 版', (list0.json?.items ?? []).length === 1, list0.json);
    check('动作是 CREATE', list0.json?.items?.[0]?.action === 'CREATE', list0.json?.items?.[0]);

    const edit = await req('PATCH', `/admin/portfolio/${id}`, {
      token: owner, slug,
      // PATCH 也要带 title+slug —— 与 post/product 同一约定(见 UpsertPostDto),
      // 局部性体现在"没传的可选字段不会被清空",不是"什么都可以不传"。
      body: {
        title: '版本历史用例 v2',
        slug: `rev-${uniq}`,
        summary: '第二版摘要',
        content: '第二版正文',
      },
    });
    check('编辑 200', edit.status === 200, edit.status);

    const list1 = await req('GET', `/admin/content-revisions/portfolio/${id}`, {
      token: owner, slug,
    });
    check('编辑后有两版', (list1.json?.items ?? []).length === 2, list1.json);

    const diff = await req(
      'GET',
      `/admin/content-revisions/portfolio/${id}/diff?from=1&to=2`,
      { token: owner, slug },
    );
    check('差异 200', diff.status === 200, diff.status);
    check(
      '差异指出标题变了',
      JSON.stringify(diff.json ?? {}).includes('版本历史用例 v2'),
      diff.json,
    );

    const restore = await req(
      'POST',
      `/admin/content-revisions/portfolio/${id}/1/restore`,
      { token: owner, slug },
    );
    check('恢复成功', [200, 201].includes(restore.status), restore.json ?? restore.status);
    const after = await req('GET', `/admin/portfolio/${id}`, { token: owner, slug });
    check('内容回到第一版', after.json?.title === '版本历史用例 v1', after.json?.title);
    check('摘要也回来了', after.json?.summary === '第一版摘要', after.json?.summary);
    // 恢复是"以旧内容建新版本",不是把历史抹掉 —— 否则恢复本身就不可撤销。
    const list2 = await req('GET', `/admin/content-revisions/portfolio/${id}`, {
      token: owner, slug,
    });
    check('恢复产生第 3 版而非删除历史', (list2.json?.items ?? []).length === 3, list2.json);
    check(
      '记录了从哪一版恢复',
      (list2.json?.items ?? []).some(
      (r: any) => r.action === 'RESTORE' && r.restoredFromVersion === 1,
    ),
      list2.json,
    );

    // 非法类型必须被拒 —— 这个参数会进查询分支。
    const badType = await req('GET', `/admin/content-revisions/bogus/${id}`, {
      token: owner, slug,
    });
    check('非法 entityType → 400', badType.status === 400, badType.status);
  }

  console.log('=== RBAC:VIEWER 不能写 ===');
  // 新租户默认 free 计划(members=1),不升配额邀请会 402 —— 这是权益系统在正常工作,
  // 不是缺陷;这里由平台侧升到 pro 后再验角色门控。
  const tenantId = created.json?.id ?? created.json?.tenantId;
  const upgrade = await req('PATCH', `/platform/subscriptions/${tenantId}`, {
    token: adminToken,
    body: { planKey: 'pro', idempotencyKey: `pf-upgrade-${uniq}` },
  });
  check('平台升配额 200', upgrade.status === 200, upgrade.json ?? upgrade.status);

  const viewerEmail = `pf-viewer-${uniq}@demo.com`;
  const invite = await req('POST', '/admin/members/invite', {
    token: owner,
    slug,
    body: { email: viewerEmail, role: 'VIEWER', initialPassword: 'viewerpass12345' },
  });
  check('邀请 VIEWER 201', invite.status === 201, invite.status);
  const viewerLogin = await login(viewerEmail, 'viewerpass12345');
  const viewer: string = viewerLogin.json?.token;
  const viewerWrite = await req('POST', '/admin/portfolio', {
    token: viewer,
    slug,
    body: { title: 'x', slug: `v-${uniq}` },
  });
  check('VIEWER 建案例 → 403', viewerWrite.status === 403, viewerWrite.status);
  const viewerRead = await req('GET', '/admin/portfolio', { token: viewer, slug });
  check('VIEWER 也不能读(EDITOR+)', viewerRead.status === 403, viewerRead.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
