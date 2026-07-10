/**
 * AI 质量评测集 + 回归跑分器(Wave3c)
 * =====================================================================
 * 用途:8 个 AI 功能(content / seo / topic / product_opt / translate /
 *       site_gen / image / chat)的「改 prompt / 换供应商 / 调模型前」回归门。
 *       打真实接口(真实 Gemini/Claude/...),跑确定性断言,输出评分卡。
 *       这是「靠 AI 消耗赢利」模式的质量护栏:每次动 AI 链路前先跑一遍,
 *       通过率明显下滑就别上。
 *
 * 前提:API 已起在 http://localhost:3001,DB 已 seed。
 *       本脚本会自动用平台超管给 demo 充足额度(评测本身会扣 credits,属预期)。
 *
 * 用法:
 *   THROTTLE_DISABLED=1 tsx test/ai-eval/run.ts                 # 跑全部 8 功能
 *   THROTTLE_DISABLED=1 tsx test/ai-eval/run.ts --feature=content   # 只跑某功能
 *   THROTTLE_DISABLED=1 tsx test/ai-eval/run.ts --skip=site_gen,image  # 跳过慢/耗额度功能
 *   AI_EVAL_JUDGE=1 THROTTLE_DISABLED=1 tsx test/ai-eval/run.ts --feature=content  # 启用 LLM-judge
 *
 *   (Windows PowerShell:$env:THROTTLE_DISABLED=1; tsx test/ai-eval/run.ts)
 *
 * 退出码:有任一 check 失败 → 非 0(便于 CI / 手动门拦截)。
 *
 * judge 钩子:默认关闭。env AI_EVAL_JUDGE=1 才对带 judge 的用例额外做一次廉价
 *       模型打分(1-5,<3 计失败)。judge 自身也扣 credits 且有 flaky 风险,故默认不开。
 *
 * 慢功能:site_gen / image 慢且耗额度,用例已压到 2-3 例;可 --skip 跳过。
 */
import { req, login, judgeScore, ReqResult } from './harness';
import { EvalContext, EvalCase, FeatureSuite } from './types';

import contentSuite from './content.cases';
import seoSuite from './seo.cases';
import topicSuite from './topic.cases';
import productOptSuite from './product_opt.cases';
import translateSuite from './translate.cases';
import siteGenSuite from './site_gen.cases';
import imageSuite from './image.cases';
import chatSuite from './chat.cases';

const ALL_SUITES: FeatureSuite[] = [
  contentSuite,
  seoSuite,
  topicSuite,
  productOptSuite,
  translateSuite,
  siteGenSuite,
  imageSuite,
  chatSuite,
];

const DEMO_SLUG = 'demo';
const JUDGE_ON = process.env.AI_EVAL_JUDGE === '1';

interface CaseResult {
  caseName: string;
  passed: boolean;
  failures: string[]; // 失败的 check msg(含实际 status/片段)
}
interface FeatureResult {
  feature: string;
  results: CaseResult[];
}

function parseArgs() {
  const args = process.argv.slice(2);
  let only: string | null = null;
  let skip: string[] = [];
  for (const a of args) {
    if (a.startsWith('--feature=')) only = a.slice('--feature='.length).trim();
    else if (a.startsWith('--skip=')) skip = a.slice('--skip='.length).split(',').map((s) => s.trim()).filter(Boolean);
  }
  return { only, skip };
}

function toCtx(r: ReqResult): EvalContext {
  return { status: r.status, json: r.json, raw: r.raw };
}

async function runCase(
  suite: FeatureSuite,
  c: EvalCase,
  ctxAuth: { ownerToken: string },
): Promise<CaseResult> {
  const opts =
    suite.auth === 'public'
      ? { slug: DEMO_SLUG, body: c.input }
      : { token: ctxAuth.ownerToken, slug: DEMO_SLUG, body: c.input };

  let r: ReqResult;
  try {
    r = await req('POST', suite.path, opts);
  } catch (e: any) {
    return { caseName: c.name, passed: false, failures: [`请求异常: ${e?.message ?? e}`] };
  }
  const ctx = toCtx(r);

  const failures: string[] = [];
  for (const chk of c.checks) {
    let ok = false;
    try {
      ok = chk.fn(ctx);
    } catch (e: any) {
      ok = false;
    }
    if (!ok) {
      // 失败附实际信息:状态 + 响应体片段(便于定位)。
      const snippet = (ctx.raw ?? '').slice(0, 160).replace(/\s+/g, ' ');
      failures.push(`${chk.msg}  [status=${ctx.status} body=${snippet}]`);
    }
  }

  // 可选 LLM-judge(默认关闭):只对预期 200 且响应成功的用例打分。
  if (JUDGE_ON && c.judge && ctx.status === 200) {
    try {
      const text = c.judge.extract(ctx);
      const score = await judgeScore(ctxAuth.ownerToken, DEMO_SLUG, c.judge.rubric, text);
      if (score < 3) failures.push(`judge 评分 ${score}/5 (<3) [${c.judge.rubric}]`);
    } catch (e: any) {
      failures.push(`judge 调用异常: ${e?.message ?? e}`);
    }
  }

  return { caseName: c.name, passed: failures.length === 0, failures };
}

