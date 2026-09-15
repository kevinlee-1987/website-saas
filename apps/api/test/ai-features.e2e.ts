// 自测脚本:验收剩余 4 个 AI 功能(translate / generate-site / image / site/ai-chat)。
// 全部经 AiGateway 计量/扣费;stub 模式即可跑通(无需真 key)。
// 前提:API 已起在 http://localhost:3001,DB 已 seed,AiModule 已接进 app.module。
// 运行(由 Commander 整合后):tsx test/ai-features.e2e.ts
// 本 sub-agent 不自行启动 :3001,仅保证编译通过。

const BASE = process.env.API_BASE ?? 'http://localhost:3001';

import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

// 人工开通的新账号默认赠一笔体验额度(tenant.service:TRIAL_AI_CREDITS,默认 1000)。
// 「额度不足」系列用例需要确定的 0 起点:先验证赠送到账,再直接把余额清零
// (平台充值接口只收正整数,没有"扣到 0"的 API,这里只能走库)。
const TRIAL_CREDITS = Number(process.env.TRIAL_AI_CREDITS ?? 1000);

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

async function login(email: string, password: string) {
  return req('POST', '/auth/login', { body: { email, password } });
}

async function main() {
  console.log('=== 登录 / 准备租户 ===');
  const adminLogin = await login((process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com'), (process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me'));
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const ownerLogin = await login('owner@demo.com', 'demo1234');
  check('demo owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken: string = ownerLogin.json?.token;
  const demoSlug = 'demo';

  const tenants = await req('GET', '/platform/tenants', { token: adminToken });
  const demo = (tenants.json ?? []).find((t: any) => t.slug === demoSlug);
  check('找到 demo 租户', !!demo, tenants.status);
  const demoId: string = demo?.id;

  // 第二租户(跨租户隔离 + 额度不足场景)
  const slug2 = 'aifq-' + Math.random().toString(36).slice(2, 7);
  const create2 = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: {
      slug: slug2,
      name: 'AI Features QA',
      ownerEmail: `o-${slug2}@demo.com`,
      plan: 'pro',
      ownerPassword: 'qapass12345',
    },
  });
  check('开通第二租户', create2.status === 201 || create2.status === 200, create2.status);
  const tenant2Id: string = create2.json?.id;
  const owner2Login = await login(`o-${slug2}@demo.com`, 'qapass12345');
  const owner2Token: string = owner2Login.json?.token;

  const balTrial = await req('GET', '/admin/ai/balance', { token: owner2Token, slug: slug2 });
  check(
    `新开租户到账体验额度 ${TRIAL_CREDITS}`,
    balTrial.status === 200 && balTrial.json?.aiCredits === TRIAL_CREDITS,
    balTrial.json,
  );
  await prisma.tenant.update({ where: { id: tenant2Id }, data: { aiCredits: 0 } });

  // Anonymous storefront AI is opt-in for new sites.
  await req('PATCH', '/admin/site', {
    token: ownerToken,
    slug: demoSlug,
    body: { publicAiEnabled: true, publicAiDailyRequestLimit: 10000 },
  });
  await req('PATCH', '/admin/site', {
    token: owner2Token,
    slug: slug2,
    body: { publicAiEnabled: true, publicAiDailyRequestLimit: 10000 },
  });

  // demo 充足额度
  await req('POST', `/platform/tenants/${demoId}/ai-credits`, {
    token: adminToken,
    body: { amount: 1000 },
  });
  const bal0 = await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug });
  const startCredits: number = bal0.json?.aiCredits ?? 0;
  check('demo 起始额度 >= 1000', startCredits >= 1000, startCredits);

  // ============================================================
  console.log('=== 1) translate(EDITOR+,扣费)===');
  const tr = await req('POST', '/admin/ai/translate', {
    token: ownerToken,
    slug: demoSlug,
    body: { text: '这是一段需要翻译的中文文案。', targetLang: 'en' },
  });
  check('translate 200', tr.status === 200, tr.status);
  check('translate 返回 text', typeof tr.json?.text === 'string' && tr.json.text.length > 0, tr.json);

  const balAfterTr = await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug });
  check('translate 后扣费(余额下降)', (balAfterTr.json?.aiCredits ?? 0) < startCredits, balAfterTr.json);

  // ============================================================
  console.log('=== 2) generate-site(ADMIN+,跨模块建草稿)===');
  const prodBefore = await req('GET', '/admin/products', { token: ownerToken, slug: demoSlug });
  const postBefore = await req('GET', '/admin/posts', { token: ownerToken, slug: demoSlug });
  const prodItems0 = Array.isArray(prodBefore.json)
    ? prodBefore.json
    : (prodBefore.json?.items ?? []);
  const postItems0 = Array.isArray(postBefore.json)
    ? postBefore.json
    : (postBefore.json?.items ?? []);
  const prodCount0 = Number(prodBefore.json?.total ?? prodItems0.length);
  const postCount0 = Number(postBefore.json?.total ?? postItems0.length);

  const gen = await req('POST', '/admin/ai/generate-site', {
    token: ownerToken,
    slug: demoSlug,
    body: { businessDesc: '一家做户外露营装备的跨境 B2B 工厂', productCount: 3, postCount: 2 },
  });
  check('generate-site 200', gen.status === 200, gen.status);
  check('generate-site 建 3 产品', gen.json?.productsCreated === 3, gen.json);
  check('generate-site 建 2 文章', gen.json?.postsCreated === 2, gen.json);
  check('generate-site 返 themeId', typeof gen.json?.themeId === 'string' && gen.json.themeId.length > 0, gen.json);
  check('generate-site 返 summary', typeof gen.json?.summary === 'string' && gen.json.summary.length > 0);

  // 产品/文章确实出现在列表(数量增加 3 / 2)
  const prodAfter = await req('GET', '/admin/products', { token: ownerToken, slug: demoSlug });
  const postAfter = await req('GET', '/admin/posts', { token: ownerToken, slug: demoSlug });
  const prodItemsAfter = Array.isArray(prodAfter.json)
    ? prodAfter.json
    : (prodAfter.json?.items ?? []);
  const postItemsAfter = Array.isArray(postAfter.json)
    ? postAfter.json
    : (postAfter.json?.items ?? []);
  check(
    'generate-site 产品出现在列表(+3)',
    Number(prodAfter.json?.total ?? prodItemsAfter.length) === prodCount0 + 3,
    { before: prodCount0, after: prodAfter.json?.total ?? prodItemsAfter.length },
  );
  check(
    'generate-site 文章出现在列表(+2)',
    Number(postAfter.json?.total ?? postItemsAfter.length) === postCount0 + 2,
    { before: postCount0, after: postAfter.json?.total ?? postItemsAfter.length },
  );

  // 主题出现在主题列表
  const themes = await req('GET', '/admin/themes', { token: ownerToken, slug: demoSlug });
  check(
    'generate-site 主题出现在列表',
    Array.isArray(themes.json) && themes.json.some((t: any) => t.id === gen.json?.themeId),
  );

  // 回归(安审 2026-09-16):同一租户再跑一次 —— 蓝图页面已存在按 slug 保留,pagesCreated=0,
  // 但产品/文章照建。此前"部分完成即全额退款"会把这次的 site_gen 额度全退,
  // 重复点生成就能无限白拿 AI 产出。现在:内容有落库就必须计费。
  const balBeforeRepeat = await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug });
  const genAgain = await req('POST', '/admin/ai/generate-site', {
    token: ownerToken,
    slug: demoSlug,
    body: { businessDesc: '一家做户外露营装备的跨境 B2B 工厂', productCount: 3, postCount: 2 },
  });
  const balAfterRepeat = await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug });
  check('重复 generate-site 200', genAgain.status === 200, genAgain.status);
  check('重复 generate-site 仍建出产品', (genAgain.json?.productsCreated ?? 0) > 0, genAgain.json);
  check(
    '重复 generate-site 有内容落库就不退款(余额下降)',
    (balAfterRepeat.json?.aiCredits ?? 0) < (balBeforeRepeat.json?.aiCredits ?? 0),
    { before: balBeforeRepeat.json?.aiCredits, after: balAfterRepeat.json?.aiCredits, result: genAgain.json },
  );
  // 余额下降可能来自文案改写/配图这些单独计量的子调用;真正要盯的是主调用那条 site_gen
  // 用量没有被 refundUsage 清成 0(usage 按时间倒序,最新一条 site_gen 即本次)。
  const usageAfterRepeat = await req('GET', '/admin/ai/usage', { token: ownerToken, slug: demoSlug });
  const latestSiteGen = (Array.isArray(usageAfterRepeat.json) ? usageAfterRepeat.json : []).find(
    (u: any) => u.feature === 'site_gen',
  );
  check(
    '重复 generate-site 的主调用用量未被退成 0',
    !!latestSiteGen && latestSiteGen.creditsConsumed > 0,
    latestSiteGen,
  );

  // EDITOR 不可调 generate-site(需 ADMIN+)—— 这里用更低权限验证;
  // demo owner 是 OWNER,跳过角色降级测试(无 EDITOR 账号),仅验证 ADMIN+ 能调通(已上)。

  // ============================================================
  console.log('=== 3) image(EDITOR+,生图存储,按张扣 20)===');
  const balBeforeImg = await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug });
  const creditsBeforeImg: number = balBeforeImg.json?.aiCredits ?? 0;

  const mediaBefore = await req('GET', '/admin/media', { token: ownerToken, slug: demoSlug });
  const mediaCount0 = Array.isArray(mediaBefore.json) ? mediaBefore.json.length : 0;

  const img = await req('POST', '/admin/ai/image', {
    token: ownerToken,
    slug: demoSlug,
    body: { prompt: '一张露营帐篷的产品图,白底,高清' },
  });
  check('image 200', img.status === 200, img.status);
  check('image 返回 mediaId/url', typeof img.json?.mediaId === 'string' && typeof img.json?.url === 'string', img.json);

  const mediaAfter = await req('GET', '/admin/media', { token: ownerToken, slug: demoSlug });
  check(
    'image 媒体列表含新建资产',
    Array.isArray(mediaAfter.json) &&
      mediaAfter.json.length === mediaCount0 + 1 &&
      mediaAfter.json.some((m: any) => m.id === img.json?.mediaId),
    { before: mediaCount0, after: mediaAfter.json?.length },
  );

  const balAfterImg = await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug });
  const creditsPerImage = Number(process.env.AI_CREDITS_PER_IMAGE) || 20;
  check(
    `image 按张扣 ${creditsPerImage} credits`,
    creditsBeforeImg - (balAfterImg.json?.aiCredits ?? 0) === creditsPerImage,
    { before: creditsBeforeImg, after: balAfterImg.json?.aiCredits },
  );

  // image usage 记录:feature=image, tokensIn/out=0
  const usage = await req('GET', '/admin/ai/usage', { token: ownerToken, slug: demoSlug });
  const imgUsage = Array.isArray(usage.json)
    ? usage.json.find((u: any) => u.feature === 'image')
    : null;
  check(
    'image usage 记录(tokens=0, credits=20)',
    !!imgUsage && imgUsage.tokensIn === 0 && imgUsage.tokensOut === 0 && imgUsage.creditsConsumed === creditsPerImage,
    imgUsage,
  );

  // ============================================================
  console.log('=== 4) /site/ai-chat(公开,烧租户额度,防滥用)===');
  // 公开调用(只需 slug,无需 token)→ 返 reply
  const chat = await req('POST', '/site/ai-chat', {
    slug: demoSlug,
    body: { message: '你们的帐篷起订量是多少?', history: [{ role: 'user', content: '你好' }] },
  });
  check('ai-chat 公开 200', chat.status === 200, chat.status);
  check('ai-chat 返回 reply', typeof chat.json?.reply === 'string' && chat.json.reply.length > 0, chat.json);

  // 缺 slug → 403(未解析租户)
  const chatNoTenant = await req('POST', '/site/ai-chat', {
    body: { message: 'hi' },
  });
  check('ai-chat 缺租户 → 403', chatNoTenant.status === 403, chatNoTenant.status);

  // 跨租户隔离:先快照 demo 当前额度(排除 demo 自身 chat 的消耗),再让 slug2 调用 → demo 应纹丝不动
  const balDemoBeforeS2 = await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug });

  // 额度不足:第二租户(0 额度)→ 返友好 reply,不 402(防刷穿/不暴露内部)
  const chatNoCredit = await req('POST', '/site/ai-chat', {
    slug: slug2,
    body: { message: '有货吗?' },
  });
  check('ai-chat 额度不足仍 200', chatNoCredit.status === 200, chatNoCredit.status);
  check(
    'ai-chat 额度不足返友好 reply(不调用模型/不扣费)',
    typeof chatNoCredit.json?.reply === 'string' && chatNoCredit.json.reply.includes('客服暂不可用'),
    chatNoCredit.json,
  );
  // 第二租户额度仍为 0(没被扣)
  const bal2 = await req('GET', '/admin/ai/balance', { token: owner2Token, slug: slug2 });
  check('ai-chat 额度不足未扣费(仍=0)', (bal2.json?.aiCredits ?? -1) === 0, bal2.json);

  // 跨租户隔离:第二租户 chat 不消耗 demo 额度(demo 额度不受 slug2 调用影响)
  const balDemoNow = await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug });
  check('跨租户隔离:demo 额度不被 slug2 调用影响', (balDemoNow.json?.aiCredits ?? 0) === (balDemoBeforeS2.json?.aiCredits ?? -1), {
    demo: balDemoNow.json?.aiCredits,
    beforeS2: balDemoBeforeS2.json?.aiCredits,
  });

  // 防滥用:message 超长(>2000)→ 400
  const chatTooLong = await req('POST', '/site/ai-chat', {
    slug: demoSlug,
    body: { message: 'x'.repeat(2001) },
  });
  check('ai-chat message 超长 → 400', chatTooLong.status === 400, chatTooLong.status);

  // ============================================================
  console.log('=== 清理 ===');
  // Fixed-price image generation must reserve the full price before any
  // provider/storage/media side effect. A positive balance below the image
  // price is still insufficient and must remain untouched.
  const lowCreditGrant = await req('POST', `/platform/tenants/${tenant2Id}/ai-credits`, {
    token: adminToken,
    body: { amount: 1 },
  });
  check(
    'low-credit tenant funded with 1 credit',
    lowCreditGrant.status === 200 || lowCreditGrant.status === 201,
    lowCreditGrant,
  );
  const lowMediaBefore = await req('GET', '/admin/media', {
    token: owner2Token,
    slug: slug2,
  });
  const lowImage = await req('POST', '/admin/ai/image', {
    token: owner2Token,
    slug: slug2,
    body: { prompt: 'A clean studio product photograph of a metal bottle' },
  });
  check('image rejects balance below full fixed price with 402', lowImage.status === 402, lowImage);
  const lowBalanceAfter = await req('GET', '/admin/ai/balance', {
    token: owner2Token,
    slug: slug2,
  });
  check('failed image reservation refunds partial balance', lowBalanceAfter.json?.aiCredits === 1, lowBalanceAfter);
  const lowMediaAfter = await req('GET', '/admin/media', {
    token: owner2Token,
    slug: slug2,
  });
  check(
    'insufficient image balance creates no media asset',
    Array.isArray(lowMediaBefore.json) &&
      Array.isArray(lowMediaAfter.json) &&
      lowMediaAfter.json.length === lowMediaBefore.json.length,
    { before: lowMediaBefore.json?.length, after: lowMediaAfter.json?.length },
  );

  await req('DELETE', `/platform/tenants/${tenant2Id}`, { token: adminToken });

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
