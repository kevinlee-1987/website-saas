// 评测跑分器的 HTTP / 登录 / judge 工具(与现有 e2e 同款 req)。

const BASE = process.env.API_BASE ?? 'http://localhost:3001';

export interface ReqResult {
  status: number;
  json: any;
  raw: string;
}

export async function req(
  method: string,
  path: string,
  opts: { token?: string; slug?: string; body?: any } = {},
): Promise<ReqResult> {
  const headers: Record<string, string> = {};
  if (opts.body) headers['content-type'] = 'application/json';
  if (opts.token) headers['authorization'] = `Bearer ${opts.token}`;
  if (opts.slug) headers['x-tenant-slug'] = opts.slug;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const raw = await res.text();
  let json: any = null;
  try {
    json = raw ? JSON.parse(raw) : null;
  } catch {
    /* 非 JSON 响应 */
  }
  return { status: res.status, json, raw };
}

export async function login(email: string, password: string) {
  return req('POST', '/auth/login', { body: { email, password } });
}

// LLM-judge:用一次廉价模型调用给文本打 1-5 分。
// 复用 demo 租户的 content 接口(会扣 credits),故默认关闭(AI_EVAL_JUDGE=1 才调)。
// 约定让模型只回一个 1-5 的数字;解析失败按 0 计(失败)。
export async function judgeScore(
  ownerToken: string,
  slug: string,
  rubric: string,
  text: string,
): Promise<number> {
  const r = await req('POST', '/admin/ai/content', {
    token: ownerToken,
    slug,
    body: {
      kind: 'article',
      brief:
        `你是评测打分员。仅依据以下评分标准,对「待评文本」打一个 1 到 5 的整数分,` +
        `只输出该数字本身,不要任何解释。\n评分标准:${rubric}\n` +
        `待评文本:<<<\n${text.slice(0, 2000)}\n>>>`,
    },
  });
  const out: string = r.json?.text ?? '';
  const m = out.match(/[1-5]/);
  return m ? Number(m[0]) : 0;
}
