// 内容闭环 e2e(增长第二期)。
//
// 这一期的产品承诺是"自动写文章,但绝不编造"。所以测试的重心不是"能不能写出来",
// 而是**该拦的地方拦没拦住**:
//   - 素材不足 → 不生成,不发布
//   - 没接搜索数据 → 不让开自动化
//   - 模型编造了无出处的参数 → 核验判不达标,**即使是无人值守也不自动发**
//   - 审批档 → 达标也不自动发,必须人点
//   - 生成后老板把自动化关了 → 到点不发(不能拿旧决定继续发)
//
// AI 走 stub(未配 provider key 时的既有惯例),stub 是确定性的,并留了一个
// 显式的"不守规矩"缝(标题含 __FABRICATE__)来模拟模型编造。
// Prisma 直连仅用于建测试夹具与模拟外部供应商状态(域名 ACTIVE),业务断言一律走 HTTP。
//
// 前提:API 已起在 http://localhost:3001(建议带 THROTTLE_DISABLED=1),DB 已 seed。
// 运行: tsx test/content-automation.e2e.ts
import { PrismaClient } from '@prisma/client';

const BASE = process.env.API_BASE ?? 'http://localhost:3001';
const prisma = new PrismaClient();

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

const login = (email: string, password: string) =>
  req('POST', '/auth/login', { body: { email, password } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// 生成/发布都走队列,断言前必须等队列排空,否则会把"还没跑"误判成"没执行"。
async function waitJobs(ms = 90_000): Promise<boolean> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const left = await prisma.backgroundJob.count({
      where: {
        type: { in: ['growth.draft-generate', 'growth.auto-publish'] },
        status: { in: ['PENDING', 'RUNNING'] },
      },
    });
    if (left === 0) return true;
    await sleep(800);
  }
  return false;
}

