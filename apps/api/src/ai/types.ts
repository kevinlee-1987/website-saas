// 与 contracts/ai.contract.ts 对齐的本地类型(只消费,不改 contracts/)。
import type { BlockNode } from '../page/blocks.registry';

export type AiFeature =
  | 'content'
  | 'seo'
  | 'topic'
  | 'product_opt'
  | 'translate'
  | 'site_gen'
  | 'image'
  | 'chat'
  | 'agent'; // AI Agent 执行层(规划阶段消耗;执行不另扣)

// ---------- 翻译 ----------
export interface AiTranslateResult {
  text: string;
}

// ---------- 一键换风格(返草稿 blocks,不落库)----------
export interface AiRestyleResult {
  blocks: BlockNode[];
}

// ---------- 字段级 ✦AI 文案(返草稿文本)----------
export interface AiComposeFieldResult {
  text: string;
}

// ---------- 整站生成 ----------
export interface AiGenerateSiteResult {
  themeId?: string;
  productsCreated: number;
  postsCreated: number;
  pagesCreated: number;
  summary: string;
}

// ---------- 向导式整站生成(澄清 → 多方案 → 落地;均消耗 site_gen)----------
// step1:理解需求
export interface AiSiteBriefDto {
  brief: string;
  questions: string[];
  suggestedName?: string;
}
// step2:多方案(只读不落库)
export interface AiSiteProposal {
  id: string; // p1 / p2 / p3
  name: string;
  style: string;
  description: string;
  theme: { primary: string; bg: string };
  sampleHeadline: string;
  structure: string[];
}
export interface AiSiteProposalsDto {
  proposals: AiSiteProposal[];
}

// ---------- 生图 ----------
export interface AiImageResult {
  mediaId: string;
  url: string;
}

// ---------- 询价客服 ----------
export interface AiChatResult {
  reply: string;
}

export interface AiGenerateResult {
  text: string;
}

export interface AiSeoMetaResult {
  metaTitle: string;
  metaDesc: string;
  keywords: string[];
}

export interface AiTopicResult {
  topics: { title: string; angle: string; score: number }[];
}

export interface AiProductOptimizeResult {
  title: string;
  description: string;
  suggestions: string[];
}

// ---------- AI Agent 执行层(本地副本,对齐 contracts/ai.contract.ts)----------
export interface AgentActionDto {
  tool: string;
  args: Record<string, unknown>;
  label?: string;
  mutating: boolean;
}
export interface AgentPlanDto {
  summary: string;
  actions: AgentActionDto[];
  clarification?: string;
}
export interface AgentActionResult {
  tool: string;
  label?: string;
  ok: boolean;
  message: string;
  ref?: string;
}
export interface AgentExecuteResultDto {
  results: AgentActionResult[];
}
export interface AgentToolDef {
  name: string;
  label: string;
  mutating: boolean;
}

export interface AiUsageDto {
  id: string;
  feature: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  creditsConsumed: number;
  createdAt: string;
}

export interface AiBalanceDto {
  aiCredits: number;
}

// ---------- 平台 API 配置(SUPER_ADMIN;DB > env)----------
export interface AiProviderKeyStatus {
  configured: boolean;
  source: 'db' | 'env' | 'none';
  masked?: string; // 末 4 位掩码,只读不回明文
}
export interface AppConfigDto {
  defaultProvider: string;
  providers: {
    claude: AiProviderKeyStatus;
    openai: AiProviderKeyStatus;
    gemini: AiProviderKeyStatus;
  };
  claudeModel?: string;
  openaiModel?: string;
  geminiModel?: string;
  creditsPer1kTokens: number;
}
export interface TestProviderResult {
  ok: boolean;
  latencyMs?: number;
  error?: string;
}

// ---------- 赢利运营:用量/收入报表 ----------
export interface FeatureUsageStat {
  feature: string;
  credits: number;
  calls: number;
}
export interface ProviderUsageStat {
  provider: string;
  credits: number;
  calls: number;
}

// 租户自助用量看板(本租户)
export interface AiUsageSummaryDto {
  balance: number;
  totalConsumed: number;
  byFeature: FeatureUsageStat[];
  recent: AiUsageDto[];
  lowCredits: boolean;
}

// 平台用量/收入报表(SUPER_ADMIN / BILLING)
export interface PlatformTenantUsage {
  tenantId: string;
  slug: string;
  name: string;
  consumed: number;
  balance: number;
}
export interface PlatformAiReportDto {
  totalCreditsConsumed: number;
  totalCreditsGranted: number;
  totalCostMicroUsd: number;
  byFeature: FeatureUsageStat[];
  byProvider: ProviderUsageStat[];
  topTenants: PlatformTenantUsage[];
}

// ---------- 计量产品化:费率透明 + 用量计算器 ----------
export type AiPricingMode = 'token' | 'image';
export interface AiFeatureRate {
  feature: AiFeature;
  label: string;
  tier: 'cheap' | 'quality';
  multiplier: number;
  mode: AiPricingMode;
  estCreditsPerCall: number;
}
export interface AiCreditPackage {
  id: string;
  label: string;
  credits: number;
  refPriceRmb?: number;
}
export interface AiPricingDto {
  creditsPer1kTokens: number;
  creditsPerImage: number;
  balance: number;
  features: AiFeatureRate[];
  packages: AiCreditPackage[];
}

// ---------- 自助充值申请闭环 ----------
export type TopupStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export interface TopupRequestDto {
  id: string;
  tenantId: string;
  tenantSlug?: string;
  tenantName?: string;
  amount: number;
  packageId?: string;
  note?: string;
  status: TopupStatus;
  createdAt: string;
  reviewedAt?: string;
}
