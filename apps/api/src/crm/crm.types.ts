// contracts/crm.contract.ts 的 API 侧镜像(与契约同源同名;契约提为 workspace 包前手抄)。
// 注意:改动必须与 contracts/crm.contract.ts 同步,否则前后端字段漂移。

export type LeadSource = 'FORM' | 'QUOTE' | 'MANUAL';

export type LeadStage =
  | 'NEW'
  | 'CONTACTED'
  | 'QUALIFIED'
  | 'QUOTED'
  | 'WON'
  | 'LOST';

// 漏斗顺序即数组顺序;WON/LOST 为终态。
export const LEAD_STAGES: LeadStage[] = [
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'QUOTED',
  'WON',
  'LOST',
];

export const TERMINAL_STAGES: LeadStage[] = ['WON', 'LOST'];

export type LeadActivityType =
  | 'CREATED'
  | 'NOTE'
  | 'STAGE_CHANGE'
  | 'OWNER_CHANGE';

export interface LeadOwnerRef {
  userId: string;
  email: string;
  name?: string;
}

export interface LeadActivityDto {
  id: string;
  type: LeadActivityType;
  fromStage?: LeadStage;
  toStage?: LeadStage;
  body?: string;
  actor?: LeadOwnerRef;
  createdAt: string;
}

export interface LeadDto {
  id: string;
  source: LeadSource;
  quoteId?: string;
  formSubmissionId?: string;
  buyerName: string;
  buyerEmail: string;
  buyerCompany?: string;
  buyerPhone?: string;
  stage: LeadStage;
  owner?: LeadOwnerRef;
  value?: number;
  currency: string;
  lostReason?: string;
  createdAt: string;
  stageChangedAt: string;
  lastActivityAt: string;
  closedAt?: string;
}

export interface LeadDetailDto extends LeadDto {
  activities: LeadActivityDto[];
}

export interface LeadListResult {
  items: LeadDto[];
  total: number;
}

export interface LeadFunnelStage {
  stage: LeadStage;
  current: number;
  reached: number;
  reachedRate: number;
}

export interface LeadFunnelBreakdownItem {
  key: string;
  label: string;
  total: number;
  won: number;
  winRate: number;
}

export interface LeadFunnelReport {
  from: string;
  to: string;
  total: number;
  won: number;
  lost: number;
  open: number;
  winRate: number;
  wonValue: number;
  avgHoursToClose?: number;
  stages: LeadFunnelStage[];
  bySource: LeadFunnelBreakdownItem[];
  byOwner: LeadFunnelBreakdownItem[];
}