async function main() {
  const uniq = Math.random().toString(36).slice(2, 7);
  const pw = 'contentpass12345';

  console.log('=== 准备租户 ===');
  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  // A:资料齐全的正常租户;B:资料很少的租户(验证"素材不足就不写")
  const slugA = `ca-a-${uniq}`;
  const slugB = `ca-b-${uniq}`;
  for (const slug of [slugA, slugB]) {
    const r = await req('POST', '/platform/tenants', {
      token: adminToken,
      body: { slug, name: `内容自动化 ${slug}`, ownerEmail: `${slug}@demo.com`, ownerPassword: pw },
    });
    check(`开通租户 ${slug}`, r.status === 201, r.json ?? r.status);
  }
  const ownerA: string = (await login(`${slugA}@demo.com`, pw)).json?.token;
  const ownerB: string = (await login(`${slugB}@demo.com`, pw)).json?.token;

  const listed = await req('GET', '/platform/tenants', { token: adminToken });
  const allTenants = Array.isArray(listed.json) ? listed.json : (listed.json?.items ?? []);
  const idOf = (slug: string) => allTenants.find((t: any) => t.slug === slug)?.id as string;
  for (const slug of [slugA, slugB]) {
    await req('PATCH', `/platform/subscriptions/${idOf(slug)}`, {
      token: adminToken,
      body: { planKey: 'pro', idempotencyKey: `ca-${slug}` },
    });
  }
  const tenantA = idOf(slugA);
  const foreignCategory = await req('POST', '/admin/post-categories', {
    token: ownerB,
    slug: slugB,
    body: { name: 'B only category', slug: `b-only-${uniq}` },
  });
  check('B 站跨租户测试分类已建立', foreignCategory.status === 201, foreignCategory);

  // 生成整篇文章要走 AiGateway 计量扣费,新租户余额为 0 会直接 402。
  // 充够额度,否则测的就变成"没钱"而不是"核验拦不拦得住"。
  const grant = await req('POST', `/platform/tenants/${tenantA}/ai-credits`, {
    token: adminToken,
    body: { amount: 100000 },
  });
  check('给 A 站充 AI 额度', grant.status === 200 || grant.status === 201, grant.json ?? grant.status);

  console.log('=== 未接搜索数据时不让开自动化 ===');
  const cfg0 = await req('GET', '/admin/content-automation', { token: ownerA, slug: slugA });
  check('配置可读', cfg0.status === 200, cfg0.status);
  check('默认关闭', cfg0.json?.enabled === false, cfg0.json);
  check('默认审批档', cfg0.json?.mode === 'APPROVAL', cfg0.json?.mode);
  check(
    '提示先接搜索数据',
    (cfg0.json?.blockedReason ?? '').includes('搜索数据'),
    cfg0.json?.blockedReason,
  );
  const openBlocked = await req('PATCH', '/admin/content-automation', {
    token: ownerA, slug: slugA, body: { enabled: true },
  });
  check('未接数据时开启 → 400', openBlocked.status === 400, openBlocked.status);

  console.log('=== 备好 A 站:域名 + 已发布页面 + 有规格的产品 ===');
  const hostA = `${slugA}.example.test`;
  await req('POST', '/admin/domains', { token: ownerA, slug: slugA, body: { hostname: hostA } });
  await prisma.domain.update({ where: { hostname: hostA }, data: { status: 'ACTIVE' } });
  const pageA = await req('POST', '/admin/pages', {
    token: ownerA, slug: slugA, body: { title: '关于我们', slug: `about-${uniq}`, content: '正文' },
  });
  await req('PATCH', `/admin/pages/${pageA.json?.id}/status`, {
    token: ownerA, slug: slugA, body: { status: 'PUBLISHED' },
  });

  // 造够事实:3 个产品 × (标题+描述+多条规格+MOQ+交期) 轻松过 8 条门槛。
  for (let i = 1; i <= 3; i++) {
    const p = await req('POST', '/admin/products', {
      token: ownerA, slug: slugA,
      body: {
        title: `重磅卫衣 ${i}`,
        slug: `hoodie-${i}-${uniq}`,
        description: `面向欧美批发市场的重磅卫衣 ${i}`,
        moq: 100 * i,
        leadTime: `${20 + i} 天`,
        specs: [
          { label: '克重', value: `${300 + i * 10}gsm` },
          { label: '成分', value: '80% 棉 20% 涤' },
        ],
        variants: [
          { sku: `HD-${i}-${uniq}`, attrs: { color: 'black', size: 'M' }, basePrice: `${8 + i}.00` },
        ],
      },
    });
    check(`建产品 ${i}`, p.status === 201, p.json ?? p.status);
    await req('PATCH', `/admin/products/${p.json?.id}/status`, {
      token: ownerA, slug: slugA, body: { status: 'PUBLISHED' },
    });
  }

  console.log('=== 接入搜索数据并等回补 ===');
  // 账号池要有容量,否则接入会 409。
  const pool = await req('GET', '/platform/gsc-accounts', { token: adminToken });
  const hasCapacity = (pool.json ?? []).some(
    (a: any) => a.status === 'ACTIVE' && a.propertyCount < a.maxProperties,
  );
  if (!hasCapacity) {
    await req('POST', '/platform/gsc-accounts', {
      token: adminToken,
      body: {
        email: `ca-pool-${uniq}@platform.test`,
        refreshToken: `fake-refresh-${uniq}`,
        maxProperties: 50,
      },
    });
  }
  const connect = await req('POST', '/admin/insights/connect', { token: ownerA, slug: slugA });
  check('接入搜索数据 200', connect.status === 200, connect.json ?? connect.status);

  // 等验证 + 回补(GSC 那边的任务)。
  const gscDeadline = Date.now() + 90_000;
  let gscReady = false;
  while (Date.now() < gscDeadline) {
    const left = await prisma.backgroundJob.count({
      where: {
        type: { in: ['growth.gsc-verify', 'growth.gsc-sync'] },
        status: { in: ['PENDING', 'RUNNING'] },
      },
    });
    const rows = await prisma.gscKeywordDaily.count({ where: { tenantId: tenantA } });
    if (left === 0 && rows > 0) { gscReady = true; break; }
    await sleep(1000);
  }
  check('搜索数据已就绪', gscReady, '回补未在限时内完成');

  console.log('=== 现在可以开自动化了 ===');
  const cfg1 = await req('GET', '/admin/content-automation', { token: ownerA, slug: slugA });
  check('不再有阻塞原因', !cfg1.json?.blockedReason, cfg1.json?.blockedReason);

  console.log('=== 权限:EDITOR 不能改自动化配置 ===');
  const editorEmail = `ca-editor-${uniq}@demo.com`;
  await req('POST', '/admin/members/invite', {
    token: ownerA, slug: slugA,
    body: { email: editorEmail, role: 'EDITOR', initialPassword: pw },
  });
  const editorToken: string = (await login(editorEmail, pw)).json?.token;
  const editorPatch = await req('PATCH', '/admin/content-automation', {
    token: editorToken, slug: slugA, body: { enabled: true },
  });
  check('EDITOR 改配置 → 403', editorPatch.status === 403, editorPatch.status);
  const editorRead = await req('GET', '/admin/content-automation', {
    token: editorToken, slug: slugA,
  });
  check('EDITOR 可读配置', editorRead.status === 200, editorRead.status);

  console.log('=== 参数校验 ===');
  const badWeek = await req('PATCH', '/admin/content-automation', {
    token: ownerA, slug: slugA, body: { postsPerWeek: 99 },
  });
  check('每周篇数超范围 → 400', badWeek.status === 400, badWeek.status);
  const badCoverage = await req('PATCH', '/admin/content-automation', {
    token: ownerA, slug: slugA, body: { minFactCoverage: 10 },
  });
  check('覆盖率下限低于 60 → 400', badCoverage.status === 400, badCoverage.status);
  check(
    '并说明这是核心承诺不可关',
    (badCoverage.json?.message ?? '').includes('60'),
    badCoverage.json?.message,
  );

  console.log('=== 审批档:达标也不自动发 ===');
  const setApproval = await req('PATCH', '/admin/content-automation', {
    token: ownerA, slug: slugA,
    body: { enabled: true, mode: 'APPROVAL', postsPerWeek: 2, lang: 'zh' },
  });
  check('开启审批档 200', setApproval.status === 200, setApproval.json ?? setApproval.status);
  check('已启用', setApproval.json?.enabled === true, setApproval.json);

  const plan1 = await req('POST', '/admin/content-automation/plan', {
    token: ownerA, slug: slugA, body: { limit: 2 },
  });
  check('立项 200', plan1.status === 200, plan1.json ?? plan1.status);
  check('确实立了项', (plan1.json?.created ?? 0) > 0, plan1.json);

  check('生成任务已排空', await waitJobs(), '生成任务超时');

  const topics1 = await req('GET', '/admin/content-automation/topics', {
    token: ownerA, slug: slugA,
  });
  check('选题列表 200', topics1.status === 200, topics1.status);
  const first = topics1.json?.items?.[0];
  check('草稿已生成', !!first?.postId, first);
  check('审批档下停在待审', first?.status === 'NEEDS_REVIEW', first?.status);
  check('给出了事实覆盖率', typeof first?.factCoverage === 'number', first?.factCoverage);
  // 这里**不能**断言"必然零未核验":选题标题来自机会词,而有些词自带数字
  // (如 "iso 9001 flange")。标题里出现站内查不到的规格被拦下来是**正确行为**,
  // 不是缺陷。所以只断言两者自洽:没有未核验项时覆盖率必须是满分。
  check(
    '核验结论自洽(无未核验项 ⇒ 覆盖率满分)',
    (first?.unverified ?? []).length > 0 || first?.factCoverage === 100,
    { unverified: first?.unverified, coverage: first?.factCoverage },
  );

  // 草稿必须是真实 Post 且处于草稿态 —— 不能悄悄就上线了。
  const draftPost = first?.postId
    ? await prisma.post.findFirst({
        where: { id: first.postId, tenantId: tenantA },
        select: { status: true, content: true },
      })
    : null;
  check('草稿态未发布', draftPost?.status === 'DRAFT', draftPost?.status);
  check(
    '对外正文已剥掉引用标记',
    !!draftPost && !draftPost.content.includes('[[f'),
    draftPost?.content?.slice(0, 80),
  );

  console.log('=== 审阅详情能看到出处 ===');
  const detail = await req('GET', `/admin/content-automation/topics/${first?.id}`, {
    token: ownerA, slug: slugA,
  });
  check('详情 200', detail.status === 200, detail.status);
  check('带标注正文', (detail.json?.annotatedBody ?? '').includes('[[f'), detail.json?.annotatedBody?.slice(0, 80));
  check('带事实清单', (detail.json?.factsUsed ?? []).length > 0, detail.json?.factsUsed?.length);
  check(
    '事实带来源指针',
    !!detail.json?.factsUsed?.[0]?.source?.type,
    detail.json?.factsUsed?.[0],
  );

  console.log('=== 人工批准后才真的发布 ===');
  const approve = await req('POST', `/admin/content-automation/topics/${first?.id}/approve`, {
    token: ownerA, slug: slugA,
  });
  check('批准 200', approve.status === 200, approve.json ?? approve.status);
  check('状态转为已发布', approve.json?.status === 'PUBLISHED', approve.json?.status);
  const publishedPost = first?.postId
    ? await prisma.post.findUnique({
        where: { id: first.postId },
        select: { status: true, publishedSlug: true, publishedSnapshot: true },
      })
    : null;
  check('文章确实发布了', publishedPost?.status === 'PUBLISHED', publishedPost?.status);
  // 走正规发布路径才有快照;直接改 status 的话这里会是空,前台行为就和手动发的不一致。
  check('发布快照已固定', !!publishedPost?.publishedSlug && !!publishedPost?.publishedSnapshot, {
    slug: publishedPost?.publishedSlug,
    hasSnapshot: !!publishedPost?.publishedSnapshot,
  });

  console.log('=== 无人值守 + 达标 → 自动发布 ===');
  await req('PATCH', '/admin/content-automation', {
    token: ownerA, slug: slugA, body: { mode: 'UNATTENDED' },
  });
  // 模拟修复上线前已经存在的历史脏配置：业务断言仍走公开生成链路。
  await prisma.contentAutomation.update({
    where: { tenantId: tenantA },
    data: { categoryId: foreignCategory.json?.id },
  });
  // 用一个标题不含数字的选题夹具,走完全相同的生成 → 核验 → 判定 → 发布链路。
  // 不靠"这批机会词恰好不带数字"来碰运气,否则这条断言会时绿时红。
  const cleanTopic = await prisma.topicCandidate.create({
    data: {
      tenantId: tenantA,
      sourceQuery: `__clean-probe-${uniq}`,
      sourceImpressions: 600,
      sourcePosition: 9,
      title: '定制卫衣的采购条件说明',
      angle: '采购条件透明化',
      score: 85,
    },
  });
  await prisma.backgroundJob.create({
    data: {
      type: 'growth.draft-generate',
      payload: { tenantId: tenantA, candidateId: cleanTopic.id },
      idempotencyKey: `growth.draft-generate:${cleanTopic.id}`,
      tenantId: tenantA,
      maxAttempts: 3,
    },
  });
  check('无人值守任务排空', await waitJobs(), '任务超时');

  const cleanAfter = await req('GET', `/admin/content-automation/topics/${cleanTopic.id}`, {
    token: ownerA, slug: slugA,
  });
  check('达标(零未核验)', (cleanAfter.json?.unverified ?? []).length === 0, cleanAfter.json?.unverified);
  check('覆盖率满分', cleanAfter.json?.factCoverage === 100, cleanAfter.json?.factCoverage);
  check('**无人干预自动发布了**', cleanAfter.json?.status === 'PUBLISHED', cleanAfter.json?.status);
  const autoPost = cleanAfter.json?.postId
    ? await prisma.post.findUnique({
        where: { id: cleanAfter.json.postId },
        select: {
          status: true,
          publishedSlug: true,
          publishedSnapshot: true,
          categories: { select: { id: true } },
        },
      })
    : null;
  check(
    '历史脏配置不会把 B 站分类挂到 A 站文章',
    !autoPost?.categories.some((category) => category.id === foreignCategory.json?.id),
    autoPost?.categories,
  );
  await prisma.contentAutomation.update({
    where: { tenantId: tenantA },
    data: { categoryId: null },
  });
  check('文章真的上线了', autoPost?.status === 'PUBLISHED', autoPost?.status);
  check(
    '自动发布同样固定了发布快照',
    !!autoPost?.publishedSlug && !!autoPost?.publishedSnapshot,
    { slug: autoPost?.publishedSlug, hasSnapshot: !!autoPost?.publishedSnapshot },
  );

  console.log('=== 核心:模型编造 → 无人值守也不自动发 ===');
  // 直接建一个带"不守规矩"标记的选题夹具,再走真实生成任务。
  // 走的是和线上完全相同的生成 → 核验 → 判定路径,只有模型行为被换成了会编造的那种。
  const fabricated = await prisma.topicCandidate.create({
    data: {
      tenantId: tenantA,
      sourceQuery: `__fabricate-probe-${uniq}`,
      sourceImpressions: 500,
      sourcePosition: 12,
      title: `重磅卫衣选型指南 __FABRICATE__`,
      angle: '参数对比',
      score: 80,
    },
  });
  await prisma.backgroundJob.create({
    data: {
      type: 'growth.draft-generate',
      payload: { tenantId: tenantA, candidateId: fabricated.id },
      idempotencyKey: `growth.draft-generate:${fabricated.id}`,
      tenantId: tenantA,
      maxAttempts: 3,
    },
  });
  check('编造用例任务排空', await waitJobs(), '任务超时');

  const fab = await req('GET', `/admin/content-automation/topics/${fabricated.id}`, {
    token: ownerA, slug: slugA,
  });
  check('核验抓到未核验断言', (fab.json?.unverified ?? []).length > 0, fab.json?.unverified);
  check(
    '标记为无出处断言',
    fab.json?.unverified?.some((u: any) => u.reason === 'UNCITED_CLAIM'),
    fab.json?.unverified,
  );
  check('覆盖率被拉低到 100 以下', (fab.json?.factCoverage ?? 100) < 100, fab.json?.factCoverage);
  check('**没有自动发布**,退回待审', fab.json?.status === 'NEEDS_REVIEW', fab.json?.status);
  // 注意:id 为空时 findFirst 会匹配到**任意一行**,断言就指向了别的文章。
  // 显式要求 postId 存在,拿不到就直接判失败,而不是拿一行不相干的数据继续断言。
  check('编造用例生成了草稿', !!fab.json?.postId, fab.json);
  const fabPost = fab.json?.postId
    ? await prisma.post.findUnique({
        where: { id: fab.json.postId },
        select: { status: true, content: true },
      })
    : null;
  check('对应文章仍是草稿', fabPost?.status === 'DRAFT', fabPost?.status);
  check(
    '编造的那句确实进了草稿(所以拦截发生在发布闸门而非静默删改)',
    !!fabPost && fabPost.content.includes('200'),
    fabPost?.content?.slice(-120),
  );

  console.log('=== 生成后关掉自动化 → 到点不发 ===');
  const late = await prisma.topicCandidate.create({
    data: {
      tenantId: tenantA,
      sourceQuery: `__late-probe-${uniq}`,
      sourceImpressions: 400,
      sourcePosition: 11,
      title: '交期与起订量说明',
      angle: '采购条件',
      score: 70,
      status: 'NEEDS_REVIEW',
      factCoverage: 100,
      unverified: [],
    },
  });
  const latePost = await prisma.post.create({
    data: {
      tenantId: tenantA,
      title: '交期与起订量说明',
      slug: `late-${uniq}`,
      content: '正文',
      status: 'DRAFT',
    },
  });
  await prisma.topicCandidate.update({
    where: { id: late.id },
    data: { postId: latePost.id },
  });
  // 老板在发布任务执行前把自动化关了。
  await req('PATCH', '/admin/content-automation', {
    token: ownerA, slug: slugA, body: { enabled: false },
  });
  await prisma.backgroundJob.create({
    data: {
      type: 'growth.auto-publish',
      payload: { tenantId: tenantA, candidateId: late.id },
      idempotencyKey: `growth.auto-publish:${late.id}`,
      tenantId: tenantA,
      maxAttempts: 3,
    },
  });
  check('发布任务排空', await waitJobs(), '任务超时');
  const lateAfter = await prisma.post.findUnique({
    where: { id: latePost.id },
    select: { status: true },
  });
  check('关掉自动化后不再发布', lateAfter?.status === 'DRAFT', lateAfter?.status);

  console.log('=== 素材不足的租户:不生成也不发 ===');
  const hostB = `${slugB}.example.test`;
  await req('POST', '/admin/domains', { token: ownerB, slug: slugB, body: { hostname: hostB } });
  await prisma.domain.update({ where: { hostname: hostB }, data: { status: 'ACTIVE' } });
  const cfgB = await req('GET', '/admin/content-automation', { token: ownerB, slug: slugB });
  check(
    'B 站因素材不足或未接数据被挡',
    !!cfgB.json?.blockedReason,
    cfgB.json,
  );
  const planB = await req('POST', '/admin/content-automation/plan', {
    token: ownerB, slug: slugB, body: { limit: 1 },
  });
  check('B 站立项数为 0', (planB.json?.created ?? -1) === 0, planB.json);
  check('并说明原因', !!planB.json?.note, planB.json);

  console.log('=== 跨租户隔离 ===');
  const bTopics = await req('GET', '/admin/content-automation/topics', {
    token: ownerB, slug: slugB,
  });
  check('B 看不到 A 的选题', (bTopics.json?.total ?? -1) === 0, bTopics.json?.total);
  const crossRead = await req('GET', `/admin/content-automation/topics/${fabricated.id}`, {
    token: ownerB, slug: slugB,
  });
  check('B 直接取 A 的选题 id → 404', crossRead.status === 404, crossRead.status);
  const crossSlug = await req('GET', '/admin/content-automation/topics', {
    token: ownerB, slug: slugA,
  });
  check('B token 带 A 的 slug → 拒', [401, 403].includes(crossSlug.status), crossSlug.status);

  console.log('=== 否决过的词不再重复立项 ===');
  const pendingList = await req('GET', '/admin/content-automation/topics?status=NEEDS_REVIEW', {
    token: ownerA, slug: slugA,
  });
  const toReject = pendingList.json?.items?.[0];
  if (toReject) {
    const rej = await req('POST', `/admin/content-automation/topics/${toReject.id}/reject`, {
      token: ownerA, slug: slugA,
    });
    check('否决 200', rej.status === 200, rej.status);
    check('状态为已否决', rej.json?.status === 'REJECTED', rej.json?.status);
    const replan = await req('POST', '/admin/content-automation/plan', {
      token: ownerA, slug: slugA, body: { limit: 5 },
    });
    const again = await req('GET', '/admin/content-automation/topics', {
      token: ownerA, slug: slugA,
    });
    const dupes = (again.json?.items ?? []).filter(
      (t: any) => t.sourceQuery === toReject.sourceQuery,
    );
    check('被否的词没有被再次立项', dupes.length === 1, {
      sourceQuery: toReject.sourceQuery,
      count: dupes.length,
      replan: replan.json,
    });
  }

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  await prisma.$disconnect();
  if (fail > 0) process.exit(1);
}

main().catch(async (e) => {
  console.error('测试脚本异常:', e);
  await prisma.$disconnect();
  process.exit(1);
});
