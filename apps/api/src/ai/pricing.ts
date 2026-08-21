import type { AiModelTier } from './providers/ai-provider';
import type { AiFeature } from './types';

// 档位倍率(供应商无关):贵档扣更多。
// 单一事实源:gateway 计费 与 /admin/ai/pricing 透明端点共用,避免漂移。
export const MULTIPLIER_BY_TIER: Record<AiModelTier, number> = {
  cheap: 1,
  quality: 3,
};

// ---------- 成本单价单一事实源(按 provider + 档位区分,微美元 / 1K token)----------
// costMicroUsd 仅用于成本归因报表(byProvider / totalCostMicroUsd),不影响对用户的 credits 扣费。
// 收敛到此处:gateway 与报表读同一张表,贴近各供应商真实定价、便于对齐调整。
// 数值为粗略对标价(可按真实账单调整);未知 provider 走 DEFAULT_COST。
interface CostRate {
  in: number; // 输入 / 1K token
  out: number; // 输出 / 1K token
}

const DEFAULT_COST: Record<AiModelTier, CostRate> = {
  cheap: { in: 1000, out: 5000 }, // $1 / $5 每 1M
  quality: { in: 3000, out: 15000 }, // $3 / $15 每 1M
};

// 各供应商档位单价(对标公开定价,微美元/1K)。缺省档位回退 DEFAULT_COST。
const COST_BY_PROVIDER: Record<string, Record<AiModelTier, CostRate>> = {
  // Claude:haiku 档 / sonnet 档
  claude: {
    cheap: { in: 800, out: 4000 },
    quality: { in: 3000, out: 15000 },
  },
  // OpenAI:gpt-4o-mini / gpt-4o
  openai: {
    cheap: { in: 150, out: 600 },
    quality: { in: 2500, out: 10000 },
  },
  // Gemini:2.5-flash / 2.5-pro
  gemini: {
    cheap: { in: 300, out: 1200 },
    quality: { in: 1250, out: 5000 },
  },
};

// 估算单次 token 成本(微美元),按真正服务的 provider + 档位取价。
export function estimateCostMicroUsd(
  provider: string,
  tier: AiModelTier,
  tokensIn: number,
  tokensOut: number,
): number {
  const table = COST_BY_PROVIDER[provider?.toLowerCase()] ?? DEFAULT_COST;
  const rate = table[tier] ?? DEFAULT_COST[tier];
  return Math.round(
    (Math.max(0, tokensIn) / 1000) * rate.in +
      (Math.max(0, tokensOut) / 1000) * rate.out,
  );
}

// 生图按张计价默认值(env AI_CREDITS_PER_IMAGE 覆盖)。
const DEFAULT_CREDITS_PER_IMAGE = 20;

// 生图单价:env 优先(正整数),否则默认。gateway / features / pricing 共用同一取值口径。
export function resolveCreditsPerImage(): number {
  const env = Number(process.env.AI_CREDITS_PER_IMAGE);
  if (Number.isFinite(env) && env > 0) return Math.floor(env);
  return DEFAULT_CREDITS_PER_IMAGE;
}

// 各功能中文名(费率透明展示用)。
export const FEATURE_LABEL: Record<AiFeature, string> = {
  content: '内容生成',
  seo: 'SEO Meta 生成',
  topic: '文章选题',
  product_opt: '产品页优化',
  translate: '多语言翻译',
  site_gen: 'AI 整站生成',
  image: 'AI 生图',
  chat: '询价客服',
  agent: 'AI 助手',
  article: '自动化文章',
};

// 代表性单次「典型用量」(in+out tokens),仅用于 estCreditsPerCall 估算展示。
// image 不走 token 公式(按张),此处不参与计算。
export const TYPICAL_TOKENS: Record<Exclude<AiFeature, 'image'>, number> = {
  content: 1600,
  seo: 500,
  topic: 700,
  product_opt: 1300,
  translate: 900,
  site_gen: 6000,
  chat: 600,
  // Agent plan:工具目录 + 租户数据快照 + 指令进 prompt,结构化 JSON 输出。
  agent: 3000,
  // 整篇文章:事实清单进 prompt + 千字级正文输出,是所有功能里最重的一次调用。
  article: 5000,
};

// 充值套餐档(静态;线下付款,refPriceRmb 仅展示参考)。
export interface CreditPackage {
  id: string;
  label: string;
  credits: number;
  refPriceRmb?: number;
}
export const CREDIT_PACKAGES: CreditPackage[] = [
  { id: 'starter', label: '入门包', credits: 5000, refPriceRmb: 99 },
  { id: 'pro', label: '专业包', credits: 20000, refPriceRmb: 349 },
  { id: 'scale', label: '规模包', credits: 100000, refPriceRmb: 1499 },
];
