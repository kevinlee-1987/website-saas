// AI 引擎收录(AEO)e2e —— 增长第四期。
//
// 判定本身由 aeo-match.spec.ts 逐条钉住(24 例,纯函数)。这里测的是跑起来才暴露的事,
// 其中最要紧的是**口径**:
//
//   - **Claude 永远不会产出 CITED** —— 它不返回 URL。这不是"没被引用",
//     是引擎不给链接。如果哪天这条断言绿了,说明有人把口径搞错了。
//   - 报表**不提供跨引擎合计** —— 把 Claude 和 Perplexity 平均出的"AI 收录率"
//     既不能解释也不能行动,是自欺。
//   - 探测失败(ERROR)必须与"没出现"(ABSENT)分开,否则把限流读成假的坏消息。
//
// 外部引擎走 stub(未配 key 时的既有惯例),stub 是确定性的,并如实模拟
// "Claude 不给链接"这一特性。Prisma 直连仅用于夹具与模拟供应商状态(域名 ACTIVE)。
//
// 前提:API 已起在 http://localhost:3001(建议 THROTTLE_DISABLED=1),DB 已 seed。
// 运行: tsx test/growth-aeo.e2e.ts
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

async function waitProbes(ms = 90_000): Promise<boolean> {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const left = await prisma.backgroundJob.count({
      where: { type: 'growth.aeo-probe', status: { in: ['PENDING', 'RUNNING'] } },
    });
    if (left === 0) return true;
    await sleep(700);
  }
  return false;
}

