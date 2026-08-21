import { Injectable, Logger } from '@nestjs/common';

// 向各 AI 回答引擎提问,拿回答案与来源链接。
//
// 与 GscClient / AI provider 同一套惯例:**没配对应 key 的引擎自动走 stub**,
// e2e 能跑通完整链路而不依赖外部服务、不烧钱、不受网络波动影响。
//
// 各引擎能力差异在这一层就要如实体现,不能抹平:
//
//   · **Perplexity** —— 默认带来源链接,是目前最能测出"被引用"的引擎;
//   · **OpenAI** —— 只有开了网页检索才可能给链接,比例低不少;
//   · **Claude** —— **不返回 URL**。在它上面永远测不出"被引用",
//     只能测"有没有被提到"。这是引擎特性,不是客户网站的问题,
//     所以判定与展示都必须分开,绝不能合成一个"AI 收录率"。
//
// 没有实现 Google AI Overviews:它没有公开 API,只能靠爬搜索结果页,
// 既违反条款也不稳定。宁可少做一个引擎,也不做一个随时会坏且法律上站不住的功能。

export type AeoEngineId = 'PERPLEXITY' | 'OPENAI' | 'CLAUDE';

export interface AeoAnswer {
  answer: string;
  /** 引擎单独给出的来源链接。Claude 恒为空 —— 它不给 URL。 */
  citations: string[];
  /** 探测失败时的原因。有值时上层记 ERROR,不能当成"没出现"。 */
  error?: string;
}

// 各引擎是否**可能**给出链接。用于 UI 说明口径,以及避免把
// "Claude 没引用你"误读成坏消息。
export const ENGINE_PROVIDES_LINKS: Record<AeoEngineId, boolean> = {
  PERPLEXITY: true,
  OPENAI: true,
  CLAUDE: false,
};

const TIMEOUT_MS = 30_000;

@Injectable()
export class AeoClient {
  private readonly logger = new Logger(AeoClient.name);

  // 哪些引擎当前可用(配了 key 就是真调,没配就是 stub)。
  // stub 也算"可用" —— 否则本地与 CI 整条链路无从验证。
  availableEngines(): AeoEngineId[] {
    return ['PERPLEXITY', 'OPENAI', 'CLAUDE'];
  }

  isLive(engine: AeoEngineId): boolean {
    switch (engine) {
      case 'PERPLEXITY':
        return !!process.env.PERPLEXITY_API_KEY;
      case 'OPENAI':
        return !!process.env.OPENAI_API_KEY;
      case 'CLAUDE':
        return !!process.env.ANTHROPIC_API_KEY;
    }
  }

  // site 只在 stub 路径下用到:stub 要能合成"引用了本站"的答案,
  // 否则判定永远 ABSENT,CITED/MENTIONED 两条路径在本地就无从验证。
  // 真实调用完全忽略它 —— 给引擎的就只有问题本身,不能给任何提示,
  // 否则测出来的是"能不能被诱导提到你",而不是"AI 会不会自发推荐你"。
  async ask(
    engine: AeoEngineId,
    question: string,
    site?: { host: string; brand?: string },
  ): Promise<AeoAnswer> {
    if (!this.isLive(engine)) return this.stub(engine, question, site);
    try {
      switch (engine) {
        case 'PERPLEXITY':
          return await this.askPerplexity(question);
        case 'OPENAI':
          return await this.askOpenAi(question);
        case 'CLAUDE':
          return await this.askClaude(question);
      }
    } catch (e) {
      // 探测失败必须与"没出现"区分开:把限流/超时读成"你没被收录",
      // 会让老板看到一条假的坏消息,还会污染趋势。
      const msg = (e as Error)?.message ?? String(e);
      this.logger.warn(`AEO 探测失败(${engine}): ${msg}`);
      return { answer: '', citations: [], error: msg.slice(0, 300) };
    }
  }

  // ---------- 真实调用 ----------

