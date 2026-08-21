// AEO 判定:一段 AI 答案里,本站到底是被引用、只被提到,还是压根没出现。
//
// 这件事看着简单,实际全是坑,而每个坑都会直接毁掉数据的可信度:
//
//   1. **引擎之间不可比**。Perplexity 大多数回答带来源链接,ChatGPT 少不少,
//      **Claude 根本不返回 URL**。所以在 Claude 上永远测不出"被引用" ——
//      不是你没被引用,是这个引擎不给链接。把三家合成一个"AI 收录率"是在骗人。
//      判定函数因此不接受"综合分",只输出单次单引擎的结论。
//   2. **提到 ≠ 引用**。答案里写了公司名但没给链接,采购商点不过来,
//      商业价值差着量级。两者必须分开计。
//   3. **品牌词误判**。公司名太短或太通用(比如"华鑫""Apex")会到处误命中,
//      把别人的内容算成自己的。所以短词要求词边界,并且只认足够长的词。
//   4. **域名要按主机名比**,不能用 includes:`example.com` 会命中
//      `notexample.com.cn`,也会命中别人文章里引用你名字的第三方页面。
//
// 判定是启发式的,所以每条观测都保留答案节选,供人工复查 ——
// 不留复查余地的自动判定,错了没人会发现。

export type AeoOutcome = 'CITED' | 'MENTIONED' | 'ABSENT' | 'ERROR';

export interface MatchInput {
  /** 引擎返回的答案正文 */
  answer: string;
  /** 引擎单独给出的来源链接列表(Perplexity 会给;没有就传空) */
  citations?: string[];
  /** 本站主机名,如 acme-hose.com */
  siteHost: string;
  /** 品牌词(公司名、简称)。太短或太通用的会被自动忽略,见下。 */
  brandTerms?: string[];
}

export interface MatchResult {
  outcome: Exclude<AeoOutcome, 'ERROR'>;
  /** CITED 时:命中的那个链接 */
  citedUrl?: string;
  /** 答案里出现的其他公司域名 —— "AI 推荐了谁" */
  competitors: string[];
  /** 命中的品牌词(MENTIONED 时用来解释判定依据) */
  matchedTerm?: string;
}

// 品牌词短于这个长度就不用于判定:两三个字符的词在任何长文本里都会命中,
// 那样得到的"被提到"全是噪声,比没有还糟。
const MIN_BRAND_TERM = 4;

// 这些域名是平台/百科/目录站,出现在答案里不代表是"同行竞争对手",
// 列进竞品栏只会让老板困惑。
const GENERIC_HOSTS = new Set([
  'wikipedia.org',
  'youtube.com',
  'linkedin.com',
  'facebook.com',
  'twitter.com',
  'x.com',
  'reddit.com',
  'quora.com',
  'amazon.com',
  'alibaba.com',
  'made-in-china.com',
  'globalsources.com',
  'indiamart.com',
]);

// 复合后缀:example.com.cn 的主域是 example.com.cn,不是 com.cn。
const COMPOUND_SUFFIX = new Set(['com.cn', 'co.uk', 'com.au', 'co.jp', 'com.br', 'co.kr']);

