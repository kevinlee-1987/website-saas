// contracts/growth-aeo.contract.ts
// 增长模块第四期：AI 引擎收录（AEO）。
// 归属：B(generalist)。Commander 冻结。
//
// **口径警告（对外文案与 UI 都必须遵守）：**
//
// 1. 各引擎给不给链接差别极大——Perplexity 大多数回答带链接，ChatGPT 少不少，
//    **Claude 根本不返回 URL**。所以在 Claude 上永远测不出"被引用"，
//    那是引擎特性，不是客户网站的问题。**绝不能把各引擎合成一个"AI 收录率"**：
//    同一个数字在不同引擎上含义完全不同，合起来就是在骗人。
// 2. "被引用"（答案里有你的网址）与"被提到"（只出现公司名）是两件事。
//    采购商点不过来，商业价值差着量级，必须分开计。
// 3. 这是**抽样探测**不是统计。同一个问题问两次答案可能不同，引擎也不保证稳定。
//    一律按"最近一次探测"表述，不承诺覆盖率、不做百分比外推。

export type AeoEngine = 'PERPLEXITY' | 'OPENAI' | 'CLAUDE';

export type AeoOutcome =
  | 'CITED'      // 答案里出现了本站链接
  | 'MENTIONED'  // 提到了公司名但没给链接
  | 'ABSENT'     // 完全没出现
  | 'ERROR';     // 探测失败（限流/超时）——与"没出现"必须区分，否则把故障读成坏消息

export interface AeoEngineInfo {
  engine: AeoEngine;
  label: string;
  /** 这个引擎是否**可能**给出链接。false 时该引擎永远不会产生 CITED。 */
  providesLinks: boolean;
  /** 是否已配置真实 API key；false 表示走的是本地 stub，数据仅供联调 */
  live: boolean;
}

export interface AeoQuestionDto {
  id: string;
  text: string;
  /** 由哪个机会词生成；手动添加时为空 */
  sourceQuery?: string;
  enabled: boolean;
  createdAt: string;
  /** 各引擎最近一次探测的结果 */
  latest: AeoObservationDto[];
}

export interface AeoObservationDto {
  engine: AeoEngine;
  outcome: AeoOutcome;
  citedUrl?: string;
  /** 这次答案里 AI 提到的其他公司域名 */
  competitors: string[];
  /** 答案节选，供人工复查判定是否准确 */
  snippet?: string;
  errorMessage?: string;
  checkedAt: string;
}

/** 单个引擎的最近一次汇总。刻意**不提供**跨引擎合计。 */
export interface AeoEngineSummaryDto {
  engine: AeoEngine;
  label: string;
  providesLinks: boolean;
  live: boolean;
  /** 本轮探测了多少个问题 */
  total: number;
  cited: number;
  mentioned: number;
  absent: number;
  errored: number;
  lastCheckedAt?: string;
}

export interface AeoOverviewDto {
  enabled: boolean;
  /** 尚不能启用的原因（未接域名 / 没有问题）。为空表示可用。 */
  blockedReason?: string;
  lastRunAt?: string;
  engines: AeoEngineSummaryDto[];
  /** AI 反复推荐、而你没出现的公司域名（按出现次数降序） */
  topCompetitors: { host: string; count: number }[];
  /** 一个问题都没被引用/提到的那些——第二期可以直接拿去写文章 */
  gapQuestionIds: string[];
}

export interface AeoConfigDto {
  enabled: boolean;
  engines: AeoEngine[];
  brandTerms: string[];
  lastRunAt?: string;
  blockedReason?: string;
}

export interface UpdateAeoConfigDto {
  enabled?: boolean;
  engines?: AeoEngine[];
  brandTerms?: string[];
}

export interface CreateAeoQuestionDto {
  text: string;
}

export interface SuggestAeoQuestionsResultDto {
  created: number;
  /** 没能生成时的原因 */
  note?: string;
}
