import { parseJsonLoose } from './llm.util';

export function validateSiteOutput(text: string, step: 'brief' | 'proposals' | 'apply' | 'generate') {
  const parsed = parseJsonLoose(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('AI 输出不完整，未生成可用方案，请重试');
  if (step === 'brief' && (typeof parsed.brief !== 'string' || !parsed.brief.trim())) throw new Error('AI 未返回有效需求摘要，请重试');
  if (step === 'proposals' && (!Array.isArray(parsed.proposals) || parsed.proposals.length < 2 || parsed.proposals.some((p: any) => !p || typeof p.name !== 'string' || !p.name.trim() || !p.theme))) throw new Error('AI 未返回完整的设计方案，请重试');
  if ((step === 'apply' || step === 'generate') && (!Array.isArray(parsed.products) || !parsed.products.length || !Array.isArray(parsed.posts) || !parsed.posts.length)) throw new Error('AI 未返回完整网站内容，请重试');
  if (step === 'apply' && (!Array.isArray(parsed.pages) || !parsed.pages.some((p: any) => Array.isArray(p?.blocks) && p.blocks.length > 0))) throw new Error('AI 未返回可用页面，请重试');
  return parsed;
}
