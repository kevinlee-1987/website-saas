// 自测脚本:平台 API 配置(AppConfig,DB > env)+ 3 端点 + 守卫。
// 前提:API 已起在 http://localhost:3001,DB 已 seed,AiModule 已接进 app.module。
//       stub 模式(无真 key)即可跑通;env GEMINI_API_KEY 若配了真实 key,gemini 状态会是 env。
// 运行(由 Commander 整合后):tsx test/ai-config.e2e.ts
// 本 sub-agent 不自行启动 :3001,仅保证编译通过。
//
// 注意:本测试结束会把 DB 配置还原(清除写入的 key/model,defaultProvider 复位),
//       避免污染 ai.e2e(它依赖默认 claude + env gemini 回退)。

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
  console.log('=== 登录 ===');
  const adminLogin = await login((process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com'), (process.env.PLATFORM_ADMIN_PASSWORD ?? 'dev-only-change-me'));
  check('平台超管登录 200', adminLogin.status === 200, adminLogin.status);
  const adminToken: string = adminLogin.json?.token;

  // 租户 owner(用于验证非超管被拒)
  const ownerLogin = await login('owner@demo.com', 'demo1234');
  const ownerToken: string = ownerLogin.json?.token;

  console.log('=== GET 配置(超管;key 掩码)===');
  const cfg0 = await req('GET', '/platform/ai-config', { token: adminToken });
  check('GET ai-config 200', cfg0.status === 200, cfg0.status);
  check(
    'defaultProvider 是字符串',
    typeof cfg0.json?.defaultProvider === 'string' && cfg0.json.defaultProvider.length > 0,
    cfg0.json?.defaultProvider,
  );
  check(
    'providers 三家结构齐全',
    !!cfg0.json?.providers?.claude &&
      !!cfg0.json?.providers?.openai &&
      !!cfg0.json?.providers?.gemini,
  );
  check(
    'creditsPer1kTokens 是数字',
    typeof cfg0.json?.creditsPer1kTokens === 'number',
    cfg0.json?.creditsPer1kTokens,
  );
  // 绝不回明文:整个 body 不应出现长 key 串(掩码只露末 4 位,带 ... 前缀)
  const bodyStr = JSON.stringify(cfg0.json ?? {});
  check(
    'GET 不回 apiKey 明文字段',
    !('claudeApiKey' in (cfg0.json ?? {})) &&
      !('openaiApiKey' in (cfg0.json ?? {})) &&
      !('geminiApiKey' in (cfg0.json ?? {})),
  );
  // gemini:若 env 配了真实 key,应 configured:true / source:env(未写 DB 时)
  console.log('  [info] gemini 状态:', JSON.stringify(cfg0.json?.providers?.gemini));

  console.log('=== 非超管被拒 ===');
  const noAuth = await req('GET', '/platform/ai-config');
  check('无 token GET → 401', noAuth.status === 401, noAuth.status);
  const tenantGet = await req('GET', '/platform/ai-config', { token: ownerToken });
  check('租户 token GET → 403', tenantGet.status === 403, tenantGet.status);
  const tenantPost = await req('POST', '/platform/ai-config', {
    token: ownerToken,
    body: { defaultProvider: 'openai' },
  });
  check('租户 token POST → 403', tenantPost.status === 403, tenantPost.status);

  console.log('=== POST 改 defaultProvider + 写 key + model ===');
  const upd = await req('POST', '/platform/ai-config', {
    token: adminToken,
    body: {
      defaultProvider: 'openai',
      openaiApiKey: 'sk-test-1234567890ABCD',
      openaiModel: 'gpt-4o-mini-test',
      creditsPer1kTokens: 25,
    },
  });
  check('POST 200', upd.status === 200, upd.status);
  check('defaultProvider 改为 openai', upd.json?.defaultProvider === 'openai', upd.json?.defaultProvider);
  check(
    'openai 写入后 configured/source=db',
    upd.json?.providers?.openai?.configured === true &&
      upd.json?.providers?.openai?.source === 'db',
    upd.json?.providers?.openai,
  );
  check(
    'openai 掩码只露末 4 位(ABCD)',
    typeof upd.json?.providers?.openai?.masked === 'string' &&
      upd.json.providers.openai.masked === '...ABCD',
    upd.json?.providers?.openai?.masked,
  );
  check('openaiModel 回显', upd.json?.openaiModel === 'gpt-4o-mini-test', upd.json?.openaiModel);
  check('creditsPer1kTokens=25', upd.json?.creditsPer1kTokens === 25, upd.json?.creditsPer1kTokens);

  console.log('=== 空串清除 DB key(回退 env/none)===');
  const clr = await req('POST', '/platform/ai-config', {
    token: adminToken,
    body: { openaiApiKey: '', openaiModel: '', creditsPer1kTokens: 0 },
  });
  check('POST(清除)200', clr.status === 200, clr.status);
  check(
    'openai key 清除后 source 不再 db',
    clr.json?.providers?.openai?.source !== 'db',
    clr.json?.providers?.openai,
  );
  check('openaiModel 清除后为空', !clr.json?.openaiModel, clr.json?.openaiModel);
  check(
    'creditsPer1kTokens=0 → 回退默认(>0)',
    typeof clr.json?.creditsPer1kTokens === 'number' && clr.json.creditsPer1kTokens > 0,
    clr.json?.creditsPer1kTokens,
  );

  console.log('=== test 端点 ===');
  // 用一个假 key 测 → 应返 ok:false / 不泄漏 key / 不透传原始错误
  const testBad = await req('POST', '/platform/ai-config/test', {
    token: adminToken,
    body: { provider: 'claude', apiKey: 'sk-ant-fake-key-xxxx' },
  });
  check('test 端点 200', testBad.status === 200, testBad.status);
  check('test 返回 ok 布尔', typeof testBad.json?.ok === 'boolean', testBad.json);
  check(
    'test 失败不泄漏原始错误/key',
    testBad.json?.ok === false
      ? typeof testBad.json?.error === 'string' &&
          !testBad.json.error.includes('sk-ant-fake-key')
      : true,
    testBad.json,
  );
  // 无 key 的 provider 测(假设 openai 已清除 DB 且 env 无)→ ok:false / error 未配置
  const testNoKey = await req('POST', '/platform/ai-config/test', {
    token: adminToken,
    body: { provider: 'openai' },
  });
  check('test 无 key 端点 200', testNoKey.status === 200, testNoKey.status);
  check('test 无 key → ok:false', testNoKey.json?.ok === false, testNoKey.json);
  // 非法 provider → 400(DTO 校验)
  const testBadProvider = await req('POST', '/platform/ai-config/test', {
    token: adminToken,
    body: { provider: 'deepseek' },
  });
  check('test 非法 provider → 400', testBadProvider.status === 400, testBadProvider.status);

  console.log('=== 还原 DB 配置(避免污染 ai.e2e)===');
  // defaultProvider 复位 claude;清掉本测试写入的所有 DB key/model;credits 复位(清除回 env/默认)
  const restore = await req('POST', '/platform/ai-config', {
    token: adminToken,
    body: {
      defaultProvider: 'claude',
      claudeApiKey: '',
      openaiApiKey: '',
      geminiApiKey: '',
      claudeModel: '',
      openaiModel: '',
      geminiModel: '',
      creditsPer1kTokens: 0,
    },
  });
  check('还原 200', restore.status === 200, restore.status);
  check('还原后 defaultProvider=claude', restore.json?.defaultProvider === 'claude', restore.json?.defaultProvider);
  // env GEMINI_API_KEY 仍生效:还原后 gemini 应仍是 configured(source=env),证明 env 回退没丢
  console.log('  [info] 还原后 gemini 状态:', JSON.stringify(restore.json?.providers?.gemini));

  console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
