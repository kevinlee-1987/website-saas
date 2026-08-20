// CRM 契约:直接复用 `contracts/crm.contract.ts`(经 contracts/dist 消费),不再手抄。
// 手抄的代价不是多写几行,而是漏字段时没有任何信号 —— 前端按契约发,后端按镜像少认一个,
// 请求悄悄丢数据。保留本文件是为了不改动各处 import 路径。
export type {
  LeadSource,
  LeadStage,
  LeadActivityType,
  LeadOwnerRef,
  LeadActivityDto,
  LeadDto,
  LeadDetailDto,
  LeadListResult,
  LeadFunnelStage,
  LeadFunnelBreakdownItem,
  LeadFunnelReport,
} from '../../../../contracts/dist/crm.contract';

export { LEAD_STAGES } from '../../../../contracts/dist/crm.contract';

import type { LeadStage } from '../../../../contracts/dist/crm.contract';

// API 内部用:终态集合。契约不需要暴露(前端按 stage 判断即可)。
export const TERMINAL_STAGES: LeadStage[] = ['WON', 'LOST'];
