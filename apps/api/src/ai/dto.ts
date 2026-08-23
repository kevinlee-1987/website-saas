import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

// 与 contracts/ai.contract.ts 逐字段对齐(只消费,不改 contracts/)。

// ---------- 内容生成 ----------
export class AiGenerateContentDto {
  @IsIn(['product_description', 'article', 'marketing'])
  kind!: 'product_description' | 'article' | 'marketing';

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  brief!: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  lang?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  tone?: string;
}

// ---------- SEO meta 生成 ----------
export class AiSeoMetaDto {
  @IsIn(['post', 'product'])
  target!: 'post' | 'product';

  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  content?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  lang?: string;
}

// ---------- 文章选题 ----------
export class AiTopicDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  industry!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50) // 入参上限放宽;实际选题数由 service 封顶到 10(>10 不报错,静默截断)
  count?: number;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  lang?: string;
}

// ---------- 产品页优化 ----------
export class AiProductOptimizeDto {
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  lang?: string;
}

// ---------- 多语言翻译(EDITOR+)----------
export class AiTranslateDto {
  @IsString()
  @MinLength(1)
  @MaxLength(8000)
  text!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(16)
  targetLang!: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  sourceLang?: string;
}

// ---------- AI 整站生成(ADMIN+)----------
export class AiGenerateSiteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  businessDesc!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50) // 入参放宽;service 封顶到 8
  productCount?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50) // 入参放宽;service 封顶到 5
  postCount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  lang?: string;
}

// ---------- 向导式整站生成(ADMIN+;均消耗 site_gen)----------
// 安全:proposal 由前端回传 → apply 必须服务端二次清洗(hex 兜底/限长/钳制),
// 故此处嵌套对象只做粗校验(类型),精校验交给 service。
export class AiSiteBriefRequestDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  businessDesc!: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  lang?: string;
}

export class AiSiteProposalsRequestDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  businessDesc!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  brief?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  answers?: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  lang?: string;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(3) // 2-3,默认 3(service 兜底)
  count?: number;
}

// proposal 嵌套对象只做粗校验;hex/限长/字段清洗交给 service 二次清洗。
// 套完蓝图之后补个性化(文案本地化 + 首屏配图)。
// 与 AiGenerateSiteDto 分开:那个会自己挑蓝图并生成产品/文章,
// 这个只针对"用户已经选好蓝图"的场景,不碰选型也不建内容。
export class AiEnrichBlueprintDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  blueprintKey!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  businessDesc!: string;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  lang?: string;
}

export class AiSiteProposalThemeDto {
  @IsOptional()
  @IsString()
  primary?: string; // 非 hex 由 service hexOrDefault 兜底

  @IsOptional()
  @IsString()
  bg?: string;

  // 版式 / 字体 / 密度 token。
  //
  // 这里**必须**逐个声明:全局 ValidationPipe 开了 whitelist,DTO 上没声明的字段会被
  // 静默剥掉。前端原样回传方案、service 也照常清洗,唯独中间这一层把新字段吃掉了 ——
  // 表现是"选了极简方案,建出来的主题却是默认那套",而且不报任何错。
  // 类型只做粗校验(string/number),合法取值由 service 的 sanitizeProposal 收敛到枚举,
  // 免得用户选好方案却因为 AI 返回一个没见过的值被 400 挡在门外。
  @IsOptional()
  @IsString()
  navLayout?: string;

  @IsOptional()
  @IsString()
  heroLayout?: string;

  @IsOptional()
  @IsString()
  cardLayout?: string;

  @IsOptional()
  @IsString()
  fontHead?: string;

  @IsOptional()
  @IsString()
  fontBody?: string;

  @IsOptional()
  @IsString()
  typeScale?: string;

  @IsOptional()
  @IsString()
  spacing?: string;

  @IsOptional()
  @IsNumber()
  radius?: number;
}

// proposal 由我方 /proposals 返回后原样回传 → 只做类型粗校验;长度/hex/条数一律由
// service 的 sanitizeProposal 二次清洗(钳制而非硬拒),避免用户选好方案后因格式细节被 400。
// 整体 payload 大小由 HTTP body 限制兜底防滥用。
export class AiSiteProposalDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  style?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AiSiteProposalThemeDto)
  theme?: AiSiteProposalThemeDto;

  // 变体族。**必须声明** —— whitelist 会剥掉未声明字段,而且不报错:
  // 表现是"选了极简方案,区块编排却还是默认那套"。加 token 那次就是这么翻的车。
  @IsOptional()
  @IsString()
  variantFamily?: string;

  @IsOptional()
  @IsString()
  sampleHeadline?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200) // 粗上限;service 再钳条数
  @IsString({ each: true })
  structure?: string[];
}