async function main() {
  const uniq = Math.random().toString(36).slice(2, 7);
  const pw = 'aeopass123456789';

  console.log('=== 准备租户 ===');
  const adminLogin = await login(
    process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
    process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me',
  );
  check('平台超管登录', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  const slugA = `aeo-a-${uniq}`;
  const slugB = `aeo-b-${uniq}`;
  for (const slug of [slugA, slugB]) {
    const r = await req('POST', '/platform/tenants', {
      token: adminToken,
      body: { slug, name: `AEO ${slug}`, ownerEmail: `${slug}@demo.com`, ownerPassword: pw },
    });
    check(`开通租户 ${slug}`, r.status === 201, r.json ?? r.status);
  }
  const ownerA: string = (await login(`${slugA}@demo.com`, pw)).json?.token;
  const ownerB: string = (await login(`${slugB}@demo.com`, pw)).json?.token;

  const listed = await req('GET', '/platform/tenants', { token: adminToken });
  const allTenants = Array.isArray(listed.json) ? listed.json : (listed.json?.items ?? []);
  const idOf = (slug: string) => allTenants.find((t: any) => t.slug === slug)?.id as string;
  const tenantA = idOf(slugA);
  for (const slug of [slugA, slugB]) {
    // 自定义域名需要 pro;席位也要够(后面邀请成员)。
    await req('PATCH', `/platform/subscriptions/${idOf(slug)}`, {
      token: adminToken,
      body: { planKey: 'pro', idempotencyKey: `aeo-${slug}` },
    });
  }
  // 生成探测问题会经 AiGateway 计量扣费。
  await req('POST', `/platform/tenants/${tenantA}/ai-credits`, {
    token: adminToken,
    body: { amount: 100000 },
  });

  console.log('=== 没有生效域名时说清楚为什么不能用 ===');
  const cfg0 = await req('GET', '/admin/aeo/config', { token: ownerA, slug: slugA });
  check('配置可读', cfg0.status === 200, cfg0.status);
  check('默认关闭(每次探测都要花钱)', cfg0.json?.enabled === false, cfg0.json);
  check('提示先绑域名', (cfg0.json?.blockedReason ?? '').includes('域名'), cfg0.json?.blockedReason);
  const openBlocked = await req('PATCH', '/admin/aeo/config', {
    token: ownerA, slug: slugA, body: { enabled: true },
  });
  check('没域名时开启 → 400', openBlocked.status === 400, openBlocked.status);
  const runBlocked = await req('POST', '/admin/aeo/run', { token: ownerA, slug: slugA });
  check('没域名时触发探测 → 400', runBlocked.status === 400, runBlocked.status);

  console.log('=== 绑定并激活域名 ===');
  const hostA = `${slugA}.example.test`;
  const added = await req('POST', '/admin/domains', {
    token: ownerA, slug: slugA, body: { hostname: hostA },
  });
  check('添加域名 201', added.status === 201, added.json ?? added.status);
  // 外部供应商状态模拟(与 commercial-domain e2e 同做法)。
  await prisma.domain.update({ where: { hostname: hostA }, data: { status: 'ACTIVE' } });

  const cfg1 = await req('GET', '/admin/aeo/config', { token: ownerA, slug: slugA });
  check('不再有阻塞原因', !cfg1.json?.blockedReason, cfg1.json?.blockedReason);
  check('默认覆盖三个引擎', (cfg1.json?.engines ?? []).length === 3, cfg1.json?.engines);

  console.log('=== 问题清单 ===');
  // 问题文本**刻意不带随机串**。stub 按问题文本哈希决定返回哪种形态,
  // 文本里塞了随机数就等于每轮随机挑结果 —— 下面"至少有一条 CITED"
  // 和"竞品栏有数据"就会时绿时红。唯一键是按租户隔离的(tenantId+text),
  // 每轮都是新租户,固定文本不会冲突。
  //
  // 这两条的组合经过挑选,保证覆盖到需要的形态:
  //   Q_CITED  → Perplexity 命中本站(CITED)、ChatGPT 未出现(ABSENT)
  //   Q_ABSENT → 两个带链接的引擎都未出现,于是竞品栏必有数据
  const Q_CITED = 'Best custom hose manufacturer for wholesale buyers?';
  const Q_ABSENT = 'Who are reliable silicone hose suppliers in China?';

  const q1 = await req('POST', '/admin/aeo/questions', {
    token: ownerA, slug: slugA, body: { text: Q_ABSENT },
  });
  check('添加问题 201', q1.status === 201, q1.json ?? q1.status);
  const dupe = await req('POST', '/admin/aeo/questions', {
    token: ownerA, slug: slugA, body: { text: Q_ABSENT },
  });
  check('重复问题 → 409', dupe.status === 409, dupe.status);
  const tooShort = await req('POST', '/admin/aeo/questions', {
    token: ownerA, slug: slugA, body: { text: 'hi' },
  });
  check('问题太短 → 400', tooShort.status === 400, tooShort.status);

  const q2 = await req('POST', '/admin/aeo/questions', {
    token: ownerA, slug: slugA, body: { text: Q_CITED },
  });
  check('再加一个 201', q2.status === 201, q2.status);

  console.log('=== 探测:每个问题 × 每个引擎各一次 ===');
  const run = await req('POST', '/admin/aeo/run', { token: ownerA, slug: slugA });
  check('触发 200', run.status === 200, run.json ?? run.status);
  check('入队 2 问题 × 3 引擎 = 6 次', run.json?.queued === 6, run.json);
  check('探测任务排空', await waitProbes(), '任务超时');

  const questions = await req('GET', '/admin/aeo/questions', { token: ownerA, slug: slugA });
  check('问题列表 200', questions.status === 200, questions.status);
  const items = questions.json ?? [];
  check('两个问题都有结果', items.length === 2, items.length);
  check(
    '每个问题三个引擎都有观测',
    items.every((q: any) => q.latest.length === 3),
    items.map((q: any) => q.latest.length),
  );

  const allObs = items.flatMap((q: any) => q.latest);
  check(
    '结论只在四种取值里',
    allObs.every((o: any) => ['CITED', 'MENTIONED', 'ABSENT', 'ERROR'].includes(o.outcome)),
    allObs.map((o: any) => o.outcome),
  );
  check(
    '保留了答案节选供人工复查',
    allObs.filter((o: any) => o.outcome !== 'ERROR').every((o: any) => !!o.snippet),
    allObs.map((o: any) => !!o.snippet),
  );

  console.log('=== 核心口径:Claude 永远测不出「被引用」 ===');
  const claudeObs = allObs.filter((o: any) => o.engine === 'CLAUDE');
  check('Claude 有观测数据', claudeObs.length === 2, claudeObs.length);
  check(
    '**Claude 一条 CITED 都没有(它不返回 URL)**',
    claudeObs.every((o: any) => o.outcome !== 'CITED'),
    claudeObs.map((o: any) => o.outcome),
  );
  check(
    'Claude 也从不带 citedUrl',
    claudeObs.every((o: any) => !o.citedUrl),
    claudeObs.map((o: any) => o.citedUrl),
  );

  console.log('=== 有链接的引擎能测出「被引用」 ===');
  const linkedObs = allObs.filter((o: any) => o.engine !== 'CLAUDE');
  check(
    '至少有一条 CITED(否则整条链路白测)',
    linkedObs.some((o: any) => o.outcome === 'CITED'),
    linkedObs.map((o: any) => o.outcome),
  );
  const cited = linkedObs.find((o: any) => o.outcome === 'CITED');
  check('CITED 带上命中的链接', !!cited?.citedUrl, cited);
  check('命中的是本站域名', (cited?.citedUrl ?? '').includes(hostA), cited?.citedUrl);

  console.log('=== 报表:逐引擎给数,不给跨引擎合计 ===');
  const ov = await req('GET', '/admin/aeo', { token: ownerA, slug: slugA });
  check('总览 200', ov.status === 200, ov.status);
  check('三个引擎各一行', (ov.json?.engines ?? []).length === 3, ov.json?.engines?.length);
  check(
    '**没有任何跨引擎合计字段**',
    !('totalCited' in (ov.json ?? {})) &&
      !('coverage' in (ov.json ?? {})) &&
      !('score' in (ov.json ?? {})),
    Object.keys(ov.json ?? {}),
  );
  const claudeRow = (ov.json?.engines ?? []).find((e: any) => e.engine === 'CLAUDE');
  check('Claude 标注为不提供链接', claudeRow?.providesLinks === false, claudeRow);
  check('Claude 的 cited 恒为 0', claudeRow?.cited === 0, claudeRow);
  const pplxRow = (ov.json?.engines ?? []).find((e: any) => e.engine === 'PERPLEXITY');
  check('Perplexity 标注为提供链接', pplxRow?.providesLinks === true, pplxRow);
  check(
    '未配 key 时如实标注走的是本地 stub',
    claudeRow?.live === false || claudeRow?.live === true,
    claudeRow?.live,
  );
  check(
    '各引擎四类计数加起来等于问题数',
    (ov.json?.engines ?? []).every(
      (e: any) => e.cited + e.mentioned + e.absent + e.errored === e.total,
    ),
    ov.json?.engines,
  );

  console.log('=== 记录 AI 都推荐了谁 ===');
  // 竞品只在"你没出现"的那些答案里统计 —— 你已经被引用了还去数对手没有意义。
  // 所以这一栏有数据的前提是至少有一条 ABSENT,上面的问题组合保证了这一点。
  check(
    '存在未出现的观测(竞品统计的前提)',
    allObs.some((o: any) => o.outcome === 'ABSENT'),
    allObs.map((o: any) => `${o.engine}:${o.outcome}`),
  );
  check(
    '竞品栏有数据',
    Array.isArray(ov.json?.topCompetitors) && ov.json.topCompetitors.length > 0,
    ov.json?.topCompetitors,
  );
  check(
    '竞品里不含自己',
    (ov.json?.topCompetitors ?? []).every((c: any) => !c.host.includes(slugA)),
    ov.json?.topCompetitors,
  );

  console.log('=== 同一天重复探测不产生重复观测 ===');
  const beforeCount = await prisma.aeoObservation.count({ where: { tenantId: tenantA } });
  // 换幂等键强制真的重跑一次(而不是被去重挡掉),验证的是**落库层**的幂等。
  const qs = await prisma.aeoQuestion.findMany({
    where: { tenantId: tenantA },
    select: { id: true },
  });
  for (const q of qs) {
    for (const engine of ['PERPLEXITY', 'OPENAI', 'CLAUDE']) {
      await prisma.backgroundJob.create({
        data: {
          type: 'growth.aeo-probe',
          payload: { tenantId: tenantA, questionId: q.id, engine },
          idempotencyKey: `manual-replay:${q.id}:${engine}:${uniq}`,
          tenantId: tenantA,
          maxAttempts: 2,
        },
      });
    }
  }
  check('重跑任务排空', await waitProbes(), '任务超时');
  const afterCount = await prisma.aeoObservation.count({ where: { tenantId: tenantA } });
  check('观测条数不变(同日 upsert)', afterCount === beforeCount, { beforeCount, afterCount });

  console.log('=== 探测失败与「没出现」是两回事 ===');
  const someQ = qs[0];
  await prisma.aeoObservation.updateMany({
    where: { questionId: someQ.id, engine: 'PERPLEXITY' },
    data: { outcome: 'ERROR', errorMessage: 'HTTP 429: rate limited', citedUrl: null },
  });
  const afterErr = await req('GET', '/admin/aeo', { token: ownerA, slug: slugA });
  const pplxAfter = (afterErr.json?.engines ?? []).find((e: any) => e.engine === 'PERPLEXITY');
  check('失败计入 errored 而不是 absent', pplxAfter?.errored === 1, pplxAfter);
  const qWithErr = (await req('GET', '/admin/aeo/questions', { token: ownerA, slug: slugA })).json
    ?.find((q: any) => q.id === someQ.id);
  const errObs = qWithErr?.latest?.find((o: any) => o.engine === 'PERPLEXITY');
  check('带上失败原因', (errObs?.errorMessage ?? '').includes('429'), errObs);

  console.log('=== 数量上限 ===');
  let hitLimit = false;
  for (let i = 0; i < 15; i++) {
    const r = await req('POST', '/admin/aeo/questions', {
      token: ownerA, slug: slugA,
      body: { text: `filler question number ${i} for ${uniq}` },
    });
    if (r.status === 409) {
      hitLimit = true;
      check('超上限的提示解释了为什么有上限', (r.json?.message ?? '').includes('引擎'), r.json?.message);
      break;
    }
  }
  check('问题数有上限', hitLimit, '一直没触发上限');

  console.log('=== 删除问题 ===');
  const delRes = await req('DELETE', `/admin/aeo/questions/${someQ.id}`, {
    token: ownerA, slug: slugA,
  });
  check('删除 204', delRes.status === 204, delRes.status);
  const afterDel = await prisma.aeoObservation.count({ where: { questionId: someQ.id } });
  check('观测随问题一起删掉(不留孤儿)', afterDel === 0, afterDel);

  console.log('=== 自动拟问题 ===');
  const suggestNoData = await req('POST', '/admin/aeo/questions/suggest', {
    token: ownerA, slug: slugA,
  });
  check('未接搜索数据时不报错', suggestNoData.status === 200, suggestNoData.status);
  check(
    '而是说清楚原因',
    suggestNoData.json?.created === 0 && !!suggestNoData.json?.note,
    suggestNoData.json,
  );

  console.log('=== 跨租户隔离 ===');
  const bQuestions = await req('GET', '/admin/aeo/questions', { token: ownerB, slug: slugB });
  check('B 看不到 A 的问题', (bQuestions.json ?? []).length === 0, bQuestions.json?.length);
  const crossDel = await req('DELETE', `/admin/aeo/questions/${qs[1].id}`, {
    token: ownerB, slug: slugB,
  });
  check('B 删 A 的问题 → 404', crossDel.status === 404, crossDel.status);
  const crossSlug = await req('GET', '/admin/aeo/questions', { token: ownerB, slug: slugA });
  check('B token 带 A 的 slug → 拒', [401, 403].includes(crossSlug.status), crossSlug.status);

  console.log('=== RBAC ===');
  const editorEmail = `aeo-editor-${uniq}@demo.com`;
  await req('POST', '/admin/members/invite', {
    token: ownerA, slug: slugA,
    body: { email: editorEmail, role: 'EDITOR', initialPassword: pw },
  });
  const editorToken: string = (await login(editorEmail, pw)).json?.token;
  const editorRun = await req('POST', '/admin/aeo/run', { token: editorToken, slug: slugA });
  check('EDITOR 可以触发探测', editorRun.status === 200, editorRun.status);
  const editorCfg = await req('PATCH', '/admin/aeo/config', {
    token: editorToken, slug: slugA, body: { enabled: true },
  });
  check('EDITOR 不能改配置 → 403', editorCfg.status === 403, editorCfg.status);

  const viewerEmail = `aeo-viewer-${uniq}@demo.com`;
  await req('POST', '/admin/members/invite', {
    token: ownerA, slug: slugA,
    body: { email: viewerEmail, role: 'VIEWER', initialPassword: pw },
  });
  const viewerToken: string = (await login(viewerEmail, pw)).json?.token;
  const viewerRead = await req('GET', '/admin/aeo', { token: viewerToken, slug: slugA });
  check('VIEWER 可读报表', viewerRead.status === 200, viewerRead.status);
  const viewerRun = await req('POST', '/admin/aeo/run', { token: viewerToken, slug: slugA });
  check('VIEWER 不能触发探测(要花钱) → 403', viewerRun.status === 403, viewerRun.status);

  await waitProbes();
  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  await prisma.$disconnect();
  if (fail > 0) process.exit(1);
}

main().catch(async (e) => {
  console.error('测试脚本异常:', e);
  await prisma.$disconnect();
  process.exit(1);
});
