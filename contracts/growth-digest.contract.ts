// contracts/growth-digest.contract.ts
// 增长周报：老板登录后台第一屏看到的「这周它替你做了什么」。
// 归属：B(generalist)。Commander 冻结。
//
// 读者是不看数据的外贸工厂老板。所以这份契约的形状本身就在表达一个立场：
// **先给结论，再给数字**。`headline` 是一句人话总结，前端直接显示；
// 各分块是佐证。没有任何一块要求读者自己做减法或算百分比。
//
// 口径沿用前面几期：搜索数据延迟 2–3 天，窗口按「已结算」的 7 天算，
// 与上一个等长周期比（消掉星期效应）。

export interface DigestArticleDto {
  title: string;
  publishedAt: string;
  /** 可直接跳到文章后台 */
  postId?: string;
}

export interface DigestMoverDto {
  query: string;
  /** 上周的平均排名 */
  from: number;
  /** 本周的平均排名（越小越好） */
  to: number;
}

export interface GrowthDigestDto {
  /** 统计窗口（已结算的 7 天） */
  from: string;
  to: string;
  /** 一句人话总结，前端直接显示，不要自己拼 */
  headline: string;

  /** 内容产出 */
  content: {
    published: number;
    pendingReview: number;
    latest: DigestArticleDto[];
  };

  /** 搜索表现。未接入搜索数据时为空——空和「零」是两回事，不要合并。 */
  search?: {
    clicks: number;
    previousClicks: number;
    impressions: number;
    previousImpressions: number;
    gainers: DigestMoverDto[];
    losers: DigestMoverDto[];
    /** 数据还在积累中（接入不久、样本太少），此时不要解读涨跌 */
    warmingUp: boolean;
  };

  /** 待处理的异常 */
  alerts: {
    open: number;
    critical: number;
    /** 最该先看的那一条 */
    top?: { id: string; title: string; severity: 'WARNING' | 'CRITICAL' };
  };

  /** 本月目标进度。没设目标时为空。 */
  goal?: {
    target: number;
    current: number;
    projected: number;
    onTrack: boolean;
  };

  /** AI 引擎收录。未开启时为空（它要花钱，默认不开）。 */
  aeo?: {
    /** 最近一次探测里，被给出网址的问题数 */
    cited: number;
    /** 只被提到（没给网址）的问题数 */
    mentioned: number;
    total: number;
  };
}
