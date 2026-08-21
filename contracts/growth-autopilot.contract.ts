// contracts/growth-autopilot.contract.ts
// 增长自动托管：把四期功能串成"不用管，它自己会跑"。
// 归属：B(generalist)。Commander 冻结。
//
// 产品前提：目标客户是"建了站不会运营、不会看数据"的外贸老板。
// 指望他自己去四个设置页挨个打开开关，等于这些功能白做。
// 所以平台按条件**自动往下推**，并用人话告诉他发生了什么。

export type AutopilotStepKey =
  | 'SEARCH_DATA'   // 接上 Google 搜索数据
  | 'WRITING'       // 开始自动写文章（先审批档）
  | 'UNATTENDED'    // 老板批过一篇后转为无人值守
  | 'AI_VISIBILITY'; // AI 引擎收录（需客户自己开，会产生外部调用费用）

export type AutopilotStepState =
  | 'DONE'      // 已经替他做好了
  | 'WAITING'   // 前置条件还没满足，在等
  | 'MANUAL';   // 需要他自己决定（目前只有 AI 收录，因为要花钱）

export interface AutopilotStepDto {
  key: AutopilotStepKey;
  /** 面向老板的说法，不用术语 */
  title: string;
  state: AutopilotStepState;
  /** DONE：什么时候替他做的；WAITING：还差什么；MANUAL：为什么要他自己决定 */
  detail: string;
  doneAt?: string;
  /** MANUAL 步骤的跳转目标 */
  actionHref?: string;
  actionLabel?: string;
}

export interface AutopilotStatusDto {
  enabled: boolean;
  lastCheckedAt?: string;
  steps: AutopilotStepDto[];
  /** 一句话总结当前状态，仪表盘直接显示这句 */
  summary: string;
}

export interface UpdateAutopilotDto {
  enabled?: boolean;
}
