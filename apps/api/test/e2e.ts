// 自测脚本:验收 T1.1 / T1.2 / T1.3。
// 前提:API 已起在 http://localhost:3001,DB 已 seed。
// 运行: npm run test:e2e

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

// 确定性地把站点切回种子默认主题(isDefault === true),不依赖任何捕获值,对脏 DB 幂等。
// 返回默认主题对象(含 id / tokens),失败抛出清晰错误。
async function resetToDefaultTheme(token: string, slug: string) {
  const list = await req('GET', '/admin/themes', { token, slug });
  if (list.status !== 200 || !Array.isArray(list.json)) {
    throw new Error(`resetToDefaultTheme: 列主题失败 status=${list.status} body=${JSON.stringify(list.json)}`);
  }
  const def = list.json.find((t: any) => t.isDefault === true);
  if (!def) {
    throw new Error(`resetToDefaultTheme: 未找到 isDefault 主题(种子应保证存在),themes=${JSON.stringify(list.json)}`);
  }
  const patch = await req('PATCH', '/admin/site', {
    token,
    slug,
    body: { activeThemeId: def.id },
  });
  if (patch.status !== 200) {
    throw new Error(`resetToDefaultTheme: 切回默认主题失败 status=${patch.status} body=${JSON.stringify(patch.json)}`);
  }
  return def;
}

