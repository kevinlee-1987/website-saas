// contracts/growth.contract.ts
// 增长模块第一期：Search Console 接入与关键词报表。
// 归属：B(generalist)。Commander 冻结。
//
// 口径说明：GSC 给的 position 是**加权平均排名**，不是精确的每日排名；
// 且数据有 2–3 天回填延迟。所有对外文案都应按这个口径表述，不要承诺实时。

export type GscConnectionStatus = 'PENDING' | 'VERIFYING' | 'ACTIVE' | 'FAILED';
export type GscAccountStatus = 'ACTIVE' | 'EXHAUSTED' | 'DISABLED';

export interface GscConnectionDto {
  status: GscConnectionStatus | 'NOT_CONNECTED';  // 从未接入时返回 NOT_CONNECTED
  siteUrl?: string;
  lastSyncedAt?: string;
  lastSyncDate?: string;      // 已同步到哪一天(数据日期)
  lastError?: string;
  /** 尚不能接入的原因(站点未发布 / 域名未生效)。为空表示可以接入。 */
  blockedReason?: string;
}

// ---------- 概览 ----------
export interface GscOverviewDto {
  from: string;
  to: string;
  clicks: number;
  impressions: number;
  ctr: number;               // 0~1
  position: number;          // 加权平均排名
  /** 与上一个等长周期的对比;无历史数据时为空 */
  previous?: {
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  };
  /** 数据是否还在积累中(接入不久、行数太少),UI 据此显示解释而不是空表 */
  warmingUp: boolean;
}

// ---------- 明细 ----------
export interface GscQueryRow {
  query: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscPageRow {
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface GscRowList<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ---------- 机会词 ----------
// 排名 8–20 且有足够展示的词：已被 Google 认为相关，差临门一脚。
// 这是第二期自动选题的输入，也是报表页最有说服力的部分。
export interface GscOpportunityRow extends GscQueryRow {
  /** 当前主要落在哪个页面上(点击最多的那个) */
  topPage: string;
  /** 该词在本站页面上的分布数;>1 说明多页在抢同一个词 */
  pageCount: number;
}

export interface GscQueryListParams {
  from?: string;
  to?: string;
  q?: string;                // 关键词模糊匹配
  page?: number;
  pageSize?: number;
  sort?: 'clicks' | 'impressions' | 'position' | 'ctr';
}

// ---------- 平台侧账号池 ----------
export interface GscAccountDto {
  id: string;
  email: string;
  status: GscAccountStatus;
  propertyCount: number;
  maxProperties: number;
  lastErrorAt?: string;
  lastError?: string;
  createdAt: string;
}

export interface UpsertGscAccountDto {
  email: string;
  /** 平台超管一次性授权拿到的 refresh token;服务端加密存储,永不回读 */
  refreshToken: string;
  maxProperties?: number;
}