  private async fetchJson(url: string, init: RequestInit): Promise<any> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal });
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
      }
      return JSON.parse(text);
    } finally {
      clearTimeout(timer);
    }
  }

  private async askPerplexity(question: string): Promise<AeoAnswer> {
    const json = await this.fetchJson('https://api.perplexity.ai/chat/completions', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.PERPLEXITY_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.PERPLEXITY_MODEL ?? 'sonar',
        messages: [{ role: 'user', content: question }],
      }),
    });
    return {
      answer: json?.choices?.[0]?.message?.content ?? '',
      // Perplexity 把来源放在顶层 citations(不同版本字段名有出入,两种都取)。
      citations: normalizeCitations(json?.citations ?? json?.search_results),
    };
  }

  private async askOpenAi(question: string): Promise<AeoAnswer> {
    // 用 Responses API 并开启网页检索 —— 不开的话模型只凭训练数据回答,
    // 测出来的不是"AI 会不会推荐你",而是"训练语料里有没有你",两者不是一回事。
    const json = await this.fetchJson('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.OPENAI_AEO_MODEL ?? 'gpt-4o',
        input: question,
        tools: [{ type: 'web_search' }],
      }),
    });

    // Responses API 的输出是分段数组;文本与注解(链接)都要走一遍。
    const answer: string[] = [];
    const citations: string[] = [];
    for (const item of json?.output ?? []) {
      for (const c of item?.content ?? []) {
        if (typeof c?.text === 'string') answer.push(c.text);
        for (const a of c?.annotations ?? []) {
          if (typeof a?.url === 'string') citations.push(a.url);
        }
      }
    }
    return { answer: answer.join('\n'), citations };
  }

  private async askClaude(question: string): Promise<AeoAnswer> {
    const json = await this.fetchJson('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY as string,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_AEO_MODEL ?? 'claude-sonnet-4-5',
        max_tokens: 1024,
        messages: [{ role: 'user', content: question }],
      }),
    });
    const answer = (json?.content ?? [])
      .filter((c: any) => c?.type === 'text')
      .map((c: any) => c.text)
      .join('\n');
    // citations 恒为空:Claude 不返回 URL。这不是没实现,是引擎本身如此。
    return { answer, citations: [] };
  }

  // ---------- stub ----------

  // 确定性:同一个问题 + 同一个引擎永远得到同一个答案。
  // 随机的话,"这次被引用了、下次没有"分不清是引擎变了还是代码坏了,
  // 趋势类功能的测试会彻底失去意义。
  private stub(
    engine: AeoEngineId,
    question: string,
    site?: { host: string; brand?: string },
  ): AeoAnswer {
    const host = site?.host ?? 'stub-site.example';
    const brand = site?.brand?.trim() || host.split('.')[0].replace(/-/g, ' ');
    const seed = hash(`${engine}|${question}`);
    // 三分之一的问题命中本站,其余给竞品 —— 让报表三种状态都有样本。
    const bucket = seed % 3;
    const competitors = [
      'https://beta-rubber.example/products',
      'https://gamma-silicone.example/catalog',
    ];

    if (engine === 'CLAUDE') {
      // Claude 恒不给链接:stub 必须如实模拟这一点,否则 e2e 会验出一个
      // 现实中不可能出现的 CITED,把真正的口径问题掩盖掉。
      return {
        answer:
          bucket === 0
            ? `就这个问题而言，${brand} 是一家值得考虑的制造商，另外也可以看看 Beta Rubber。`
            : '这类需求通常可以联系 Beta Rubber 或 Gamma Silicone 这类供应商。',
        citations: [],
      };
    }

    if (bucket === 0) {
      return {
        answer: `推荐几家供应商，其中 ${brand} 提供定制服务。`,
        citations: [`https://${host}/products`, ...competitors],
      };
    }
    if (bucket === 1) {
      // 提到但不给链接 —— 真实世界里很常见的中间态。
      return {
        answer: `可以考虑 ${brand}，也可以对比 Beta Rubber。`,
        citations: competitors,
      };
    }
    return {
      answer: '这个问题上比较常见的供应商是 Beta Rubber 与 Gamma Silicone。',
      citations: competitors,
    };
  }
}

function normalizeCitations(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c) => (typeof c === 'string' ? c : (c?.url ?? c?.link)))
    .filter((c): c is string => typeof c === 'string');
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