export class AiSiteApplyRequestDto {
  @IsObject()
  @ValidateNested()
  @Type(() => AiSiteProposalDto)
  proposal!: AiSiteProposalDto;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  businessDesc!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  brief?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50) // 入参放宽;service 封顶到 8
  productCount?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50) // 入参放宽;service 封顶到 5
  postCount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(16)
  lang?: string;
}

// ---------- AI 生图(EDITOR+)----------
export class AiImageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  prompt!: string;
}

// ---------- 一键换风格(EDITOR+;只重排 + 换变体,返草稿不落库)----------
// blocks 顶层只保证是数组(≤50);逐块深校验/清洗在 service 的 sanitizeBlocks。
export class AiRestyleBlocksDto {
  @IsArray()
  @ArrayMaxSize(50)
  blocks!: unknown[];

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  style!: string;
}

// ---------- 字段级 ✦AI 文案(EDITOR+;为单个区块字段写/改文案,返草稿)----------
export class AiComposeFieldDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  fieldLabel!: string;        // 字段名(如「标题」「副文案」),给 AI 当语境

  @IsOptional()
  @IsString()
  @MaxLength(40)
  blockType?: string;         // 区块类型(如 hero),给 AI 当语境

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  current?: string;           // 当前内容(改写/润色用;空则新写)

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(2000)
  maxLen?: number;            // 该字段长度上限(用于约束输出 + 服务端钳制)
}

// ---------- 询价 AI 客服(公开;防滥用)----------
export class AiChatHistoryItemDto {
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @IsString()
  @MaxLength(2000)
  content!: string;
}

export class AiChatDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000) // 防滥用:单条消息长度上限
  message!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50) // 入参放宽;service 只取最近 6 轮
  @ValidateNested({ each: true })
  @Type(() => AiChatHistoryItemDto)
  history?: AiChatHistoryItemDto[];
}

// ---------- AI Agent 执行层(plan → 确认 → execute)----------
// 安全:DTO 只做粗校验(类型/长度/数量上限);工具名白名单、参数边界、资源归属
// 一律在 agent.tools.ts 注册表 + service 二次校验(execute 不信任前端传来的 label/mutating)。
export class AgentPlanRequestDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000) // 自然语言指令,防滥用
  message!: string;
}

export class AgentActionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  tool!: string;

  // args 形态因工具而异:此处只保证是对象,逐工具校验/强转在注册表 validate()。
  @IsObject()
  args!: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  label?: string;

  // 前端回传字段;execute 不信任它,以服务端注册表 mutating 为准。
  @IsOptional()
  @IsBoolean()
  mutating?: boolean;
}

export class AgentExecuteRequestDto {
  @IsArray()
  @ArrayMaxSize(50) // action 数上限(与 service 封顶一致)
  @ValidateNested({ each: true })
  @Type(() => AgentActionDto)
  actions!: AgentActionDto[];
}

// ---------- 平台充值 ----------
export class GrantCreditsDto {
  @IsInt()
  @Min(1) // 正整数
  @Max(100_000_000)
  amount!: number;
}

// ---------- 平台 API 配置(SUPER_ADMIN)----------
// 语义:省略=不动;空串("")=清除该 DB 字段(回退 env);非空=写。
// 故 key/model/defaultProvider 用 @IsString(允许空串),不加 @MinLength。
export class UpdateAppConfigDto {
  @IsOptional()
  @IsString()
  @MaxLength(32)
  defaultProvider?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  claudeApiKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  openaiApiKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  geminiApiKey?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  claudeModel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  openaiModel?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  geminiModel?: string;

  @IsOptional()
  @IsInt()
  @Min(0) // 0/负数 = 清除(回退 env/默认),由 service 处理
  @Max(1_000_000)
  creditsPer1kTokens?: number;
}

export class TestProviderDto {
  @IsIn(['claude', 'openai', 'gemini'])
  provider!: 'claude' | 'openai' | 'gemini';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  apiKey?: string;
}

// ---------- 自助充值申请闭环 ----------
// 租户提交申请(ADMIN+):amount 正整数(上限 1,000,000),note <=500,packageId 可空。
export class CreateTopupRequestDto {
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  amount!: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  packageId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

// 平台审批(SUPER_ADMIN / SALES / BILLING):approve + 可调实际发放额。
export class ReviewTopupDto {
  @IsBoolean()
  approve!: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  amount?: number;
}