async function main() {
  const { only, skip } = parseArgs();

  console.log('=== AI 评测跑分器 / 登录 + 备额度 ===');
  const adminLogin = await login((process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com'), (process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me'));
  if (adminLogin.status !== 200 || !adminLogin.json?.token) {
    console.error('平台超管登录失败,无法备额度。', adminLogin.status, adminLogin.raw?.slice(0, 200));
    process.exit(2);
  }
  const adminToken: string = adminLogin.json.token;

  const ownerLogin = await login('owner@demo.com', 'demo1234');
  if (ownerLogin.status !== 200 || !ownerLogin.json?.token) {
    console.error('demo owner 登录失败。', ownerLogin.status, ownerLogin.raw?.slice(0, 200));
    process.exit(2);
  }
  const ownerToken: string = ownerLogin.json.token;

  // demo 租户 id → 充足额度(评测会扣费;留大额度避免中途 402 误判)。
  const tenants = await req('GET', '/platform/tenants', { token: adminToken });
  const demo = (tenants.json ?? []).find((t: any) => t.slug === DEMO_SLUG);
  if (!demo?.id) {
    console.error('未找到 demo 租户,无法备额度。');
    process.exit(2);
  }
  const grant = await req('POST', `/platform/tenants/${demo.id}/ai-credits`, {
    token: adminToken,
    body: { amount: 100000 },
  });
  console.log(`  demo 充值 → status=${grant.status}, 余额=${grant.json?.aiCredits ?? '?'}`);
  if (JUDGE_ON) console.log('  LLM-judge: 已启用(AI_EVAL_JUDGE=1)');

  // 选择要跑的 suites。
  let suites = ALL_SUITES;
  if (only) {
    suites = suites.filter((s) => s.feature === only);
    if (suites.length === 0) {
      console.error(`未知 --feature=${only}。可选: ${ALL_SUITES.map((s) => s.feature).join(', ')}`);
      process.exit(2);
    }
  }
  if (skip.length) suites = suites.filter((s) => !skip.includes(s.feature));

  console.log(
    `\n将跑 ${suites.length} 个功能: ${suites.map((s) => s.feature + (s.slow ? '(慢)' : '')).join(', ')}\n`,
  );

  const featureResults: FeatureResult[] = [];
  for (const suite of suites) {
    console.log(`--- ${suite.feature} (${suite.cases.length} 例) ---`);
    const results: CaseResult[] = [];
    for (const c of suite.cases) {
      const res = await runCase(suite, c, { ownerToken });
      results.push(res);
      console.log(`  ${res.passed ? 'PASS' : 'FAIL'}  ${res.caseName}`);
      if (!res.passed) res.failures.forEach((f) => console.log(`        - ${f}`));
    }
    featureResults.push({ feature: suite.feature, results });
  }

  // ---- 评分卡 ----
  console.log('\n========================= 评分卡 =========================');
  let totalPass = 0;
  let totalCases = 0;
  for (const fr of featureResults) {
    const pass = fr.results.filter((r) => r.passed).length;
    const total = fr.results.length;
    totalPass += pass;
    totalCases += total;
    const rate = total ? ((pass / total) * 100).toFixed(0) : '0';
    const bar = pass === total ? 'OK ' : '!! ';
    console.log(`  ${bar}${fr.feature.padEnd(12)} ${pass}/${total}  (${rate}%)`);
  }
  const overall = totalCases ? ((totalPass / totalCases) * 100).toFixed(1) : '0';
  console.log('  ---------------------------------------------------------');
  console.log(`  总计: ${totalPass}/${totalCases} 通过  总通过率 ${overall}%`);
  console.log('=========================================================');

  // ---- 失败明细 ----
  const failedFeatures = featureResults.filter((fr) => fr.results.some((r) => !r.passed));
  if (failedFeatures.length) {
    console.log('\n--- 失败项明细 ---');
    for (const fr of failedFeatures) {
      for (const r of fr.results.filter((x) => !x.passed)) {
        console.log(`  [${fr.feature}] ${r.caseName}`);
        r.failures.forEach((f) => console.log(`      - ${f}`));
      }
    }
  }

  if (totalCases - totalPass > 0) process.exit(1);
}

main().catch((e) => {
  console.error('评测跑分器异常:', e);
  process.exit(1);
});
