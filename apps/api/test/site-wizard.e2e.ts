// 自测脚本:验收 Phase4-③ 向导式整站生成 — brief / proposals / apply 三步。
// 前提:API 已起在 http://localhost:3001,DB 已 seed(slug=demo, owner@demo.com/demo1234),
//       平台超管(PLATFORM_ADMIN_EMAIL/PASSWORD)先给 demo 充足额度;
//       stub 模式(无真 key)即可跑通(parseJsonLoose + 服务端兜底保证形态)。
// 运行(由 Commander 整合后,THROTTLE_DISABLED=1):tsx test/site-wizard.e2e.ts
// 本 sub-agent 不自行启动 :3001,仅保证编译通过。

// 模块门控是 Site 上的字段,没有公开读接口,直连校验。
import { PrismaClient } from '@prisma/client';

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

const HEX = /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/;
const businessDesc = '我们做手工咖啡烘焙,主打单一产地精品豆,面向城市白领和咖啡爱好者。';

async function main() {
  console.log('=== 登录 ===');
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

  console.log('=== 充足额度(三步均消耗 site_gen)===');
  const grant = await req('POST', `/platform/tenants/${demoId}/ai-credits`, {
    token: adminToken,
    body: { amount: 5000 },
  });
  check('充值 5000 → 200/201', grant.status === 200 || grant.status === 201, grant.status);

  // ============ step1: brief(只读)============
  console.log('=== step1 POST /admin/ai/generate-site/brief ===');
  const brief = await req('POST', '/admin/ai/generate-site/brief', {
    token: ownerToken,
    slug: demoSlug,
    body: { businessDesc },
  });
  check('brief 200', brief.status === 200, brief.status);
  check(
    'brief.brief 非空字符串',
    typeof brief.json?.brief === 'string' && brief.json.brief.length > 0,
    brief.json?.brief,
  );
  check(
    'brief.questions 为数组(<=5)',
    Array.isArray(brief.json?.questions) &&
      brief.json.questions.length >= 1 &&
      brief.json.questions.length <= 5 &&
      brief.json.questions.every((q: unknown) => typeof q === 'string'),
    brief.json?.questions,
  );
  check(
    'brief.suggestedName 缺省或字符串',
    brief.json?.suggestedName === undefined ||
      typeof brief.json?.suggestedName === 'string',
    brief.json?.suggestedName,
  );

  // ============ step2: proposals(只读)============
  console.log('=== step2 POST /admin/ai/generate-site/proposals ===');
  const proposals = await req('POST', '/admin/ai/generate-site/proposals', {
    token: ownerToken,
    slug: demoSlug,
    body: { businessDesc, brief: brief.json?.brief, answers: '目标客户白领,风格现代极简,语气专业亲和', count: 3 },
  });
  check('proposals 200', proposals.status === 200, proposals.status);
  const list: any[] = proposals.json?.proposals ?? [];
  check(
    'proposals 长度 2-3',
    Array.isArray(list) && list.length >= 2 && list.length <= 3,
    list.length,
  );
  check(
    '每个方案 id=p1.. 顺序赋',
    list.every((p, i) => p?.id === `p${i + 1}`),
    list.map((p) => p?.id),
  );
  check(
    '每个方案 theme.primary/bg 为 hex',
    list.every((p) => HEX.test(p?.theme?.primary) && HEX.test(p?.theme?.bg)),
    list.map((p) => p?.theme),
  );
  check(
    '每个方案 structure 为字符串数组',
    list.every((p) => Array.isArray(p?.structure) && p.structure.every((s: unknown) => typeof s === 'string')),
    list.map((p) => p?.structure),
  );
  check(
    '每个方案有 name/style/description/sampleHeadline 字符串',
    list.every(
      (p) =>
        typeof p?.name === 'string' &&
        typeof p?.style === 'string' &&
        typeof p?.description === 'string' &&
        typeof p?.sampleHeadline === 'string',
    ),
    list[0],
  );

  // count 钳制:传 5 → service 封顶 3;传 1 → 抬到 2(DTO @Min(2) 会拦,这里只验上限钳制走 service 路径)
  const proposalsClamp = await req('POST', '/admin/ai/generate-site/proposals', {
    token: ownerToken,
    slug: demoSlug,
    body: { businessDesc, count: 2 },
  });
  check(
    'count=2 → 恰好 2 套',
    proposalsClamp.status === 200 &&
      Array.isArray(proposalsClamp.json?.proposals) &&
      proposalsClamp.json.proposals.length === 2,
    proposalsClamp.json?.proposals?.length,
  );

  // ============ step3: apply(落库)============
  console.log('=== step3 POST /admin/ai/generate-site/apply ===');
  const chosen = list[0];
  const apply = await req('POST', '/admin/ai/generate-site/apply', {
    token: ownerToken,
    slug: demoSlug,
    body: {
      proposal: chosen,
      businessDesc,
      brief: brief.json?.brief,
      productCount: 2,
      postCount: 1,
    },
  });
  check('apply 200', apply.status === 200, apply.status);
  check(
    'apply.productsCreated >= 1',
    typeof apply.json?.productsCreated === 'number' && apply.json.productsCreated >= 1,
    apply.json?.productsCreated,
  );
  check(
    'apply.postsCreated >= 1',
    typeof apply.json?.postsCreated === 'number' && apply.json.postsCreated >= 1,
    apply.json?.postsCreated,
  );
  check('apply.themeId 有值', typeof apply.json?.themeId === 'string' && apply.json.themeId.length > 0, apply.json?.themeId);
  check(
    'apply.summary 提及方案名',
    typeof apply.json?.summary === 'string' && apply.json.summary.includes(chosen?.name),
    apply.json?.summary,
  );

  // 草稿确实建出:GET /admin/products & /admin/posts
  const products = await req('GET', '/admin/products', { token: ownerToken, slug: demoSlug });
  check(
    '产品草稿已建出(列表非空)',
    products.status === 200 &&
      Array.isArray(products.json?.items) &&
      products.json.items.length >= 1,
    products.status,
  );
  const posts = await req('GET', '/admin/posts', { token: ownerToken, slug: demoSlug });
  check(
    '文章草稿已建出(列表非空)',
    posts.status === 200 &&
      Array.isArray(posts.json?.items) &&
      posts.json.items.length >= 1,
    posts.status,
  );

  // apply 服务端二次清洗:前端回传脏 proposal(非 hex 颜色 / 超长字段)→ 仍 200 且 themeId 有值
  console.log('=== apply 二次清洗脏 proposal ===');
  const dirtyApply = await req('POST', '/admin/ai/generate-site/apply', {
    token: ownerToken,
    slug: demoSlug,
    body: {
      proposal: {
        id: 'hacker',
        name: 'X'.repeat(500),
        style: 'Y'.repeat(500),
        description: 'Z'.repeat(5000),
        theme: { primary: 'red; DROP TABLE', bg: 'not-a-hex' },
        sampleHeadline: 'H'.repeat(1000),
        structure: Array.from({ length: 40 }, (_, i) => `S${i}`.repeat(50)),
      },
      businessDesc,
      productCount: 1,
      postCount: 1,
    },
  });
  check('脏 proposal apply 仍 200(服务端清洗)', dirtyApply.status === 200, dirtyApply.status);
  check('脏 proposal apply themeId 有值(hex 兜底成功)', typeof dirtyApply.json?.themeId === 'string', dirtyApply.json?.themeId);

  // apply 必须把**整套设计 token**落进主题,不只是两个颜色。
  //
  // 这条盯的是一个静默失败:全局 ValidationPipe 开了 whitelist,DTO 上没声明的字段
  // 会被剥掉再进 service。加 navLayout/heroLayout 这批 token 时正是这么翻的车 ——
  // 前端原样回传、service 也照常清洗,唯独中间那层把新字段吃了,
  // 结果是"选了极简方案,建出来的主题却是默认那套",而且不报任何错、任何日志。
  // 只断言 themeId 有值是发现不了的(上面那条脏数据用例就没发现)。
  console.log('=== apply 落地整套设计 token ===');
  {
    const design = {
      primary: '#111111',
      bg: '#FAFAFA',
      navLayout: 'left',
      heroLayout: 'minimal',
      cardLayout: 'sharp',
      fontHead: 'archivo',
      fontBody: 'lora',
      typeScale: 'compact',
      spacing: 'tight',
      radius: 2,
    };
    const applied = await req('POST', '/admin/ai/generate-site/apply', {
      token: ownerToken,
      slug: demoSlug,
      body: {
        proposal: {
          id: 'p-design',
          name: '设计 token 用例',
          style: 'minimal',
          description: 'd',
          theme: design,
          sampleHeadline: 'h',
          structure: ['首页'],
        },
        businessDesc,
        productCount: 1,
        postCount: 1,
      },
    });
    check('带设计 token 的 apply 200', applied.status === 200, applied.status);
    const themeId: string | undefined = applied.json?.themeId;
    check('apply 返回 themeId', typeof themeId === 'string', themeId);

    const themes = await req('GET', '/admin/themes', { token: ownerToken, slug: demoSlug });
    check('主题列表 200', themes.status === 200, themes.status);
    const created = (themes.json ?? []).find((t: any) => t.id === themeId);
    check('能取回刚建的主题', !!created, themeId);
    const tokens = created?.tokens ?? {};
    // 逐项比对:少一个都说明链路上有人把它丢了。
    for (const [k, v] of Object.entries(design)) {
      check(`token ${k} 原样落库(${String(v)})`, tokens[k] === v, tokens[k]);
    }
  }

  // apply 要按方案的栏目大纲**打开对应模块**,而且只增不减。
  //
  // 这条盯的是"AI 能想、不能落"的缺口:向导可以自由规划栏目,却一直无权动
  // Site.modules —— AI 出了"案例"栏目、页面也建好了,导航里却不显示、
  // 访客点进去 404,因为 portfolio 模块是关的。全程不报错,只是东西不出现。
  //
  // 同时锁住"只增不减":关模块等于把客户已有内容的入口整个撤掉
  // (关了 blog,已发布的文章全部访问不到),AI 觉得用不上不等于客户用不上。
  console.log('=== apply 按栏目打开模块(只增不减)===');
  {
    const prisma = new PrismaClient();
    try {
      const tenant = await prisma.tenant.findUnique({ where: { slug: demoSlug } });
      const site = await prisma.site.findFirst({
        where: { tenantId: tenant!.id },
        select: { id: true, modules: true },
      });
      const before = site!.modules;
      // 收窄成只剩 products,模拟"案例/博客模块是关的"。
      await prisma.site.update({
        where: { id: site!.id },
        data: { modules: ['products'] as object },
      });

      const applied = await req('POST', '/admin/ai/generate-site/apply', {
        token: ownerToken,
        slug: demoSlug,
        body: {
          proposal: {
            id: 'p-modules',
            name: '模块推导用例',
            style: 's',
            description: 'd',
            theme: { primary: '#111111', bg: '#FAFAFA' },
            sampleHeadline: 'h',
            // 中英文都要能识别:租户站点默认语言可能是任一种。
            structure: ['首页', '工程案例', '在线询价', 'Blog'],
          },
          businessDesc,
          productCount: 1,
          postCount: 1,
        },
      });
      check('按栏目 apply 200', applied.status === 200, applied.status);

      const after = await prisma.site.findFirst({
        where: { id: site!.id },
        select: { modules: true },
      });
      const mods = (after?.modules ?? []) as string[];
      check('案例栏目 → 打开 portfolio 模块', mods.includes('portfolio'), mods);
      check('询价栏目 → 打开 quote 模块', mods.includes('quote'), mods);
      check('Blog 栏目 → 打开 blog 模块', mods.includes('blog'), mods);
      check('原有 products 保留(只增不减)', mods.includes('products'), mods);
      // 方案里没提的模块不该被顺手打开 —— 推导要有依据,不是全开了事。
      check('未提及的 customerGroup 未被打开', !mods.includes('customerGroup'), mods);

      // 还原,避免影响同库里的其它用例。
      await prisma.site.update({
        where: { id: site!.id },
        data: { modules: (before ?? null) as object },
      });
    } finally {
      await prisma.$disconnect();
    }
  }

  // 换肤必须**复用同一条主题**,不能每换一次就新建一条。
  //
  // 老板在几套皮肤之间来回试是常态。原来每次 applySkin 都无条件 createTheme,
  // 试三轮就攒出一堆同名主题,他下次想换回某一套时面对五个都叫「专业蓝(B2B)」的选项 ——
  // 分不清也不敢删。这不是脏数据,是把一个可逆操作变成了不可逆。
  console.log('=== 换肤复用主题(不堆积)===');
  {
    const before = await req('GET', '/admin/themes', { token: ownerToken, slug: demoSlug });
    const n0 = (before.json ?? []).length;

    for (const skin of ['mono-ink', 'warm-trust', 'mono-ink', 'mono-ink']) {
      const r = await req('POST', `/admin/site/apply-skin/${skin}`, {
        token: ownerToken,
        slug: demoSlug,
      });
      check(`换肤 ${skin} 200`, r.status === 200 || r.status === 201, r.status);
    }

    const after = await req('GET', '/admin/themes', { token: ownerToken, slug: demoSlug });
    const list = after.json ?? [];
    // 换了 4 次但只涉及 2 套皮肤 → 最多新增 2 条。
    check(
      `4 次换肤最多新增 2 条主题(实际 ${list.length - n0})`,
      list.length - n0 <= 2,
      { before: n0, after: list.length },
    );
    // 同一套皮肤不允许出现两条:那正是"分不清哪个是哪个"的来源。
    //
    // 只看**皮肤主题**。同一套件前面的向导用例(siteApply)也会按方案名建主题,
    // 那是另一条路径、另一种语义(每次生成的是一份新方案),不该被这条断言牵连 ——
    // 断言写宽了就会在无关改动上误报,最后大家学会忽略它。
    const skinNames = ['极简黑白(编辑)', '暖色亲和'];
    for (const nm of skinNames) {
      const same = (list as any[]).filter((t) => t.name === nm);
      check(`皮肤主题「${nm}」只有一条(实际 ${same.length})`, same.length <= 1, same.length);
    }
    // 最后一次换的皮肤必须是当前生效的。
    const site = await req('GET', '/admin/site', { token: ownerToken, slug: demoSlug });
    const active = list.find((t: any) => t.id === site.json?.activeThemeId);
    check('最后换的皮肤已生效', !!active, site.json?.activeThemeId);
  }

  // ============ 权限:ADMIN 以下 / 无 token ============
  console.log('=== 权限校验 ===');
  // 邀请一个 EDITOR(ADMIN 之下)→ 三端点应 403
  const editorEmail = `editor-wizard@demo.com`;
  await req('POST', '/admin/members/invite', {
    token: ownerToken,
    slug: demoSlug,
    body: { email: editorEmail, role: 'EDITOR', initialPassword: 'memberpass1234' },
  });
  const editorLogin = await login(editorEmail, 'memberpass1234');
  const editorToken: string = editorLogin.json?.token;

  for (const sub of ['brief', 'proposals', 'apply'] as const) {
    const body = sub === 'apply' ? { proposal: chosen, businessDesc } : { businessDesc };
    const r = await req('POST', `/admin/ai/generate-site/${sub}`, {
      token: editorToken,
      slug: demoSlug,
      body,
    });
    check(`EDITOR(ADMIN 之下)${sub} → 403`, r.status === 403, r.status);

    const noAuth = await req('POST', `/admin/ai/generate-site/${sub}`, {
      slug: demoSlug,
      body,
    });
    check(`无 token ${sub} → 401`, noAuth.status === 401, noAuth.status);
  }

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
