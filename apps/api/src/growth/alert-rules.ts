// 下滑检测规则(增长第三期)。
//
// **误报是这一期唯一真正的敌人。**
// 外贸站的搜索数据天生量小、噪声大:周末点击掉一半是常态,一个词今天 3 次点击
// 明天 1 次也毫无意义。如果每天都报警,老板两周后就再也不看了 ——
// 那时候真出问题也没人管,产品反而比不做还糟。
//
// 所以规则里所有的阈值都不是"调参",每一个都在挡一类具体的假警报:
//
//   1. **周对比而非日对比** —— 消掉星期效应。搜索流量的周内波动是结构性的,
//      拿周一比周日必然误报。
//   2. **绝对量下限** —— 点击从 2 掉到 1 是 -50%,但它什么也不说明。
//      基数太小的一律不判。
//   3. **跳过最近几天** —— GSC 数据有 2–3 天延迟且会回填,
//      拿还在变动的数据判定,等于自己制造波动。
//   4. **幅度门槛取得高** —— 宁可漏报也不误报。漏掉一次小下滑没关系,
//      多喊一次狼老板就不看了。
//
// 检测本身是纯函数:输入两个窗口的聚合数据,输出告警。这样每一类误报边界
// 都能用单测钉住,而不用起服务、造数据。

export type AlertKind =
  | 'TRAFFIC_DROP'
  | 'KEYWORD_DROP'
  | 'KEYWORD_LOST'
  | 'PAGE_LOST'
  | 'GOAL_AT_RISK';

export type AlertSeverity = 'WARNING' | 'CRITICAL';

export interface DetectedAlert {
  kind: AlertKind;
  severity: AlertSeverity;
  /** 去重键:同一个问题只留一条,不每天新建 */
  dedupeKey: string;
  title: string;
  /** 人话说明 + 下一步建议。读者是不看数据的老板。 */
  body: string;
  metrics: Record<string, number | string>;
}

// ---------- 输入 ----------

export interface WindowTotals {
  clicks: number;
  impressions: number;
}

export interface QueryWindow {
  query: string;
  /** 近一周 */
  clicks: number;
  impressions: number;
  position: number;
  /** 上一周 */
  prevClicks: number;
  prevImpressions: number;
  prevPosition: number;
}

export interface PageWindow {
  page: string;
  clicks: number;
  impressions: number;
  prevClicks: number;
  prevImpressions: number;
}

export interface DetectInput {
  site: { current: WindowTotals; previous: WindowTotals };
  queries: QueryWindow[];
  pages: PageWindow[];
  /** 月度点击目标与本月进度(没设目标时为空) */
  goal?: {
    target: number;
    monthClicks: number;
    /** 本月已过去的天数 / 本月总天数 */
    daysElapsed: number;
    daysInMonth: number;
  };
}

// ---------- 阈值 ----------
// 每个常量下面都写清它在挡哪一类假警报,否则后人只会把它当可调参数随手改小。

// 站点整体:上周点击少于这个数就不判。
// 一个周点击个位数的新站,任何百分比都是噪声。
const SITE_MIN_PREV_CLICKS = 20;
// 跌幅门槛。30% 是搜索流量正常周波动的上沿,再低就开始误报。
const SITE_DROP_WARNING = 0.3;
// 腰斩以上基本不可能是自然波动:多半是被降权、页面挂了或站点出了事。
const SITE_DROP_CRITICAL = 0.5;

// 关键词排名:两个窗口都要有足够展示,否则排名本身就没有统计意义
// (一周只被看到 3 次的词,"平均排名"是几乎随机的数)。
const QUERY_MIN_IMPRESSIONS = 30;
// 掉 5 名以内属于日常抖动,尤其是本来就在第二页的词。
const QUERY_DROP_POSITIONS = 5;
// 从第一页掉到十名开外,是老板真正会心疼的那种掉。
const QUERY_DROP_CRITICAL_FROM = 10;

// 关键词/页面"丢失":原本有量,现在彻底归零。
// 门槛比排名下滑更高 —— 归零的判定更重,更不能错。
const LOST_MIN_PREV_IMPRESSIONS = 50;
const PAGE_LOST_MIN_PREV_CLICKS = 10;

// 目标进度:月初几天样本太少,按那时的速度外推毫无意义,
// 会在每个月 1 号准时发一封"目标要落空"的假警报。
const GOAL_MIN_DAYS_ELAPSED = 10;
// 预计完成度低于这个比例才提醒。留出余量,不为差一点点就打扰。
const GOAL_AT_RISK_RATIO = 0.8;

function pct(a: number, b: number): number {
  if (b <= 0) return 0;
  return Math.round(((b - a) / b) * 100);
}

