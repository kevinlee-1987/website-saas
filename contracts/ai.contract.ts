// contracts/ai.contract.ts
// AI 功能 + 计量/额度(赢利层)。文本默认 Claude;所有功能经 AiGateway(查额度→调模型→记用量→扣额度)。
// Slice 1:内容生成 / SEO / 文章选题 / 产品页优化 + 额度查询 + 平台充值。
// 归属实现: Sub-agent AI Product Expert(后端)+ Sub-agent C(前端)。Phase 2+ 扩展,Commander 冻结。
import type { BlockNode } from './blocks.contract';
import type { SkinId, ThemeConsoleTokens } from './theme.contract';

export type AiFeature =
  | 'content'
  | 'seo'
  | 'topic'
  | 'product_opt'
  | 'translate'
  | 'site_gen'
  | 'image'
  | 'chat'
  | 'agent'         // AI Agent 执行层(规划阶段消耗;执行不另扣)
  | 'article';      // 自动化整篇文章(增长第二期;必须逐句标注事实出处)

// ---------- 多语言翻译 ----------
export interface AiTranslateDto {
  text: string;            // 待翻译文本
  targetLang: string;      // 目标语言,如 en / ja / es
  sourceLang?: string;     // 源语言(可选,自动检测)
}
export interface AiTranslateResult {
  text: string;
}

// ---------- AI 整站生成(描述业务 → 主题 + 示例产品/文章草稿)----------
export interface AiGenerateSiteDto {
  businessDesc: string;    // 业务描述
  productCount?: number;   // 生成示例产品数,默认 3,封顶 8
  postCount?: number;      // 生成示例文章数,默认 2,封顶 5
  lang?: string;
}
export interface AiGenerateSiteResult {
  status?: 'complete' | 'partial';
  warnings?: string[];
  themeId?: string;        // 新建/更新的主题
  productsCreated: number;
  postsCreated: number;
  pagesCreated: number;    // AI 编排的整页区块草稿(挂 /site/pages/<slug>)
  summary: string;
}

// ---------- 向导式整站生成(澄清 → 多方案 → 落地)----------
// 三步都消耗 site_gen 额度;brief/proposals 只读不写,apply 才落库(复用 generateSite 建主题/产品/文章)。
// step1:理解需求 → 需求摘要(可编辑)+ 澄清问题(可选答)
export interface AiSiteBriefRequestDto { businessDesc: string; lang?: string; }
export interface AiSiteBriefDto {
  brief: string;            // AI 对业务的理解总结(用户可编辑后带入下一步)
  questions: string[];      // 澄清问题(用户可选回答)
  suggestedName?: string;   // 建议站点/品牌名
}
// step2:生成 2-3 套风格方案(不落库)
// 方案自带的整套设计 token。
//
// 原来只有 primary/bg 两个色 —— 于是"AI 自由出方案"实际只自由在配色上,
// 版式(导航排布/首屏结构/卡片风格/字体/字号/留白/圆角)统统吃租户现有模板的,
// 三套方案换来换去长得一模一样。这里放开到主题系统**本来就支持**的全部 9 个 token
// (见 theme.contract 的 ThemeConsoleTokens),让方案之间真的看得出差别。
//
// primary/bg 收紧为必填(方案卡片要显示色块);其余沿用 ThemeConsoleTokens 的可选语义,
// 缺省时由 web 侧各自回退默认,不会因为 AI 少给一个字段就排版崩掉。
export interface AiSiteProposalTheme extends ThemeConsoleTokens {
  primary: string;          // 主色(hex,必填)
  bg: string;               // 背景(hex,必填)
}
export interface AiSiteProposal {
  id: string;               // p1 / p2 / p3
  name: string;             // 风格名,如「现代极简」
  style: string;            // 风格关键词
  description: string;      // 方案描述
  theme: AiSiteProposalTheme; // 整套设计 token(色 + 版式 + 字体)
  // 区块变体族。**只借皮肤的 variantFamily,不套皮肤的颜色/版式**。
  //
  // token 各选各的只保证"合法",不保证"协调" —— 而皮肤里那份 variantFamily
  // 是设计时一起定的:pro-blue 的 hero=split 配 features=stat-row 配 cta=band,
  // mono-ink 的 hero=minimal 配 features=list-rows 配 blogList=magazine。
  // 缺了这一层,页面里每个区块的 variant 由 LLM 各选各的,整体感明显比套皮肤弱一截。
  // 复用现成的 6 套(已经调好的数据),不另外发明一套编排规则。
  variantFamily?: SkinId;
  sampleHeadline: string;   // 首页主标题样例
  structure: string[];      // 栏目/区块大纲
}
export interface AiSiteProposalsRequestDto {
  businessDesc: string;
  brief?: string;           // 用户确认/编辑后的需求摘要
  answers?: string;         // 对澄清问题的自由文本回答
  lang?: string;
  count?: number;           // 2-3,默认 3
}
export interface AiSiteProposalsDto { proposals: AiSiteProposal[]; }
// step3:选定方案落地(复用 AiGenerateSiteResult)
export interface AiSiteApplyRequestDto {
  proposal: AiSiteProposal; // 选定方案(服务端二次校验 hex/限长)
  businessDesc: string;
  brief?: string;
  productCount?: number;    // 默认 3,封顶 8
  postCount?: number;       // 默认 2,封顶 5
  lang?: string;
}