async function main() {
  console.log('=== 健康检查(公开、免鉴权、免限流) ===');
  const live = await req('GET', '/health');
  check('GET /health → 200 status:ok', live.status === 200 && live.json?.status === 'ok', live.status);
  const ready = await req('GET', '/health/ready');
  check('GET /health/ready → 200 db:up', ready.status === 200 && ready.json?.db === 'up', ready.status);

  console.log('=== T1.1 / 认证 ===');

  // 5) 租户 OWNER 登录
  const ownerLogin = await req('POST', '/auth/login', {
    body: { email: 'owner@demo.com', password: 'demo1234' },
  });
  check('owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken = ownerLogin.json?.token;
  check('owner token 非空', !!ownerToken);
  const demoMembership = ownerLogin.json?.memberships?.find(
    (m: any) => m.slug === 'demo' && m.role === 'OWNER',
  );
  check('memberships 含 {slug:demo, role:OWNER}', !!demoMembership, ownerLogin.json?.memberships);
  const demoTenantId = demoMembership?.tenantId;

  // 平台超管登录
  const adminLogin = await req('POST', '/auth/login', {
    body: { email: (process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com'), password: (process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me') },
  });
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const adminToken = adminLogin.json?.token;
  check('平台 token 非空', !!adminToken);

  // 错误密码
  const badLogin = await req('POST', '/auth/login', {
    body: { email: 'owner@demo.com', password: 'wrong' },
  });
  check('错误密码 401', badLogin.status === 401, badLogin.status);

  console.log('=== T1.1 / 双层 RBAC 隔离 ===');

  // 租户 token 不能访问平台接口
  const tenantHitsPlatform = await req('GET', '/platform/tenants', {
    token: ownerToken,
  });
  check('租户 token 访问 /platform/tenants 被拒(403)', tenantHitsPlatform.status === 403, tenantHitsPlatform.status);

  // 平台 token 不能访问租户接口
  const platformHitsTenant = await req('GET', '/admin/site', {
    token: adminToken,
    slug: 'demo',
  });
  check('平台 token 访问 /admin/site 被拒(403)', platformHitsTenant.status === 403, platformHitsTenant.status);

  // 平台超管可列租户
  const tenantsList = await req('GET', '/platform/tenants', { token: adminToken });
  check('平台超管列租户 200', tenantsList.status === 200, tenantsList.status);
  check('租户列表含 demo', Array.isArray(tenantsList.json) && tenantsList.json.some((t: any) => t.slug === 'demo'));

  console.log('=== T1.1 / 跨租户越权防护 ===');

  // 平台新建一个第二租户(用于跨租户测试)
  const slug2 = 'qa-' + Math.random().toString(36).slice(2, 7);
  const createT2 = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: { slug: slug2, name: 'QA Tenant', ownerEmail: `o-${slug2}@demo.com`, ownerPassword: 'qapass12345' },
  });
  check('平台建第二租户 201', createT2.status === 201, createT2.status);

  // 用 demo owner 的 token,带 X-Tenant-Slug=slug2 去访问 → 该 token 无 slug2 的 membership → 403
  const crossTenant = await req('GET', '/admin/site', {
    token: ownerToken,
    slug: slug2,
  });
  check('demo token + 他人 slug 访问被拒(403)', crossTenant.status === 403, crossTenant.status);

  // demo owner 用自己的 slug 正常访问
  const ownSite = await req('GET', '/admin/site', { token: ownerToken, slug: 'demo' });
  check('demo owner 访问自己 /admin/site 200', ownSite.status === 200, ownSite.status);

  // 缺少 slug 解析 → 租户接口被拒
  const noSlug = await req('GET', '/admin/site', { token: ownerToken });
  check('无 slug 访问租户接口被拒(403)', noSlug.status === 403, noSlug.status);

  console.log('=== T1.2 / 主题引擎 ===');

  // 幂等前置:无论上一轮残留什么 activeThemeId,先确定性切回 isDefault 主题,
  // 保证下面的「默认 tokens」断言对脏 DB 也成立。
  await resetToDefaultTheme(ownerToken, 'demo');

  const defaultThemes = await req('GET', '/admin/themes', {
    token: ownerToken,
    slug: 'demo',
  });
  const expectedDefaultTheme = (defaultThemes.json ?? []).find(
    (theme: any) => theme.isDefault,
  );

  // runtime-config 默认 tokens
  const rc1 = await req('GET', '/site/runtime-config', { slug: 'demo' });
  check('runtime-config 200', rc1.status === 200, rc1.status);
  check(
    '运行时 primary 与当前默认主题一致',
    rc1.json?.theme?.tokens?.primary === expectedDefaultTheme?.tokens?.primary,
    rc1.json?.theme?.tokens,
  );
  check(
    '运行时 bg 与当前默认主题一致',
    rc1.json?.theme?.tokens?.bg === expectedDefaultTheme?.tokens?.bg,
    rc1.json?.theme?.tokens,
  );
  check('template.key=b2b-classic', rc1.json?.template?.key === 'b2b-classic', rc1.json?.template);

  // 列主题
  const themes = await req('GET', '/admin/themes', { token: ownerToken, slug: 'demo' });
  check('列主题 200', themes.status === 200, themes.status);

  // 新建主题(不同 tokens)
  const newTheme = await req('POST', '/admin/themes', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'Green Theme', templateKey: 'b2b-classic', tokens: { primary: '#10B981', bg: '#111827' } },
  });
  check('新建主题 201', newTheme.status === 201, newTheme.status);
  const newThemeId = newTheme.json?.id;

  // 切换 activeThemeId
  const patchSite = await req('PATCH', '/admin/site', {
    token: ownerToken,
    slug: 'demo',
    body: { activeThemeId: newThemeId },
  });
  check('切换 activeThemeId 200', patchSite.status === 200, patchSite.status);
  check('site.activeThemeId 已更新', patchSite.json?.activeThemeId === newThemeId);

  // runtime-config 返回新主题 tokens
  const rc2 = await req('GET', '/site/runtime-config', { slug: 'demo' });
  check('切换后 primary=#10B981', rc2.json?.theme?.tokens?.primary === '#10B981', rc2.json?.theme?.tokens);

  // 安全:原型污染键被拒 (constructor / prototype 不会被 body-parser 剥离,是真实向量)
  const protoC = await req('POST', '/admin/themes', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'Evil', templateKey: 'b2b-classic', tokens: { constructor: 'x', primary: '#fff' } },
  });
  check('原型污染键 constructor 被拒(400)', protoC.status === 400, protoC.status);

  const protoP = await req('POST', '/admin/themes', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'Evil', templateKey: 'b2b-classic', tokens: { prototype: 'x', primary: '#fff' } },
  });
  check('原型污染键 prototype 被拒(400)', protoP.status === 400, protoP.status);

  // 安全:CSS/XSS 注入值被拒
  const xss = await req('POST', '/admin/themes', {
    token: ownerToken,
    slug: 'demo',
    body: { name: 'Evil2', templateKey: 'b2b-classic', tokens: { primary: 'red;}body{background:url(javascript:alert(1))' } },
  });
  check('CSS 注入值被拒(400)', xss.status === 400, xss.status);

  // 切回默认主题:确定性地查 isDefault 主题并切回,不依赖捕获的 rc1.site.activeThemeId(脏 DB 不可靠)
  await resetToDefaultTheme(ownerToken, 'demo');

  // 验证恢复生效:runtime-config 的 primary 已回到默认 #2A4FDD
  const rcRestore = await req('GET', '/site/runtime-config', { slug: 'demo' });
  check(
    '切回默认后 primary 恢复',
    rcRestore.json?.theme?.tokens?.primary === expectedDefaultTheme?.tokens?.primary,
    rcRestore.json?.theme?.tokens,
  );

  console.log('=== Phase3 / 站点语言配置 (A) ===');
  // PATCH locales + defaultLocale
  const patchLocales = await req('PATCH', '/admin/site', {
    token: ownerToken,
    slug: 'demo',
    body: { defaultLocale: 'en', locales: ['zh', 'en', 'zh', 'ja'] },
  });
  check('PATCH 语言配置 200', patchLocales.status === 200, patchLocales.status);
  check('site.defaultLocale=en', patchLocales.json?.defaultLocale === 'en', patchLocales.json?.defaultLocale);
  check(
    'site.locales 去重保序=[zh,en,ja]',
    JSON.stringify(patchLocales.json?.locales) === JSON.stringify(['zh', 'en', 'ja']),
    patchLocales.json?.locales,
  );

  // GET /admin/site 回读语言配置
  const siteGet = await req('GET', '/admin/site', { token: ownerToken, slug: 'demo' });
  check('GET /admin/site 含 defaultLocale=en', siteGet.json?.defaultLocale === 'en', siteGet.json?.defaultLocale);
  check(
    'GET /admin/site 含 locales=[zh,en,ja]',
    JSON.stringify(siteGet.json?.locales) === JSON.stringify(['zh', 'en', 'ja']),
    siteGet.json?.locales,
  );

  // runtime-config 公开返回语言配置
  const rcLocales = await req('GET', '/site/runtime-config', { slug: 'demo' });
  check('runtime-config site.defaultLocale=en', rcLocales.json?.site?.defaultLocale === 'en', rcLocales.json?.site?.defaultLocale);
  check(
    'runtime-config site.locales=[zh,en,ja]',
    JSON.stringify(rcLocales.json?.site?.locales) === JSON.stringify(['zh', 'en', 'ja']),
    rcLocales.json?.site?.locales,
  );

  // defaultLocale 不在 locales 内时自动并入
  const patchAutoMerge = await req('PATCH', '/admin/site', {
    token: ownerToken,
    slug: 'demo',
    body: { defaultLocale: 'fr', locales: ['zh', 'en'] },
  });
  check('defaultLocale 自动并入 locales', Array.isArray(patchAutoMerge.json?.locales) && patchAutoMerge.json.locales.includes('fr'), patchAutoMerge.json?.locales);

  // 非法 locale 被拒
  const badLocale = await req('PATCH', '/admin/site', {
    token: ownerToken,
    slug: 'demo',
    body: { locales: ['zh', 'EN_US!'] },
  });
  check('非法 locale 被拒(400)', badLocale.status === 400, badLocale.status);

  // 还原:切回 zh 默认,避免污染后续断言
  await req('PATCH', '/admin/site', {
    token: ownerToken,
    slug: 'demo',
    body: { defaultLocale: 'zh', locales: ['zh'] },
  });

  console.log('=== 搭站 / 导航菜单 headerNav/footerNav ===');
  // PATCH 写入导航:含站内相对 + 外链 + 一项非法 url(应被拒)
  const patchNavBad = await req('PATCH', '/admin/site', {
    token: ownerToken,
    slug: 'demo',
    body: {
      headerNav: [
        { label: '首页', url: '/' },
        { label: '危险', url: 'javascript:alert(1)' },
      ],
    },
  });
  check('非法 nav url(javascript:)被拒(400)', patchNavBad.status === 400, patchNavBad.status);

  // 合法导航写入成功
  const patchNav = await req('PATCH', '/admin/site', {
    token: ownerToken,
    slug: 'demo',
    body: {
      headerNav: [
        { label: '首页', url: '/' },
        { label: '关于', url: '/about' },
        { label: '外链', url: 'https://example.com' },
      ],
      footerNav: [{ label: '隐私', url: '/privacy' }],
    },
  });
  check('PATCH 导航 200', patchNav.status === 200, patchNav.status);
  check(
    'headerNav 写入 3 项',
    Array.isArray(patchNav.json?.headerNav) && patchNav.json.headerNav.length === 3,
    patchNav.json?.headerNav,
  );
  check(
    'headerNav[1]=关于//about',
    patchNav.json?.headerNav?.[1]?.label === '关于' && patchNav.json?.headerNav?.[1]?.url === '/about',
    patchNav.json?.headerNav?.[1],
  );
  check(
    'footerNav 写入 1 项',
    Array.isArray(patchNav.json?.footerNav) && patchNav.json.footerNav.length === 1,
    patchNav.json?.footerNav,
  );

  // GET /admin/site 回读导航
  const siteNavGet = await req('GET', '/admin/site', { token: ownerToken, slug: 'demo' });
  check(
    'GET /admin/site 含 headerNav 3 项',
    Array.isArray(siteNavGet.json?.headerNav) && siteNavGet.json.headerNav.length === 3,
    siteNavGet.json?.headerNav,
  );

  // runtime-config 公开带出导航
  const rcNav = await req('GET', '/site/runtime-config', { slug: 'demo' });
  check(
    'runtime-config site.headerNav 3 项',
    Array.isArray(rcNav.json?.site?.headerNav) && rcNav.json.site.headerNav.length === 3,
    rcNav.json?.site?.headerNav,
  );
  check(
    'runtime-config site.footerNav 1 项',
    Array.isArray(rcNav.json?.site?.footerNav) && rcNav.json.site.footerNav.length === 1,
    rcNav.json?.site?.footerNav,
  );

  // 协议相对 url(//evil.com)被拒
  const patchProtoRel = await req('PATCH', '/admin/site', {
    token: ownerToken,
    slug: 'demo',
    body: { headerNav: [{ label: '钓鱼', url: '//evil.com' }] },
  });
  check('协议相对 url(//)被拒(400)', patchProtoRel.status === 400, patchProtoRel.status);

  // 清空导航(空数组回写),避免污染后续
  await req('PATCH', '/admin/site', {
    token: ownerToken,
    slug: 'demo',
    body: { headerNav: [], footerNav: [] },
  });

  console.log('=== T1.2 / 平台模板 ===');
  const tpls = await req('GET', '/platform/templates', { token: adminToken });
  check('平台列模板 200', tpls.status === 200, tpls.status);
  check('含 2 个模板', Array.isArray(tpls.json) && tpls.json.length >= 2, tpls.json?.length);

  console.log('=== Phase1 批次一 / 租户层模板列表 ===');
  // 租户 OWNER 列已上架模板
  const adminTpls = await req('GET', '/admin/templates', { token: ownerToken, slug: 'demo' });
  check('租户列模板 200', adminTpls.status === 200, adminTpls.status);
  check('租户模板均已上架', Array.isArray(adminTpls.json) && adminTpls.json.every((t: any) => t.isPublished === true), adminTpls.json);
  check('含 b2b-classic', Array.isArray(adminTpls.json) && adminTpls.json.some((t: any) => t.key === 'b2b-classic'));
  check('含 shop-modern', Array.isArray(adminTpls.json) && adminTpls.json.some((t: any) => t.key === 'shop-modern'));
  // 无 token 被拒
  const tplNoAuth = await req('GET', '/admin/templates', { slug: 'demo' });
  check('无 token 列模板被拒(401)', tplNoAuth.status === 401, tplNoAuth.status);
  // 平台 token(非租户成员)被拒
  const tplPlatform = await req('GET', '/admin/templates', { token: adminToken, slug: 'demo' });
  check('平台 token 列租户模板被拒(403)', tplPlatform.status === 403, tplPlatform.status);
  // 越权 slug 被拒
  const tplCross = await req('GET', '/admin/templates', { token: ownerToken, slug: slug2 });
  check('demo token + 他人 slug 列模板被拒(403)', tplCross.status === 403, tplCross.status);

  console.log('=== T1.3 / 媒体库 ===');

  // 元数据回写(无文件路线)
  const mediaMeta = await req('POST', '/admin/media', {
    token: ownerToken,
    slug: 'demo',
    body: { url: '/uploads/demo/sample.png', mimeType: 'image/png', alt: 'a sample alt', width: 100, height: 80, size: 1234 },
  });
  check('媒体元数据回写 201', mediaMeta.status === 201, mediaMeta.status);
  check('返回 url', mediaMeta.json?.url === '/uploads/demo/sample.png', mediaMeta.json);
  check('alt 可写可读', mediaMeta.json?.alt === 'a sample alt', mediaMeta.json);

  // multipart 上传一张真实图片
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  );
  const form = new FormData();
  form.append('file', new Blob([png], { type: 'image/png' }), 'pixel.png');
  form.append('alt', 'uploaded pixel');
  const upRes = await fetch(`${BASE}/admin/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ownerToken}`, 'x-tenant-slug': 'demo' },
    body: form as any,
  });
  const upJson: any = await upRes.json().catch(() => null);
  check('图片上传 201', upRes.status === 201, upRes.status);
  check('上传返回 url', typeof upJson?.url === 'string' && upJson.url.startsWith('/uploads/'), upJson);
  check('上传 alt 可读', upJson?.alt === 'uploaded pixel', upJson);

  // 该 url 可静态访问
  if (upJson?.url) {
    const fileRes = await fetch(`${BASE}${upJson.url}`);
    check('上传文件可静态访问 200', fileRes.status === 200, fileRes.status);
  }

  // 列媒体
  const mediaList = await req('GET', '/admin/media', { token: ownerToken, slug: 'demo' });
  check('列媒体 200', mediaList.status === 200, mediaList.status);
  check('媒体列表非空', Array.isArray(mediaList.json) && mediaList.json.length >= 2, mediaList.json?.length);

  // 跨租户隔离:用 demo token 列媒体应只见 demo 的(不见 slug2 的)
  // slug2 还没上传任何媒体,这里验证 demo 列表里没有 slug2 url
  check('媒体列表均属本租户', Array.isArray(mediaList.json) && mediaList.json.every((m: any) => !m.url.includes(slug2)));

  console.log('\n========================================');
  console.log(`结果: ${pass} 通过, ${fail} 失败`);
  console.log('========================================');
  if (fail > 0) process.exit(1);
}

main().catch((e) => {
  console.error('测试脚本异常:', e);
  process.exit(1);
});
