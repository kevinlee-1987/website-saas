import type { AiModelTier } from './providers/ai-provider';
import type { AiFeature } from './types';

// 功能 → 档位(供应商无关):
//   便宜任务(topic/seo)→ cheap
//   质量任务(content/product_opt)→ quality
// 具体模型由各 provider 的 modelFor(tier) 决定。
export const TIER_BY_FEATURE: Record<AiFeature, AiModelTier> = {
  topic: 'cheap',
  seo: 'cheap',
  content: 'quality',
  product_opt: 'quality',
  // 翻译/客服:走便宜档;整站生成是复杂结构化输出 → 质量档。
  translate: 'cheap',
  chat: 'cheap',
  site_gen: 'quality',
  // image 不走文本 token 公式(按张计价),tier 仅占位(不参与 image 结算)。
  image: 'cheap',
  // Agent 规划:需结构化输出 + 理解租户数据快照,走质量档(只在 plan 阶段消耗)。
  agent: 'quality',
  // 自动化文章:要读事实清单、逐句标注出处并保持可读性,便宜档做不到,
  // 而且它是无人值守直接对外发布的内容,省这点钱不划算。
  article: 'quality',
};