// ---------- AI 生图(存对象存储 → MediaAsset)----------
export interface AiImageDto {
  prompt: string;
  // 比例/尺寸(由 provider 能力决定;MVP 仅 prompt)
}
export interface AiImageResult {
  mediaId: string;
  url: string;
}

// ---------- 一键换风格(EDITOR+;只重排顺序 + 换变体,返草稿不落库)----------
// blocks 为编辑器当前(可能未保存)的区块;服务端只动顺序与变体,绝不改 props,返回草稿供预览采用/丢弃。
export interface AiRestyleBlocksDto {
  blocks: BlockNode[];     // 当前区块(≤50;服务端 sanitize)
  style: string;           // 风格意图,如「科技深色」「更大胆」
}
export interface AiRestyleResult {
  blocks: BlockNode[];     // 换风格后的草稿区块(顺序/变体可能变,props 不变)
}

// ---------- 字段级 ✦AI 文案(EDITOR+;为单个区块字段写/改文案,返草稿)----------
export interface AiComposeFieldDto {
  fieldLabel: string;      // 字段名(如「标题」),给 AI 当语境
  blockType?: string;      // 区块类型(如 hero),给 AI 当语境
  current?: string;        // 当前内容(改写/润色用;空则新写)
  maxLen?: number;         // 该字段长度上限(约束输出 + 服务端钳制)
}
export interface AiComposeFieldResult {
  text: string;            // 草稿文案(供采用/重试/丢弃)
}

// ---------- 询价 AI 客服(公开站点;烧租户额度;限流)----------
export interface AiChatDto {
  message: string;
  history?: { role: 'user' | 'assistant'; content: string }[]; // 最近若干轮,服务端封顶
}
export interface AiChatResult {
  reply: string;
}

// ---------- 内容生成 ----------
export interface AiGenerateContentDto {
  kind: 'product_description' | 'article' | 'marketing';
  brief: string;            // 要点 / 主题 / 关键卖点
  lang?: string;            // 目标语言,默认 zh
  tone?: string;            // 语气(可选,如 专业 / 活泼)
}
export interface AiGenerateResult {
  text: string;
}

// ---------- SEO meta 生成 ----------
export interface AiSeoMetaDto {
  target: 'post' | 'product';
  title: string;
  content?: string;         // 正文/描述,供生成更准的 meta
  lang?: string;
}
export interface AiSeoMetaResult {
  metaTitle: string;
  metaDesc: string;
  keywords: string[];
}

// ---------- 文章选题 ----------
export interface AiTopicDto {
  industry: string;         // 行业 / 方向
  count?: number;           // 选题数,默认 5,封顶 10
  lang?: string;
}
export interface AiTopicResult {
  topics: { title: string; angle: string; score: number }[];
}

// ---------- 产品页优化 ----------
export interface AiProductOptimizeDto {
  title: string;
  description?: string;
  lang?: string;
}
export interface AiProductOptimizeResult {
  title: string;            // 优化后标题
  description: string;      // 优化后描述
  suggestions: string[];    // 额外建议
}

// ---------- 计量 / 额度 ----------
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
  aiCredits: number;        // 当前余额
}
export interface GrantCreditsDto {
  amount: number;           // 正整数;平台/销售给租户充值
}

// ---------- 赢利运营:用量/收入报表 ----------
export interface FeatureUsageStat { feature: string; credits: number; calls: number; }
export interface ProviderUsageStat { provider: string; credits: number; calls: number; }

// 租户自助用量看板(OWNER/ADMIN/EDITOR 看自己)
export interface AiUsageSummaryDto {
  balance: number;             // 当前额度
  totalConsumed: number;       // 累计消耗 credits
  byFeature: FeatureUsageStat[];
  recent: AiUsageDto[];        // 近 N 条
  lowCredits: boolean;         // 是否低于告警阈值
}

