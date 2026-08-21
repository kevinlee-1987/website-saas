// 下滑检测单测。
//
// 这一期的成败取决于**不误报**:多喊两次狼,老板就再也不看提醒了,
// 真出问题时反而没人管——那还不如不做。
// 所以这里的重点不是"能不能报出来",而是**该闭嘴的时候闭没闭嘴**:
// 小基数、周内波动、月初外推、数据还没稳定,这些一个都不能报。
import { detectAlerts, type DetectInput } from './alert-rules';

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}`, extra ?? '');
  }
}

const base: DetectInput = {
  site: { current: { clicks: 100, impressions: 2000 }, previous: { clicks: 100, impressions: 2000 } },
  queries: [],
  pages: [],
};

const kinds = (i: DetectInput) => detectAlerts(i).map((a) => a.kind);

console.log('=== 站点流量下滑 ===');
{
  const r = detectAlerts({
    ...base,
    site: { current: { clicks: 60, impressions: 1800 }, previous: { clicks: 100, impressions: 2000 } },
  });
  check('掉 40% 报 WARNING', r[0]?.kind === 'TRAFFIC_DROP' && r[0]?.severity === 'WARNING', r);
  check('说明里给出绝对值', r[0]?.body.includes('100 次') && r[0]?.body.includes('60 次'), r[0]?.body);
}
{
  const r = detectAlerts({
    ...base,
    site: { current: { clicks: 30, impressions: 900 }, previous: { clicks: 100, impressions: 2000 } },
  });
  check('腰斩以上升级为 CRITICAL', r[0]?.severity === 'CRITICAL', r[0]);
  check('给出可执行的下一步', r[0]?.body.includes('打开'), r[0]?.body);
}
{
  const r = detectAlerts({
    ...base,
    site: { current: { clicks: 80, impressions: 1900 }, previous: { clicks: 100, impressions: 2000 } },
  });
  // 20% 属于搜索流量的正常周波动,报了就是狼来了。
  check('掉 20% 不报(正常周波动)', r.length === 0, r);
}
{
  const r = detectAlerts({
    ...base,
    site: { current: { clicks: 1, impressions: 40 }, previous: { clicks: 4, impressions: 60 } },
  });
  // 4 → 1 是 -75%,但这个基数下任何百分比都毫无意义。
  check('小基数不报(4→1 虽然是 -75%)', r.length === 0, r);
}

console.log('=== 关键词排名下滑 ===');
const q = (over: Partial<DetectInput['queries'][number]>) => ({
  query: 'silicone hose',
  clicks: 5,
  impressions: 200,
  position: 12,
  prevClicks: 12,
  prevImpressions: 220,
  prevPosition: 6,
  ...over,
});
{
  const r = detectAlerts({ ...base, queries: [q({})] });
  check('从第 6 掉到第 12 报 CRITICAL(掉出第一页)', r[0]?.severity === 'CRITICAL', r[0]);
  check('说明点出"第一页之外没人点"', r[0]?.body.includes('第一页'), r[0]?.body);
}
{
  const r = detectAlerts({ ...base, queries: [q({ prevPosition: 25, position: 32 })] });
  check('第 25 掉到 32 只报 WARNING', r[0]?.severity === 'WARNING', r[0]);
}
{
  const r = detectAlerts({ ...base, queries: [q({ prevPosition: 6, position: 9 })] });
  // 掉 3 名在搜索结果里是家常便饭,尤其第二页往后。
  check('掉 3 名不报', r.length === 0, r);
}
{
  const r = detectAlerts({
    ...base,
    queries: [q({ impressions: 12, prevImpressions: 15 })],
  });
  // 一周只被看到十几次的词,"平均排名"几乎是随机数,拿它判涨跌没有意义。
  check('展示量太小不报(排名无统计意义)', r.length === 0, r);
}
{
  const r = detectAlerts({ ...base, queries: [q({ position: 3, prevPosition: 9 })] });
  check('排名变好当然不报', r.length === 0, r);
}

console.log('=== 关键词彻底没量 ===');
{
  const r = detectAlerts({
    ...base,
    queries: [q({ impressions: 0, clicks: 0, prevImpressions: 300, position: 0, prevPosition: 8 })],
  });
  check('原本有量现在归零 → KEYWORD_LOST', kinds({
    ...base,
    queries: [q({ impressions: 0, clicks: 0, prevImpressions: 300, position: 0, prevPosition: 8 })],
  }).includes('KEYWORD_LOST'), r);
  const lost = r.find((a) => a.kind === 'KEYWORD_LOST');
  check('一律 CRITICAL', lost?.severity === 'CRITICAL', lost);
  check('指出常见原因(页面没了/网址改了)', !!lost?.body.includes('网址'), lost?.body);
}
{
  const r = detectAlerts({
    ...base,
    queries: [q({ impressions: 0, clicks: 0, prevImpressions: 20, prevPosition: 8 })],
  });
  // 上周只有 20 次曝光的词这周没了,太常见,不值得惊动老板。
  check('原本量就很小的词归零不报', r.length === 0, r);
}

console.log('=== 页面流量归零 ===');
{
  const r = detectAlerts({
    ...base,
    pages: [{ page: '/site/products/hose', clicks: 0, impressions: 0, prevClicks: 40, prevImpressions: 900 }],
  });
  check('报 PAGE_LOST', r[0]?.kind === 'PAGE_LOST', r);
  check('CRITICAL', r[0]?.severity === 'CRITICAL', r[0]);
  check('带上是哪个页面', r[0]?.body.includes('/site/products/hose'), r[0]?.body);
}
{
  const r = detectAlerts({
    ...base,
    pages: [{ page: '/site/x', clicks: 0, impressions: 3, prevClicks: 40, prevImpressions: 900 }],
  });
  // 还有曝光就说明页面还在被收录,只是没人点 —— 那是内容问题不是故障。
  check('还有曝光就不算"没了"', r.length === 0, r);
}
{
  const r = detectAlerts({
    ...base,
    pages: [{ page: '/site/y', clicks: 0, impressions: 0, prevClicks: 3, prevImpressions: 50 }],
  });
  check('本来就几乎没流量的页面不报', r.length === 0, r);
}

console.log('=== 目标进度 ===');
{
  const r = detectAlerts({
    ...base,
    goal: { target: 1000, monthClicks: 200, daysElapsed: 15, daysInMonth: 30 },
  });
  // 15 天才 200 次,外推整月 400,离 1000 差远了。
  check('明显追不上 → GOAL_AT_RISK', r[0]?.kind === 'GOAL_AT_RISK', r);
  check('给出外推值', r[0]?.body.includes('400'), r[0]?.body);
  check('给出可执行建议(补机会词内容)', r[0]?.body.includes('差一点'), r[0]?.body);
}
{
  const r = detectAlerts({
    ...base,
    goal: { target: 1000, monthClicks: 60, daysElapsed: 2, daysInMonth: 30 },
  });
  // 月初 2 天的样本外推整月毫无意义,否则每月 1 号都会准时发一封假警报。
  check('月初不外推(避免每月 1 号假警报)', r.length === 0, r);
}
{
  const r = detectAlerts({
    ...base,
    goal: { target: 1000, monthClicks: 500, daysElapsed: 15, daysInMonth: 30 },
  });
  check('刚好能达成不报', r.length === 0, r);
}
{
  const r = detectAlerts({
    ...base,
    goal: { target: 1000, monthClicks: 450, daysElapsed: 15, daysInMonth: 30 },
  });
  // 外推 900,是目标的 90% —— 差一点点不该打扰。
  check('差一点点不报(留余量)', r.length === 0, r);
}

console.log('=== 去重键 ===');
{
  const r = detectAlerts({
    ...base,
    queries: [q({}), q({ query: 'flange gasket', prevPosition: 5, position: 14 })],
  });
  check('两个词各自一条', r.length === 2, r.length);
  check(
    '去重键带上词本身(同一个词只会有一条)',
    new Set(r.map((a) => a.dedupeKey)).size === 2 && r.every((a) => a.dedupeKey.includes(':')),
    r.map((a) => a.dedupeKey),
  );
}
{
  const r = detectAlerts({
    ...base,
    site: { current: { clicks: 30, impressions: 900 }, previous: { clicks: 100, impressions: 2000 } },
  });
  // 站点级问题只有一个,不带对象名,否则每次判定都会新建一条。
  check('站点级去重键固定', r[0]?.dedupeKey === 'TRAFFIC_DROP', r[0]?.dedupeKey);
}

console.log('=== 一切正常时保持安静 ===');
{
  const r = detectAlerts({
    site: { current: { clicks: 110, impressions: 2200 }, previous: { clicks: 100, impressions: 2000 } },
    queries: [q({ position: 5, prevPosition: 6 })],
    pages: [{ page: '/site/a', clicks: 30, impressions: 600, prevClicks: 28, prevImpressions: 580 }],
    goal: { target: 100, monthClicks: 60, daysElapsed: 15, daysInMonth: 30 },
  });
  check('一条都不报', r.length === 0, r);
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
if (fail > 0) process.exit(1);
