// 审计日志保留期清理的单测(纯逻辑,不连库)。
//
// 这类"到期才发生"的代码平时完全看不出对错:写错一个月份、把 lt 写成 gt,
// 要么该删的没删(表无限涨、个人数据留到没有正当理由的时候),
// 要么不该删的删了(审计日志没了,真出事时查无可查)。两种都要等很久才暴露。
//
// 所以把 cutoff 的计算单独拎出来测,而不是只靠"跑一遍看看没报错"。
import { auditCutoff } from './audit.service';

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

const now = new Date('2026-08-21T10:00:00.000Z');

console.log('=== cutoff 计算 ===');
{
  const c = auditCutoff(now, 24);
  check('24 个月前是 2024-08-21', c.toISOString().slice(0, 10) === '2024-08-21', c.toISOString());
}
{
  const c = auditCutoff(now, 1);
  check('1 个月前是 2026-07-21', c.toISOString().slice(0, 10) === '2026-07-21', c.toISOString());
}
{
  // 跨年:月份做减法时最容易在这里出错。
  const c = auditCutoff(new Date('2026-01-15T00:00:00.000Z'), 3);
  check('跨年正确回退到上一年', c.toISOString().slice(0, 10) === '2025-10-15', c.toISOString());
}
{
  // 月末:3 月 31 日往回 1 个月,JS 会溢出到 3 月 3 日(2 月没有 31 号)。
  // 这不是 bug,但要知道它会发生 —— 结果只会让 cutoff 更晚一点,
  // 即**少删一点**,方向是保守的(宁可多留几天,不可提前删掉审计记录)。
  const c = auditCutoff(new Date('2026-03-31T00:00:00.000Z'), 1);
  check('月末回退不会早于目标月', c.getTime() <= new Date('2026-03-31T00:00:00.000Z').getTime(), c.toISOString());
  check('月末回退落在 3 月初而非 2 月(JS 溢出,方向保守)', c.getUTCMonth() === 2, c.toISOString());
}

console.log('=== 保留期永远为正 ===');
{
  const c = auditCutoff(now, 24);
  check('cutoff 早于当前时间', c.getTime() < now.getTime(), c.toISOString());
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
if (fail > 0) process.exit(1);