// 平台用量/收入报表(SUPER_ADMIN / BILLING)
export interface PlatformTenantUsage {
  tenantId: string;
  slug: string;
  name: string;
  consumed: number;            // 该租户累计消耗
  balance: number;             // 当前余额
}
export interface PlatformAiReportDto {
  totalCreditsConsumed: number;
  totalCreditsGranted: number; // 累计发放(充值)= 收入代理
  totalCostMicroUsd: number;   // 估算供应商成本(微美元)
  byFeature: FeatureUsageStat[];
  byProvider: ProviderUsageStat[];
  topTenants: PlatformTenantUsage[]; // 按消耗排序 Top N
}

// 路由:
//   GET /admin/ai/usage-summary       (EDITOR+,租户自己)-> AiUsageSummaryDto
//   GET /platform/ai-report           (SUPER_ADMIN/BILLING)-> PlatformAiReportDto

// ---------- 平台 API 配置(SUPER_ADMIN;供应商 key 存 DB,DB>env)----------
export interface AiProviderKeyStatus {
  configured: boolean;
  source: 'db' | 'env' | 'none';
  masked?: string;          // 末 4 位掩码(如 ...sF4),只读不回明文
}
export interface AppConfigDto {
  defaultProvider: string;  // claude / openai / gemini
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
export interface UpdateAppConfigDto {
  defaultProvider?: string;
  // key:非空=写;省略=不动;空串=清除该 DB key(回退 env)
  claudeApiKey?: string;
  openaiApiKey?: string;
  geminiApiKey?: string;
  claudeModel?: string;
  openaiModel?: string;
  geminiModel?: string;
  creditsPer1kTokens?: number;
}
export interface TestProviderDto {
  provider: 'claude' | 'openai' | 'gemini';
  apiKey?: string;          // 传入新 key 测;省略则测已存的
}
export interface TestProviderResult {
  ok: boolean;
  latencyMs?: number;
  error?: string;
}

// ---------- AI Agent 执行层(对话式后台操作:plan → 确认 → execute)----------
// 安全模型:LLM 只产出「结构化计划」,绝不直接执行;写操作必须用户确认后调 execute,
// 且 execute 服务端二次校验(工具白名单 + 参数边界 + 资源归属本租户)。规划阶段消耗额度。
export interface AgentActionDto {
  tool: string;                  // 工具名(必须在后端白名单内)
  args: Record<string, unknown>; // 工具参数(后端逐工具校验/强转)
  label?: string;                // 人类可读预览(后端生成,如「『夏季衬衫』价格 100 → 80」)
  mutating: boolean;             // 是否写操作(写操作需用户确认)
}
export interface AgentPlanRequestDto {
  message: string;               // 自然语言指令
}
export interface AgentPlanDto {
  summary: string;               // AI 对「将要做什么」的总结
  actions: AgentActionDto[];     // 已校验动作(写操作待 execute 确认执行)
  clarification?: string;        // 需澄清时的追问(此时 actions 可能为空)
}
export interface AgentExecuteRequestDto {
  actions: AgentActionDto[];     // 用户确认(可勾选/删减)后的动作集
}
export interface AgentActionResult {
  tool: string;
  label?: string;
  ok: boolean;
  message: string;               // 执行结果/错误说明
  ref?: string;                  // 受影响资源 id(如新建页面 id)
}
export interface AgentExecuteResultDto {
  results: AgentActionResult[];
}
export interface AgentToolDef {    // 工具目录(供前端展示「AI 能做什么」)
  name: string;
  label: string;
  mutating: boolean;
}

// ---------- 计量产品化:费率透明 + 用量计算器 ----------
// 让租户在用之前就看懂「这次大概花多少 credits」,并能按计划估算总量。
export type AiPricingMode = 'token' | 'image';
export interface AiFeatureRate {
  feature: AiFeature;
  label: string;             // 中文功能名
  tier: 'cheap' | 'quality';
  multiplier: number;        // 档位倍率(cheap=1 / quality=3)
  mode: AiPricingMode;       // token 公式 or 按张
  estCreditsPerCall: number; // 代表性单次估算(token 类按典型用量估;image 用固定值)
}
// 充值套餐档(线下付款,refPriceRmb 仅展示参考)。
export interface AiCreditPackage {
  id: string;                // starter / pro / scale ...
  label: string;
  credits: number;
  refPriceRmb?: number;      // 参考价(人民币,线下结算用)
}
export interface AiPricingDto {
  creditsPer1kTokens: number;
  creditsPerImage: number;
  balance: number;           // 当前余额(顺带带出)
  features: AiFeatureRate[]; // 各功能费率 + 估算
  packages: AiCreditPackage[];
}

// ---------- 自助充值申请闭环(线下付款:租户申请 → SALES/平台审批发放)----------
export type TopupStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export interface CreateTopupRequestDto {
  amount: number;            // 申请充值的 credits(>0)
  packageId?: string;        // 选中的套餐(可空=自定义额度)
  note?: string;             // 租户备注(联系方式/需求,<=500)
}
export interface TopupRequestDto {
  id: string;
  tenantId: string;
  tenantSlug?: string;       // 平台侧列表展示用
  tenantName?: string;
  amount: number;
  packageId?: string;
  note?: string;
  status: TopupStatus;
  createdAt: string;
  reviewedAt?: string;
}
export interface ReviewTopupDto {
  approve: boolean;          // true=批准并发放;false=拒绝
  amount?: number;           // 批准时可调整实际发放额(默认用申请额)
}

// ---------- 路由约定 ----------
// AI Agent 执行层(租户层,ADMIN+,带 x-tenant-slug):
//   GET  /admin/ai/agent/tools              -> AgentToolDef[](可用工具目录)
//   POST /admin/ai/agent/plan               AgentPlanRequestDto -> AgentPlanDto(消耗 agent 额度;只规划不写)
//   POST /admin/ai/agent/execute            AgentExecuteRequestDto -> AgentExecuteResultDto(二次校验后执行;不另扣)
// 计量产品化(租户层,EDITOR+,带 x-tenant-slug):
//   GET  /admin/ai/pricing                  -> AiPricingDto(费率 + 套餐 + 余额,供费率提示与计算器)
//   POST /admin/ai/topup-requests           CreateTopupRequestDto -> TopupRequestDto(ADMIN+;建 PENDING)
//   GET  /admin/ai/topup-requests           -> TopupRequestDto[](ADMIN+;本租户历史)
// 平台层(SUPER_ADMIN / SALES / BILLING):
//   GET  /platform/topup-requests           -> TopupRequestDto[](全部;可按 status 过滤)
//   POST /platform/topup-requests/:id/review ReviewTopupDto -> TopupRequestDto(批准→发放额度+AiCreditTxn)
// 平台 API 配置(SUPER_ADMIN):
//   GET  /platform/ai-config          -> AppConfigDto(key 掩码)
//   POST /platform/ai-config          UpdateAppConfigDto(只写非空;空串清除)
//   POST /platform/ai-config/test     TestProviderDto -> TestProviderResult
// 租户层(EDITOR+,带 x-tenant-slug;消耗额度;额度不足 → 402):
//   POST /admin/ai/content            AiGenerateContentDto      -> AiGenerateResult
//   POST /admin/ai/seo                AiSeoMetaDto              -> AiSeoMetaResult
//   POST /admin/ai/topics             AiTopicDto                -> AiTopicResult
//   POST /admin/ai/product-optimize   AiProductOptimizeDto      -> AiProductOptimizeResult
//   GET  /admin/ai/balance            -> AiBalanceDto
//   GET  /admin/ai/usage              -> AiUsageDto[]            (近 50 条)
//   POST /admin/ai/translate          AiTranslateDto -> AiTranslateResult      (EDITOR+)
//   POST /admin/ai/generate-site      AiGenerateSiteDto -> AiGenerateSiteResult (ADMIN+;单次生成,保留兼容)
//   向导式整站生成(ADMIN+;均消耗 site_gen):
//   POST /admin/ai/generate-site/brief      AiSiteBriefRequestDto     -> AiSiteBriefDto      (理解需求;只读)
//   POST /admin/ai/generate-site/proposals  AiSiteProposalsRequestDto -> AiSiteProposalsDto  (多方案;只读)
//   POST /admin/ai/generate-site/apply      AiSiteApplyRequestDto     -> AiGenerateSiteResult(选定落地;建草稿)
//   POST /admin/ai/image              AiImageDto -> AiImageResult               (EDITOR+;存对象存储+MediaAsset)
// 公开层(站点访客;tenant 由 Host/slug 解析;烧租户额度;限流):
//   POST /site/ai-chat                AiChatDto -> AiChatResult
// 平台层(SUPER_ADMIN / SALES 给租户充值额度):
//   POST /platform/tenants/:id/ai-credits   GrantCreditsDto -> AiBalanceDto

export interface AiSiteTaskDto {
  id: string;
  step: 'brief' | 'proposals' | 'apply';
  status: 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  result: AiSiteBriefDto | AiSiteProposalsDto | AiGenerateSiteResult | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}
