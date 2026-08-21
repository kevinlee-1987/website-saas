// contracts/growth-monitor.contract.ts
// 增长模块第三期：监测与提醒（流量/关键词下滑预警 + 目标跟踪）。
// 归属：B(generalist)。Commander 冻结。
//
// 产品前提：读者是不看数据的外贸工厂老板。所以对外的每一条告警都必须是
// **人话 + 下一步动作**，不能只给一个百分比；而且宁可漏报也不能误报——
// 多喊两次狼，他就再也不看提醒了，真出问题时反而没人管。

export type GrowthAlertKind =
  | 'TRAFFIC_DROP'   // 站点整体进站点击下滑
  | 'KEYWORD_DROP'   // 某个词排名明显变差
  | 'KEYWORD_LOST'   // 某个原本有量的词彻底没量了
  | 'PAGE_LOST'      // 某个页面流量归零（常见于页面挂了或被取消收录）
  | 'GOAL_AT_RISK';  // 按当前速度，本月目标要落空

export type GrowthAlertSeverity = 'WARNING' | 'CRITICAL';

export type GrowthAlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';

export interface GrowthAlertDto {
  id: string;
  kind: GrowthAlertKind;
  severity: GrowthAlertSeverity;
  status: GrowthAlertStatus;
  title: string;
  /** 人话说明 + 建议动作 */
  body: string;
  /** 判定当时的指标快照 */
  metrics?: Record<string, number | string>;
  /** 连续出现次数。同一个问题不新建，只累加。 */
  occurrences: number;
  firstSeenAt: string;
  lastSeenAt: string;
  resolvedAt?: string;
}

export interface GrowthAlertListQuery {
  status?: GrowthAlertStatus;
  page?: number;
  pageSize?: number;
}

export interface GrowthAlertListDto {
  items: GrowthAlertDto[];
  total: number;
  page: number;
  pageSize: number;
  /** 未处理的告警数，供导航角标使用 */
  openCount: number;
}

// ---------- 监测配置与目标 ----------
export interface GrowthMonitorDto {
  enabled: boolean;
  /** 收件邮箱；为空表示发给账号 OWNER */
  notifyEmail?: string;
  /** 月度进站点击目标；为空表示没设目标，也就不做进度跟踪 */
  monthlyClickTarget?: number;
  lastCheckedAt?: string;
  /** 尚不能启用的原因（未接入搜索数据）。为空表示可用。 */
  blockedReason?: string;
  /** 本月目标进度；没设目标或还没数据时为空 */
  progress?: GoalProgressDto;
}

export interface UpdateGrowthMonitorDto {
  enabled?: boolean;
  notifyEmail?: string | null;
  monthlyClickTarget?: number | null;
}

export interface GoalProgressDto {
  target: number;
  /** 本月至今的进站点击 */
  current: number;
  /** 按当前速度外推的整月值 */
  projected: number;
  daysElapsed: number;
  daysInMonth: number;
  /** 外推值是否够得着目标 */
  onTrack: boolean;
}
