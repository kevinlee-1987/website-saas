// 自测脚本:验收 AI 网关 + 计量/额度/账本 + 4 文本功能 + 平台充值。
// 前提:API 已起在 http://localhost:3001,DB 已 seed,AiModule 已接进 app.module,
//       且 stub 模式(ANTHROPIC_API_KEY 为空)即可跑通(无需真 key)。
// 运行(由 Commander 整合后):tsx test/ai.e2e.ts
// 本 sub-agent 不自行启动 :3001,仅保证编译通过。

const BASE = process.env.API_BASE ?? 'http://localhost:3001';

import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

// 人工开通的新账号默认赠一笔体验额度(tenant.service:TRIAL_AI_CREDITS,默认 1000)。
// 额度不足 / 并发预留闸这类用例需要一个确定的 0 起点,所以先验证赠送到账,再直接把余额清零
// (平台充值接口只收正整数,没有"扣到 0"的 API,这里只能走库)。
const TRIAL_CREDITS = Number(process.env.TRIAL_AI_CREDITS ?? 1000);
async function zeroCredits(tenantId: string): Promise<void> {
  await prisma.tenant.update({ where: { id: tenantId }, data: { aiCredits: 0 } });
}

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
  console.log('=== 登录 ===');
  // 平台超管(开通租户 + 充值)
  const adminLogin = await login((process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com'), (process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me'));
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  // 主测试租户 demo(EDITOR+ 的 owner)
  const mainNonce = Math.random().toString(36).slice(2, 9);
  const demoSlug = `ai-main-${mainNonce}`;
  const mainOwnerEmail = `owner-${demoSlug}@demo.com`;
  const mainOwnerPassword = 'ai-main-pass-1234';
  const createMain = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: {
      slug: demoSlug,
      name: 'AI Main QA Tenant',
      ownerEmail: mainOwnerEmail,
      ownerPassword: mainOwnerPassword,
    },
  });
  check('开通一次性 AI 主租户', createMain.status === 201, createMain.status);
  const demoId: string = createMain.json?.id;
  const ownerLogin = await login(mainOwnerEmail, mainOwnerPassword);
  check('AI 主租户 owner 登录 200', ownerLogin.status === 200, ownerLogin.status);
  const ownerToken: string = ownerLogin.json?.token;

  // 第二租户(跨租户隔离)
  const slug2 = 'aiqa-' + Math.random().toString(36).slice(2, 7);
  const create2 = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: {
      slug: slug2,
      name: 'AI QA Tenant',
      ownerEmail: `o-${slug2}@demo.com`,
      ownerPassword: 'qapass12345',
    },
  });
  check('开通第二租户 201/200', create2.status === 201 || create2.status === 200, create2.status);
  const tenant2Id: string = create2.json?.id;
  const owner2Login = await login(`o-${slug2}@demo.com`, 'qapass12345');
  const owner2Token: string = owner2Login.json?.token;

  console.log('=== 新开账号体验额度 ===');
  const balTrial = await req('GET', '/admin/ai/balance', { token: owner2Token, slug: slug2 });
  check(
    `新开租户到账体验额度 ${TRIAL_CREDITS}`,
    balTrial.status === 200 && balTrial.json?.aiCredits === TRIAL_CREDITS,
    balTrial.json,
  );
  await zeroCredits(tenant2Id);

  console.log('=== 平台充值 ===');
  // 给 demo 充值 100 credits → balance 反映
  const grant = await req('POST', `/platform/tenants/${demoId}/ai-credits`, {
    token: adminToken,
    body: { amount: 100 },
  });
  check('充值 100 → 200/201', grant.status === 200 || grant.status === 201, grant.status);
  check('充值返回 aiCredits >= 100', (grant.json?.aiCredits ?? 0) >= 100, grant.json);

  // 充值非正整数被拒(400)
  const badGrant = await req('POST', `/platform/tenants/${demoId}/ai-credits`, {
    token: adminToken,
    body: { amount: 0 },
  });
  check('充值 amount=0 → 400', badGrant.status === 400, badGrant.status);

  // 充值不存在租户 → 404
  const noTenant = await req('POST', '/platform/tenants/no-such-id/ai-credits', {
    token: adminToken,
    body: { amount: 10 },
  });
  check('充值不存在租户 → 404', noTenant.status === 404, noTenant.status);

  console.log('=== balance / usage 起点 ===');
  const bal0 = await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug });
  check('balance 200', bal0.status === 200, bal0.status);
  const startCredits: number = bal0.json?.aiCredits ?? 0;
  check('balance 有余额', startCredits >= 100, startCredits);

  console.log('=== 4 个功能各返结构化结果 + 余额递减 ===');
  const content = await req('POST', '/admin/ai/content', {
    token: ownerToken,
    slug: demoSlug,
    body: { kind: 'marketing', brief: '一款主打续航的无线耳机', tone: '活泼' },
  });
  check('content 200', content.status === 200, content.status);
  check('content 返回 text', typeof content.json?.text === 'string' && content.json.text.length > 0);

  const seo = await req('POST', '/admin/ai/seo', {
    token: ownerToken,
    slug: demoSlug,
    body: { target: 'product', title: '无线降噪耳机' },
  });
  check('seo 200', seo.status === 200, seo.status);
  check(
    'seo 返回 metaTitle/metaDesc/keywords',
    typeof seo.json?.metaTitle === 'string' &&
      typeof seo.json?.metaDesc === 'string' &&
      Array.isArray(seo.json?.keywords),
  );

  const topics = await req('POST', '/admin/ai/topics', {
    token: ownerToken,
    slug: demoSlug,
    body: { industry: '跨境电商', count: 20 }, // 故意超 10,服务端封顶
  });
  check('topics 200', topics.status === 200, topics.status);
  check('topics 封顶 10', Array.isArray(topics.json?.topics) && topics.json.topics.length <= 10);

  const opt = await req('POST', '/admin/ai/product-optimize', {
    token: ownerToken,
    slug: demoSlug,
    body: { title: '保温杯', description: '不锈钢保温杯' },
  });
  check('product-optimize 200', opt.status === 200, opt.status);
  check(
    'product-optimize 返回结构化',
    typeof opt.json?.title === 'string' &&
      typeof opt.json?.description === 'string' &&
      Array.isArray(opt.json?.suggestions),
  );

  const bal1 = await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug });
  check('调用后余额递减', (bal1.json?.aiCredits ?? 0) < startCredits, bal1.json);

  const usage = await req('GET', '/admin/ai/usage', { token: ownerToken, slug: demoSlug });
  check('usage 200', usage.status === 200, usage.status);
  check('usage 有记录(>=4 条)', Array.isArray(usage.json) && usage.json.length >= 4, usage.json?.length);
  check(
    'usage 记录字段完整',
    !!usage.json?.[0] &&
      typeof usage.json[0].feature === 'string' &&
      typeof usage.json[0].model === 'string' &&
      typeof usage.json[0].creditsConsumed === 'number',
  );
  // 多供应商:model 记成 `${provider}:${model}`,便于按供应商对账。
  // stub 模式默认 AI_PROVIDER=claude,故前缀应为 claude:。
  check(
    'usage.model 含 provider 前缀',
    typeof usage.json?.[0]?.model === 'string' && usage.json[0].model.includes(':'),
    usage.json?.[0]?.model,
  );

  console.log('=== 额度扣到 0 → 402 ===');
  // 直接把 demo 余额清零(stub 单次只扣 1~2 分,而前面套件可能已给 demo 充过上千分,
  // 靠循环调用"烧到 0"既慢又不确定),然后一次调用必须在预留阶段被 402 拒。
  await zeroCredits(demoId);
  const drained = await req('POST', '/admin/ai/content', {
    token: ownerToken,
    slug: demoSlug,
    body: { kind: 'article', brief: '耗尽额度测试 '.repeat(20) },
  });
  check('额度耗尽后 → 402', drained.status === 402, drained.status);
  const balDrained = await req('GET', '/admin/ai/balance', { token: ownerToken, slug: demoSlug });
  check('被拒调用不扣费(仍=0)', balDrained.json?.aiCredits === 0, balDrained.json);

  // 回归:并发预留闸(防成本泄漏)。余额此刻为 0 → 充一笔很小的额度,并发发多个昂贵调用。
  // 预留后余额远不足以让全部并发调用各扣一次 → 至少 1 个在预留阶段被 402 拒(不触达 provider),
  // 且最终余额不为负。杜绝「低余额并发下多个调用全部真实命中 provider 只扣 1 次费」的成本泄漏。
  console.log('=== 并发预留闸(成本泄漏回归) ===');
  await req('POST', `/platform/tenants/${demoId}/ai-credits`, {
    token: adminToken,
    body: { amount: 8 },
  });
  const burst = await Promise.all(
    Array.from({ length: 6 }, () =>
      req('POST', '/admin/ai/content', {
        token: ownerToken,
        slug: demoSlug,
        body: { kind: 'article', brief: '并发预留测试 '.repeat(20) },
      }).then((r) => r.status),
    ),
  );
  const rejected = burst.filter((s) => s === 402).length;
  const balAfterBurst = await req('GET', '/admin/ai/balance', {
    token: ownerToken,
    slug: demoSlug,
  });
  const balNow = balAfterBurst.json?.aiCredits ?? 0;
  check('并发:至少 1 个被预留闸 402 拒', rejected >= 1, { burst });
  check('并发:余额不为负', balNow >= 0, { balNow });

  console.log('=== 权限 / 跨租户隔离 ===');
  // 无 token → 401(JwtAuthGuard)
  const noAuth = await req('POST', '/admin/ai/content', {
    slug: demoSlug,
    body: { kind: 'article', brief: 'x' },
  });
  check('无 token → 401', noAuth.status === 401, noAuth.status);

  // 租户 token 调平台充值 → 403
  const tenantGrant = await req('POST', `/platform/tenants/${demoId}/ai-credits`, {
    token: ownerToken,
    body: { amount: 10 },
  });
  check('租户 token 充值 → 403', tenantGrant.status === 403, tenantGrant.status);

  // 跨租户:owner2 拿 token 但换 demo slug → 无 membership → 403
  const crossTenant = await req('GET', '/admin/ai/balance', {
    token: owner2Token,
    slug: demoSlug,
  });
  check('跨租户查 balance → 403', crossTenant.status === 403, crossTenant.status);

  // owner2 查自己租户余额:开头清零后,demo 这边的充值/扣费/预留全程不该碰到它(仍为 0,隔离)
  const bal2 = await req('GET', '/admin/ai/balance', { token: owner2Token, slug: slug2 });
  check('第二租户余额隔离(=0)', bal2.status === 200 && (bal2.json?.aiCredits ?? -1) === 0, bal2.json);

  // 清理第二租户
  await req('DELETE', `/platform/tenants/${tenant2Id}`, { token: adminToken });
  await req('DELETE', `/platform/tenants/${demoId}`, { token: adminToken });

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
