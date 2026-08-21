// 增长契约:复用 `contracts/growth.contract.ts`,不再手抄(见 crm.types.ts 的说明)。
export type {
  GscConnectionStatus,
  GscAccountStatus,
  GscConnectionDto,
  GscOverviewDto,
  GscQueryRow,
  GscPageRow,
  GscRowList,
  GscOpportunityRow,
  GscQueryListParams,
  GscAccountDto,
} from '../../../../contracts/dist/growth.contract';

// 第二期:内容闭环。同样纯再导出,不手抄。
export type {
  ContentAutomationMode,
  TopicStatus,
  ContentAutomationDto,
  UpdateContentAutomationDto,
  UnverifiedReason,
  UnverifiedClaimDto,
  FactRefDto,
  TopicCandidateDto,
  TopicReviewDto,
  TopicListQuery,
  TopicListDto,
  PlanTopicsResultDto,
} from '../../../../contracts/dist/growth-content.contract';

// 第三期:监测与提醒。同样纯再导出。
export type {
  GrowthAlertKind,
  GrowthAlertSeverity,
  GrowthAlertStatus,
  GrowthAlertDto,
  GrowthAlertListQuery,
  GrowthAlertListDto,
  GrowthMonitorDto,
  UpdateGrowthMonitorDto,
  GoalProgressDto,
} from '../../../../contracts/dist/growth-monitor.contract';

// 第四期:AI 引擎收录(AEO)。同样纯再导出。
export type {
  AeoEngine,
  AeoOutcome,
  AeoEngineInfo,
  AeoQuestionDto,
  AeoObservationDto,
  AeoEngineSummaryDto,
  AeoOverviewDto,
  AeoConfigDto,
  UpdateAeoConfigDto,
  CreateAeoQuestionDto,
  SuggestAeoQuestionsResultDto,
} from '../../../../contracts/dist/growth-aeo.contract';

// 自动托管:把四期串成"不用管"。同样纯再导出。
export type {
  AutopilotStepKey,
  AutopilotStepState,
  AutopilotStepDto,
  AutopilotStatusDto,
  UpdateAutopilotDto,
} from '../../../../contracts/dist/growth-autopilot.contract';

// 增长周报:仪表盘第一屏的「这周它替你做了什么」。
export type {
  DigestArticleDto,
  DigestMoverDto,
  GrowthDigestDto,
} from '../../../../contracts/dist/growth-digest.contract';
