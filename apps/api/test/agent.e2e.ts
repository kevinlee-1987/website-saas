// 自测脚本:验收 Phase4-② AI Agent 执行层(plan → 确认 → execute)。
// 安全核心:LLM 只产出计划,execute 服务端二次校验(白名单 + 参数 + 归属)。
// stub 模式即可跑通(无需真 key);plan 经 AiGateway 消耗 agent 额度,execute 不另扣。
// 前提:API 已起在 http://localhost:3001,DB 已 seed,AiModule 已接进 app.module。
// 运行(由 Commander 整合后,建议 THROTTLE_DISABLED=1):tsx test/agent.e2e.ts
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
  const uniq = Math.random().toString(36).slice(2, 7);

  console.log('=== 登录 / 准备 ===');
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
  // Shared demo accumulates fixture members across repeated local runs. Its
  // test prerequisite is explicitly unlimited rather than relying on free
  // behaving as unlimited.
  await req('PATCH', `/platform/tenants/${demoId}`, {
    token: adminToken,
    body: { plan: 'enterprise' },
  });

  // 第二租户(跨租户归属隔离测试)
  const slug2 = 'agq-' + uniq;
  const create2 = await req('POST', '/platform/tenants', {
    token: adminToken,
    body: {
      slug: slug2,
      name: 'Agent QA Tenant',
      ownerEmail: `o-${slug2}@demo.com`,
      ownerPassword: 'qapass12345',
    },
  });
  check('开通第二租户', create2.status === 201 || create2.status === 200, create2.status);
  const owner2Login = await login(`o-${slug2}@demo.com`, 'qapass12345');
  const owner2Token: string = owner2Login.json?.token;

  // demo 充足额度(plan 消耗 agent 档)
  await req('POST', `/platform/tenants/${demoId}/ai-credits`, {
    token: adminToken,
    body: { amount: 5000 },
  });

  console.log('=== 准备测试产品(已知价格)===');
  const prodA = await req('POST', '/admin/products', {
    token: ownerToken,
    slug: demoSlug,
    body: {
      title: `Agent 测试产品A ${uniq}`,
      slug: `agent-prod-a-${uniq}`,
      variants: [
        { sku: `AGA-${uniq}`, attrs: { color: 'red' }, basePrice: '100.00' },
      ],
    },
  });
  check('建产品A 201', prodA.status === 201, prodA.status);
  const prodAId: string = prodA.json?.id;

  // 第二租户的产品(用于跨租户归属测试)
  const prodForeign = await req('POST', '/admin/products', {
    token: owner2Token,
    slug: slug2,
    body: {
      title: 'Foreign Product',
      slug: `foreign-prod-${uniq}`,
      variants: [{ sku: `FP-${uniq}`, attrs: {}, basePrice: '50.00' }],
    },
  });
  const foreignProdId: string = prodForeign.json?.id;

  // ============================================================
  console.log('=== 1) GET /admin/ai/agent/tools(写工具白名单)===');
  const tools = await req('GET', '/admin/ai/agent/tools', {
    token: ownerToken,
    slug: demoSlug,
  });
  check('tools 200', tools.status === 200, tools.status);
  const toolNames = (tools.json ?? []).map((t: any) => t.name);
  check(
    'tools 含核心写工具',
    Array.isArray(tools.json) &&
      tools.json.length >= 3 &&
      toolNames.includes('set_product_price') &&
      toolNames.includes('set_product_status') &&
      toolNames.includes('create_page'),
    toolNames,
  );
  check(
    'tools 均 mutating=true 且带 label',
    (tools.json ?? []).every(
      (t: any) => t.mutating === true && typeof t.label === 'string',
    ),
    tools.json,
  );

  // ============================================================
  console.log('=== 2) POST /admin/ai/agent/plan「把所有产品打8折」===');
  const plan = await req('POST', '/admin/ai/agent/plan', {
    token: ownerToken,
    slug: demoSlug,
    body: { message: '把所有产品打8折' },
  });
  check('plan 200', plan.status === 200, plan.status);
  check('plan.summary 非空', typeof plan.json?.summary === 'string' && plan.json.summary.length > 0, plan.json?.summary);
  const planActions: any[] = plan.json?.actions ?? [];
  check('plan.actions 非空', planActions.length > 0, planActions.length);
  check(
    'plan.actions 全是 set_product_price 且 mutating',
    planActions.length > 0 &&
      planActions.every(
        (a) => a.tool === 'set_product_price' && a.mutating === true,
      ),
    planActions.map((a) => a.tool),
  );
  // 找到产品A 的 action,校验价格 ≈ 100 × 0.8 = 80,且 label 可读(含 → 80)。
  const actionA = planActions.find((a) => a.args?.productId === prodAId);
  check('plan 含产品A 的改价 action', !!actionA, planActions.map((a) => a.args?.productId));
  check(
    '产品A 新价 ≈ 80(100×0.8)',
    !!actionA && Math.abs(Number(actionA.args.price) - 80) < 0.01,
    actionA?.args?.price,
  );
  check(
    '产品A label 可读(含原价/新价)',
    !!actionA &&
      typeof actionA.label === 'string' &&
      actionA.label.includes('100.00') &&
      actionA.label.includes('80.00'),
    actionA?.label,
  );

  // ============================================================
  console.log('=== 3) POST /admin/ai/agent/execute(改价生效)===');
  const exec = await req('POST', '/admin/ai/agent/execute', {
    token: ownerToken,
    slug: demoSlug,
    body: { actions: planActions },
  });
  check('execute 200', exec.status === 200, exec.status);
  const execResults: any[] = exec.json?.results ?? [];
  check('execute results 非空', execResults.length === planActions.length, execResults.length);
  check('execute 全部 ok', execResults.every((r) => r.ok === true), execResults);

  // GET 校验产品A 价格真的改成了 80.00
  const afterA = await req('GET', `/admin/products/${prodAId}`, {
    token: ownerToken,
    slug: demoSlug,
  });
  check(
    '产品A 变体价格已改为 80',
    afterA.status === 200 &&
      (afterA.json?.variants ?? []).every((v: any) => Number(v.basePrice) === 80),
    afterA.json?.variants?.map((v: any) => v.basePrice),
  );

  // ============================================================
  console.log('=== 4) execute 非法 productId(不属本租户/不存在)单条失败,其余不受影响 ===');
  const mixedExec = await req('POST', '/admin/ai/agent/execute', {
    token: ownerToken,
    slug: demoSlug,
    body: {
      actions: [
        // 跨租户产品(不属 demo)→ getProduct 归属校验 404
        { tool: 'set_product_price', args: { productId: foreignProdId, price: 9 } },
        // 完全不存在的 id → 404
        { tool: 'set_product_price', args: { productId: 'no-such-id', price: 9 } },
        // 合法:产品A 改回 100
        { tool: 'set_product_price', args: { productId: prodAId, price: 100 } },
      ],
    },
  });
  check('mixed execute 200(不抛 500)', mixedExec.status === 200, mixedExec.status);
  const mixedResults: any[] = mixedExec.json?.results ?? [];
  check('mixed 3 条结果', mixedResults.length === 3, mixedResults.length);
  check('跨租户产品 ok=false', mixedResults[0]?.ok === false, mixedResults[0]);
  check('不存在产品 ok=false', mixedResults[1]?.ok === false, mixedResults[1]);
  check('合法改价 ok=true(不受前两条失败影响)', mixedResults[2]?.ok === true, mixedResults[2]);
  const reA = await req('GET', `/admin/products/${prodAId}`, {
    token: ownerToken,
    slug: demoSlug,
  });
  check(
    '产品A 价格成功改回 100',
    (reA.json?.variants ?? []).every((v: any) => Number(v.basePrice) === 100),
    reA.json?.variants?.map((v: any) => v.basePrice),
  );

  // ============================================================
  console.log('=== 5) execute 非白名单 tool → 拒绝 ===');
  const badTool = await req('POST', '/admin/ai/agent/execute', {
    token: ownerToken,
    slug: demoSlug,
    body: {
      actions: [
        { tool: 'delete_everything', args: {} },
        { tool: 'set_product_status', args: { productId: prodAId, status: 'PUBLISHED' } },
      ],
    },
  });
  check('badTool execute 200', badTool.status === 200, badTool.status);
  const badResults: any[] = badTool.json?.results ?? [];
  check('非白名单 tool ok=false', badResults[0]?.ok === false, badResults[0]);
  check('合法 tool 仍 ok=true', badResults[1]?.ok === true, badResults[1]);

  // 非白名单参数:status 非法值 → 单条失败
  const badStatus = await req('POST', '/admin/ai/agent/execute', {
    token: ownerToken,
    slug: demoSlug,
    body: {
      actions: [
        { tool: 'set_product_status', args: { productId: prodAId, status: 'HACKED' } },
      ],
    },
  });
  check('非法 status 参数 ok=false', (badStatus.json?.results ?? [])[0]?.ok === false, badStatus.json);

  // ============================================================
  console.log('=== 6) create_page 经 plan → execute 真建出页面 ===');
  const pageSlug = `promo-${uniq}`;
  const planPage = await req('POST', '/admin/ai/agent/plan', {
    token: ownerToken,
    slug: demoSlug,
    body: { message: `新建一个促销页面 ${pageSlug}` },
  });
  check('建页 plan 200', planPage.status === 200, planPage.status);
  const pageActions: any[] = planPage.json?.actions ?? [];
  const createAction = pageActions.find((a) => a.tool === 'create_page');
  check('plan 含 create_page action', !!createAction, pageActions.map((a) => a.tool));
  // 用计划里的 slug 直接执行(stub 可能给默认 slug,统一覆盖为唯一 slug 避免撞车)
  const execPage = await req('POST', '/admin/ai/agent/execute', {
    token: ownerToken,
    slug: demoSlug,
    body: {
      actions: [
        { tool: 'create_page', args: { title: '促销活动', slug: pageSlug } },
      ],
    },
  });
  check('建页 execute 200', execPage.status === 200, execPage.status);
  const pageResult = (execPage.json?.results ?? [])[0];
  check('create_page ok=true', pageResult?.ok === true, pageResult);
  check('create_page 返回 ref(页面 id)', typeof pageResult?.ref === 'string' && pageResult.ref.length > 0, pageResult?.ref);
  // GET /admin/pages 校验页面真建出来了
  const pages = await req('GET', '/admin/pages', { token: ownerToken, slug: demoSlug });
  const builtPage = (pages.json ?? []).find((p: any) => p.slug === pageSlug);
  check('GET /admin/pages 能查到新建页面', !!builtPage, pageSlug);

  // slug 冲突:同 slug 再建一次 → 单条失败(复用 page service 冲突)
  const dupPage = await req('POST', '/admin/ai/agent/execute', {
    token: ownerToken,
    slug: demoSlug,
    body: {
      actions: [{ tool: 'create_page', args: { title: '重复', slug: pageSlug } }],
    },
  });
  check('重复 slug 建页 ok=false', (dupPage.json?.results ?? [])[0]?.ok === false, dupPage.json);

  // 非法 slug(大写/特殊字符)→ 参数校验失败
  const badSlugPage = await req('POST', '/admin/ai/agent/execute', {
    token: ownerToken,
    slug: demoSlug,
    body: {
      actions: [{ tool: 'create_page', args: { title: 'X', slug: 'Bad Slug!!' } }],
    },
  });
  check('非法 slug 建页 ok=false', (badSlugPage.json?.results ?? [])[0]?.ok === false, badSlugPage.json);

  // ============================================================
  console.log('=== 7) 权限:ADMIN 以下 / 无 token ===');
  // 无 token → 401
  const noAuthTools = await req('GET', '/admin/ai/agent/tools', { slug: demoSlug });
  check('tools 无 token → 401', noAuthTools.status === 401, noAuthTools.status);
  const noAuthPlan = await req('POST', '/admin/ai/agent/plan', {
    slug: demoSlug,
    body: { message: 'x' },
  });
  check('plan 无 token → 401', noAuthPlan.status === 401, noAuthPlan.status);
  const noAuthExec = await req('POST', '/admin/ai/agent/execute', {
    slug: demoSlug,
    body: { actions: [] },
  });
  check('execute 无 token → 401', noAuthExec.status === 401, noAuthExec.status);

  // EDITOR(ADMIN 以下)→ 403:邀请一个 EDITOR 到 demo
  const editorEmail = `editor-${uniq}@demo.com`;
  const editorPass = 'editorpass12345';
  const invite = await req('POST', '/admin/members/invite', {
    token: ownerToken,
    slug: demoSlug,
    body: { email: editorEmail, role: 'EDITOR', initialPassword: editorPass },
  });
  check('邀请 EDITOR 成功', invite.status === 201 || invite.status === 200, invite.status);
  const editorLogin = await login(editorEmail, editorPass);
  const editorToken: string = editorLogin.json?.token;
  const editorTools = await req('GET', '/admin/ai/agent/tools', {
    token: editorToken,
    slug: demoSlug,
  });
  check('EDITOR 查 tools → 403', editorTools.status === 403, editorTools.status);
  const editorPlan = await req('POST', '/admin/ai/agent/plan', {
    token: editorToken,
    slug: demoSlug,
    body: { message: '把所有产品打8折' },
  });
  check('EDITOR plan → 403', editorPlan.status === 403, editorPlan.status);
  const editorExec = await req('POST', '/admin/ai/agent/execute', {
    token: editorToken,
    slug: demoSlug,
    body: { actions: [] },
  });
  check('EDITOR execute → 403', editorExec.status === 403, editorExec.status);

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
