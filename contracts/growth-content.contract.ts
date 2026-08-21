// contracts/growth-content.contract.ts
// 增长模块第二期：内容闭环（机会词 → 选题 → 事实核验草稿 → 审批/无人值守发布）。
// 归属：B(generalist)。Commander 冻结。
//
// 核心约束：自动生成的内容**只能引用站点内已有的客户事实**（产品规格、MOQ、案例、
// 公司信息）。生成后逐条回验出处，覆盖率达不到阈值就退回待审，绝不自动发布。
// 这个约束是产品承诺，不是实现细节——外贸场景里编造的参数会直接害到客户的生意。

export type ContentAutomationMode = 'APPROVAL' | 'UNATTENDED';

export type TopicStatus =
  | 'PENDING'       // 已立项,等生成
  | 'REJECTED'      // 老板否掉
  | 'GENERATING'    // 生成中
  | 'NEEDS_REVIEW'  // 草稿已生成,但没达到自动发布条件(或本就是审批档)
  | 'APPROVED'      // 已批准,等发布
  | 'PUBLISHED'
  | 'FAILED';

// ---------- 自动化配置 ----------
export interface ContentAutomationDto {
  enabled: boolean;
  mode: ContentAutomationMode;
  postsPerWeek: number;
  lang: string;
  categoryId?: string;
  author?: string;
  /** 机会词展示量门槛:太冷门的词写了也没人搜 */
  minImpressions: number;
  /** 无人值守发布所需的事实覆盖率下限(0-100)。达不到退回待审。 */
  minFactCoverage: number;
  lastPlannedAt?: string;
  /** 尚不能启用的原因(未接搜索数据 / 站内事实太少)。为空表示可以启用。 */
  blockedReason?: string;
}

export interface UpdateContentAutomationDto {
  enabled?: boolean;
  mode?: ContentAutomationMode;
  postsPerWeek?: number;
  lang?: string;
  categoryId?: string | null;
  author?: string | null;
  minImpressions?: number;
  minFactCoverage?: number;
}

// ---------- 来源核验 ----------
export type UnverifiedReason =
  | 'DANGLING_CITATION'   // 引用了不存在的出处
  | 'NUMBER_NOT_IN_FACT'  // 引用了真事实但数字对不上(最隐蔽的一类编造)
  | 'UNCITED_CLAIM';      // 有具体参数却没给出处

export interface UnverifiedClaimDto {
  sentence: string;
  reason: UnverifiedReason;
  detail?: string;
}

/** 生成时喂进去的一条事实,审阅页据此显示"这句话出自哪里" */
export interface FactRefDto {
  id: string;
  kind: string;
  text: string;
  source: { type: string; id?: string; field?: string };
}

// ---------- 选题 ----------
export interface TopicCandidateDto {
  id: string;
  status: TopicStatus;
  /** 立项来源:哪个机会词 + 立项当时的表现快照 */
  sourceQuery: string;
  sourceImpressions: number;
  sourcePosition: number;
  title: string;
  angle: string;
  score: number;
  /** 生成出的草稿(真实 Post,可直接去文章后台编辑) */
  postId?: string;
  factCoverage?: number;
  unverified?: UnverifiedClaimDto[];
  publishedAt?: string;
  lastError?: string;
  createdAt: string;
}

/** 审阅详情:比列表多带正文与事实清单 */
export interface TopicReviewDto extends TopicCandidateDto {
  /** 带 [[fN]] 引用标记的正文,供审阅页高亮出处 */
  annotatedBody?: string;
  /** 生成时实际可用的事实清单 */
  factsUsed?: FactRefDto[];
}

export interface TopicListQuery {
  status?: TopicStatus;
  page?: number;
  pageSize?: number;
}

export interface TopicListDto {
  items: TopicCandidateDto[];
  total: number;
  page: number;
  pageSize: number;
}

/** 手动补选题的结果(定时任务之外，老板想立刻要一批时用) */
export interface PlanTopicsResultDto {
  created: number;
  /** 没能立项的原因(机会词不够 / 都已立项过),为空表示正常 */
  note?: string;
}