export function detectAlerts(input: DetectInput): DetectedAlert[] {
  const out: DetectedAlert[] = [];

  // ---------- 1. 站点整体下滑 ----------
  const { current, previous } = input.site;
  if (previous.clicks >= SITE_MIN_PREV_CLICKS) {
    const dropRatio = (previous.clicks - current.clicks) / previous.clicks;
    if (dropRatio >= SITE_DROP_WARNING) {
      const critical = dropRatio >= SITE_DROP_CRITICAL;
      const down = pct(current.clicks, previous.clicks);
      out.push({
        kind: 'TRAFFIC_DROP',
        severity: critical ? 'CRITICAL' : 'WARNING',
        // 站点级只有一个,不带对象名。
        dedupeKey: 'TRAFFIC_DROP',
        title: critical ? '进站访问量大幅下降' : '进站访问量在下降',
        body:
          `最近 7 天从搜索进来的人比上一周少了 ${down}%` +
          `（${previous.clicks} 次 → ${current.clicks} 次）。` +
          (critical
            ? '跌幅这么大通常不是正常波动，建议先确认网站能不能正常打开、有没有页面被删或改过网址。'
            : '可以先看看是哪些词的排名掉了，针对性补一篇内容。'),
        metrics: {
          currentClicks: current.clicks,
          previousClicks: previous.clicks,
          dropPercent: down,
        },
      });
    }
  }

  // ---------- 2. 关键词排名下滑 ----------
  for (const q of input.queries) {
    if (q.impressions < QUERY_MIN_IMPRESSIONS || q.prevImpressions < QUERY_MIN_IMPRESSIONS) {
      continue;
    }
    // position 越小越好,所以"变差"是数值变大。
    const worsened = q.position - q.prevPosition;
    if (worsened < QUERY_DROP_POSITIONS) continue;

    // 从第一页掉出去,和从第 30 名掉到第 40 名,严重程度完全不同。
    const fellOffFirstPage =
      q.prevPosition <= QUERY_DROP_CRITICAL_FROM && q.position > QUERY_DROP_CRITICAL_FROM;
    out.push({
      kind: 'KEYWORD_DROP',
      severity: fellOffFirstPage ? 'CRITICAL' : 'WARNING',
      dedupeKey: `KEYWORD_DROP:${q.query}`,
      title: `「${q.query}」排名掉了`,
      body:
        `这个词的平均位置从第 ${q.prevPosition.toFixed(1)} 位掉到第 ${q.position.toFixed(1)} 位。` +
        (fellOffFirstPage
          ? '它原本在第一页，现在掉出去了——第一页之外基本没人会点。建议围绕这个词补充或更新内容。'
          : '建议看看对应页面的内容是不是该更新了。'),
      metrics: {
        query: q.query,
        position: q.position,
        previousPosition: q.prevPosition,
        impressions: q.impressions,
      },
    });
  }

  // ---------- 3. 关键词彻底没量 ----------
  for (const q of input.queries) {
    if (q.prevImpressions < LOST_MIN_PREV_IMPRESSIONS) continue;
    if (q.impressions > 0) continue;
    out.push({
      kind: 'KEYWORD_LOST',
      severity: 'CRITICAL',
      dedupeKey: `KEYWORD_LOST:${q.query}`,
      title: `「${q.query}」完全搜不到了`,
      body:
        `上一周这个词还给你带来 ${q.prevImpressions} 次曝光，最近 7 天一次都没有了。` +
        '这种情况通常是对应页面被删了、网址改了，或者被搜索引擎取消收录。建议先确认那个页面还在不在。',
      metrics: { query: q.query, previousImpressions: q.prevImpressions },
    });
  }

  // ---------- 4. 页面流量归零 ----------
  // 这条最能抓到"真的坏了"——页面 404、网址改了、被 noindex 了。
  for (const p of input.pages) {
    if (p.prevClicks < PAGE_LOST_MIN_PREV_CLICKS) continue;
    if (p.clicks > 0 || p.impressions > 0) continue;
    out.push({
      kind: 'PAGE_LOST',
      severity: 'CRITICAL',
      dedupeKey: `PAGE_LOST:${p.page}`,
      title: '有个页面突然没流量了',
      body:
        `${p.page} 上一周还带来 ${p.prevClicks} 次访问，最近 7 天完全没有了。` +
        '请确认这个页面还能正常打开、网址没有改过。',
      metrics: { page: p.page, previousClicks: p.prevClicks },
    });
  }

  // ---------- 5. 目标进度预警 ----------
  const goal = input.goal;
  if (goal && goal.target > 0 && goal.daysElapsed >= GOAL_MIN_DAYS_ELAPSED) {
    // 按当前速度线性外推整月。
    const projected = Math.round((goal.monthClicks / goal.daysElapsed) * goal.daysInMonth);
    if (projected < goal.target * GOAL_AT_RISK_RATIO) {
      out.push({
        kind: 'GOAL_AT_RISK',
        severity: 'WARNING',
        // 每月一条:同一个月内反复触发只更新,不新建。
        dedupeKey: 'GOAL_AT_RISK',
        title: '本月目标可能达不成',
        body:
          `本月目标是 ${goal.target} 次进站访问，目前已有 ${goal.monthClicks} 次。` +
          `按现在的速度，整月大概能到 ${projected} 次。` +
          '想追上的话，最有效的办法是围绕"差一点就能排上去的词"补几篇内容。',
        metrics: {
          target: goal.target,
          monthClicks: goal.monthClicks,
          projected,
          daysElapsed: goal.daysElapsed,
        },
      });
    }
  }

  return out;
}
