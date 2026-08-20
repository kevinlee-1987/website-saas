// contracts/crm.contract.ts
// 节点 7.2：CRM 线索跟进与转化漏斗。
// 线索 = 表单询盘 / 询价单 / 手工录入 三来源归一后的跟进对象。
// 归属：B(generalist)。Commander 冻结。

export type LeadSource = 'FORM' | 'QUOTE' | 'MANUAL';

// 漏斗顺序即数组顺序；WON/LOST 为终态。
export type LeadStage =
  | 'NEW'
  | 'CONTACTED'
  | 'QUALIFIED'
  | 'QUOTED'
  | 'WON'
  | 'LOST';

export const LEAD_STAGES: LeadStage[] = [
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'QUOTED',
  'WON',
  'LOST',
];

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
  actor?: LeadOwnerRef;      // 系统自动捕获时为空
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

// 详情 = 线索 + 完整操作记录（倒序）。
export interface LeadDetailDto extends LeadDto {
  activities: LeadActivityDto[];
}

export interface LeadListQuery {
  stage?: LeadStage;
  source?: LeadSource;
  ownerUserId?: string;      // 'unassigned' = 仅看未分配
  q?: string;                // 按买家姓名/邮箱/公司模糊匹配
  limit?: number;            // 默认 50，上限 200
  offset?: number;
}

export interface LeadListResult {
  items: LeadDto[];
  total: number;
}

// 手工建线索（线下来源）。
export interface CreateLeadDto {
  buyerName: string;
  buyerEmail: string;
  buyerCompany?: string;
  buyerPhone?: string;
  ownerUserId?: string;
  value?: number;
  currency?: string;
  note?: string;
}

// 局部更新：只传要改的字段。stage/ownerUserId 变更会自动写操作记录。
export interface UpdateLeadDto {
  stage?: LeadStage;
  ownerUserId?: string | null;   // null = 取消分配
  value?: number | null;
  currency?: string;
  buyerCompany?: string;
  buyerPhone?: string;
  lostReason?: string;           // 仅 stage=LOST 时有意义
  note?: string;                 // 随本次变更附一条备注
}

export interface AddLeadNoteDto {
  body: string;
}

// ---------- 转化漏斗 ----------
// 口径：按 Lead.createdAt 落在 [from, to) 的线索统计。
// current = 当前停留在该阶段的条数。
// reached = 曾到达该阶段：操作流水里到达过，或当前阶段在「阶梯」上不早于它
//           （阶梯 = NEW→CONTACTED→QUALIFIED→QUOTED→WON；已推进到更后阶段视为已通过）。
//           LOST 不在阶梯上：走到一半丢单不会被倒推成到达过更后阶段。
// 转化率用 reached 口径，避免「已推进到后面的线索」被误算成该阶段流失。
export interface LeadFunnelStage {
  stage: LeadStage;
  current: number;
  reached: number;
  reachedRate: number;       // reached / 总线索数，0~1，保留 4 位
}

export interface LeadFunnelBreakdownItem {
  key: string;               // source 值 / ownerUserId（未分配为 'unassigned'）
  label: string;
  total: number;
  won: number;
  winRate: number;           // won / total，0~1
}

export interface LeadFunnelReport {
  from: string;
  to: string;
  total: number;
  won: number;
  lost: number;
  open: number;              // 未进入终态
  winRate: number;           // won / total
  wonValue: number;          // 成交金额合计（按 currency 分组前的粗合计，仅同币种有意义）
  avgHoursToClose?: number;  // 终态线索的平均关闭时长（小时）
  stages: LeadFunnelStage[];
  bySource: LeadFunnelBreakdownItem[];
  byOwner: LeadFunnelBreakdownItem[];
}