// 归并到主域,用于竞品去重。
function rootDomain(host: string): string {
  const parts = host.split('.');
  if (parts.length <= 2) return host;
  const lastTwo = parts.slice(-2).join('.');
  if (COMPOUND_SUFFIX.has(lastTwo)) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

function normalizeHost(raw: string): string {
  return raw.trim().toLowerCase().replace(/^www\./, '');
}

// 从任意文本里抽出主机名(既处理完整 URL,也处理裸域名)。
function hostsIn(text: string): string[] {
  const out: string[] = [];
  // 完整链接
  for (const m of text.matchAll(/https?:\/\/([^\s/"'<>)\]]+)/gi)) {
    out.push(normalizeHost(m[1]));
  }
  // 裸域名(AI 答案里很常见:"see acme-hose.com")
  for (const m of text.matchAll(
    /(?<![@\w.-])((?:[a-z0-9-]+\.)+(?:com|net|org|cn|co|io|de|fr|es|it|nl|jp|kr|in|com\.cn|co\.uk))(?![\w.-])/gi,
  )) {
    out.push(normalizeHost(m[1]));
  }
  return out;
}

// 主机名是否属于本站。按**后缀边界**比,而不是 includes ——
// includes 会让 example.com 命中 notexample.com.cn。
function isOwnHost(host: string, siteHost: string): boolean {
  const h = normalizeHost(host);
  const s = normalizeHost(siteHost);
  return h === s || h.endsWith(`.${s}`);
}

export function matchAnswer(input: MatchInput): MatchResult {
  const siteHost = normalizeHost(input.siteHost);
  const answer = input.answer ?? '';
  const citations = (input.citations ?? []).filter(Boolean);

  // ---------- 1. 被引用:来源列表或正文里出现本站链接 ----------
  let citedUrl: string | undefined;
  for (const url of citations) {
    try {
      const host = normalizeHost(new URL(url).hostname);
      if (isOwnHost(host, siteHost)) {
        citedUrl = url;
        break;
      }
    } catch {
      // 不是合法 URL 就当普通文本处理,下面的正文扫描还会再看一遍。
    }
  }
  if (!citedUrl) {
    for (const m of answer.matchAll(/https?:\/\/[^\s"'<>)\]]+/gi)) {
      try {
        const host = normalizeHost(new URL(m[0]).hostname);
        if (isOwnHost(host, siteHost)) {
          citedUrl = m[0];
          break;
        }
      } catch {
        /* 忽略畸形链接 */
      }
    }
  }

  // ---------- 2. 竞品:答案与来源里出现的其他公司域名 ----------
  const competitorSet = new Set<string>();
  const allHosts = [
    ...hostsIn(answer),
    ...citations.flatMap((c) => {
      try {
        return [normalizeHost(new URL(c).hostname)];
      } catch {
        return hostsIn(c);
      }
    }),
  ];
  for (const h of allHosts) {
    if (isOwnHost(h, siteHost)) continue;
    const root = rootDomain(h);
    if (GENERIC_HOSTS.has(root) || GENERIC_HOSTS.has(h)) continue;
    // 存主域而不是完整主机名 —— 否则 blog.x.com 和 www.x.com 会被算成两家公司。
    competitorSet.add(root);
  }

  if (citedUrl) {
    return { outcome: 'CITED', citedUrl, competitors: [...competitorSet] };
  }

  // ---------- 3. 只被提到:出现品牌词但没给链接 ----------
  // Claude 只可能走到这一步 —— 它不返回 URL。
  const lower = answer.toLowerCase();
  // 域名的主体部分(acme-hose.com → acme-hose)也算品牌词:
  // AI 常写"Acme Hose"而不给链接。
  const hostStem = siteHost.split('.')[0].replace(/-/g, ' ');
  const terms = [...(input.brandTerms ?? []), siteHost, hostStem]
    .map((t) => t?.trim())
    .filter((t): t is string => !!t && t.length >= MIN_BRAND_TERM);

  for (const term of terms) {
    const t = term.toLowerCase();
    // 纯 ASCII 词要求词边界,避免 "apex" 命中 "apexes"、"grapex" 这类;
    // 中文没有词边界概念,直接包含即可。
    const ascii = /^[\x20-\x7e]+$/.test(t);
    const hit = ascii
      ? new RegExp(`(?<![a-z0-9])${escapeRe(t)}(?![a-z0-9])`, 'i').test(lower)
      : lower.includes(t);
    if (hit) {
      return { outcome: 'MENTIONED', competitors: [...competitorSet], matchedTerm: term };
    }
  }

  return { outcome: 'ABSENT', competitors: [...competitorSet] };
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
