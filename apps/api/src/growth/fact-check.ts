import type { Fact, FactSheet } from './fact-sheet.service';

// 生成内容的来源核验。
//
// 提示词里写"不要编造"是没有约束力的——模型照样会为了把文章写顺而补一个看起来
// 合理的参数。所以这里把它变成一个**可判定的性质**:
//
//   1. 事实清单里的每条都有稳定 id,模型必须用 [[f3]] 标注每个具体断言的出处;
//   2. 生成后逐条回验:引用的 id 必须真实存在(防"引用一个不存在的出处");
//   3. 正文里出现的每个数字,必须能在**它所引用的那条事实**里找到
//      (防"引用了一条真事实,但顺手把数字改了"——这是最隐蔽也最危险的一种编造);
//   4. 带数字却完全没引用的句子,一律记为无出处断言;
//   5. 标题另计(见下方 HEADING_RE):它是标签不是断言,不进覆盖率分母,
//      但标题里像参数的数字仍要在事实清单里出现过。
//
// 判定结果是覆盖率 + 逐条明细。无人值守发布拿覆盖率当硬闸门:达不到就退回待审,
// 绝不硬发。这就是"宁可少写不可编造"落到代码里的样子。

export interface UnverifiedClaim {
  /** 出问题的句子(截断后) */
  sentence: string;
  reason:
    | 'DANGLING_CITATION'   // 引用了不存在的事实 id
    | 'NUMBER_NOT_IN_FACT'  // 数字在被引用的事实里找不到
    | 'UNCITED_CLAIM';      // 有具体断言却没给出处
  /** 具体是哪个数字/哪个 id 出的问题,供审阅页高亮 */
  detail?: string;
}

export interface FactCheckResult {
  /** 0-100:含具体断言的句子里,有多少是有出处且数字对得上的 */
  coverage: number;
  /** 参与判定的断言句总数;为 0 表示全文没有具体断言(纯泛泛而谈) */
  claimSentences: number;
  unverified: UnverifiedClaim[];
  /** 剥掉引用标记后的正文——发给读者的版本 */
  cleanBody: string;
  /** 实际被引用到的事实 id */
  citedFactIds: string[];
}

const CITATION_RE = /\[\[(f\d+)\]\]/g;

// 年份、百分比这类通用数字不该被当成"必须有出处的产品参数"——
// 否则"过去 3 年"这种正常表述会把覆盖率拖垮,逼得阈值形同虚设。
// 只放行明显是通用语义的数字,不放行任何带单位的参数值。
const GENERIC_NUMBER = /^(19|20)\d{2}$/;

// 标题(markdown 一级/二级…标题行)另立规则。
//
// 标题是标签不是断言:要求在标题里塞 [[fN]] 既不现实也读不下去,把整行按断言算
// 又会因为"5 个选购要点""指南 #1"这类计数把覆盖率拖垮,阈值就形同虚设。
// 但也不能完全放过 —— "380gsm 卫衣选购指南"这种标题里的规格如果本厂根本不做,
// 那是实打实的编造,还出现在最显眼的位置。
//
// 折中:标题里只检**看起来像参数的数字**(带单位,或明显大于计数范围),
// 且只要求它在整份事实清单里出现过(标题无法逐句引用)。纯计数一律放过。
const HEADING_RE = /^\s{0,3}#{1,6}\s/;
// 计数上限:选购要点、步骤数这类几乎不会超过这个数;规格参数则通常更大或带单位。
const COUNTING_MAX = 20;

// 数字后面紧跟单位(gsm / mm / kg / % / 件…)→ 视为参数而非计数。
function looksLikeSpec(text: string, num: string): boolean {
  const idx = text.indexOf(num);
  if (idx < 0) return Number(num) > COUNTING_MAX;
  const after = text.slice(idx + num.length, idx + num.length + 6);
  if (/^\s*(%|[a-zA-Z]{1,5}|[吨斤克件套米厘毫])/.test(after)) return true;
  return Number(num) > COUNTING_MAX;
}

function splitSentences(text: string): string[] {
  // 中英混排:按中英句号/问号/感叹号/换行切。宁可切碎也不要漏切——
  // 一句里混了两个断言时,切碎能定位得更准。
  return text
    .split(/(?<=[。!?！？\n])|(?<=[.!?]\s)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function numbersIn(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\d+(?:[.,]\d+)?/g)) {
    out.push(m[0].replace(/,/g, ''));
  }
  return out;
}

export function checkFacts(body: string, sheet: FactSheet): FactCheckResult {
  const byId = new Map<string, Fact>(sheet.facts.map((f) => [f.id, f]));
  const unverified: UnverifiedClaim[] = [];
  const cited = new Set<string>();

  let claimSentences = 0;
  let verifiedSentences = 0;

  // 整份清单里出现过的所有数字 —— 标题只能按这个粗粒度核验。
  const allFactNumbers = new Set<string>();
  for (const f of sheet.facts) f.numbers.forEach((n) => allFactNumbers.add(n));

  for (const sentence of splitSentences(body)) {
    if (HEADING_RE.test(sentence)) {
      const bareHeading = sentence.replace(CITATION_RE, ' ');
      const suspicious = numbersIn(bareHeading)
        .filter((n) => !GENERIC_NUMBER.test(n))
        .filter((n) => looksLikeSpec(bareHeading, n))
        .filter((n) => !allFactNumbers.has(n));
      if (suspicious.length) {
        unverified.push({
          sentence: sentence.trim().slice(0, 160),
          reason: 'UNCITED_CLAIM',
          detail: suspicious.join(', '),
        });
      }
      // 标题不计入覆盖率分母:它是标签,不是断言句。
      continue;
    }
    const ids = [...sentence.matchAll(CITATION_RE)].map((m) => m[1]);
    // 数字要从**剥掉引用标记后**的句子里取,否则 [[f12]] 里的 12 会被当成参数。
    const bare = sentence.replace(CITATION_RE, ' ');
    const nums = numbersIn(bare).filter((n) => !GENERIC_NUMBER.test(n));

    const hasClaim = nums.length > 0 || ids.length > 0;
    if (!hasClaim) continue; // 纯过渡句,不参与判定

    claimSentences += 1;
    const short = sentence.length > 160 ? `${sentence.slice(0, 160)}…` : sentence;

    // 1) 引用必须落到真实存在的事实上
    const dangling = ids.filter((id) => !byId.has(id));
    if (dangling.length) {
      unverified.push({
        sentence: short,
        reason: 'DANGLING_CITATION',
        detail: dangling.join(', '),
      });
      continue;
    }
    ids.forEach((id) => cited.add(id));

    // 2) 有数字却没引用 = 无出处断言
    if (nums.length > 0 && ids.length === 0) {
      unverified.push({
        sentence: short,
        reason: 'UNCITED_CLAIM',
        detail: nums.join(', '),
      });
      continue;
    }

    // 3) 数字必须在被引用的那几条事实里出现过。
    //    这一条防的是最隐蔽的编造:引用一条真事实,却把数字改掉。
    const allowed = new Set<string>();
    for (const id of ids) {
      byId.get(id)?.numbers.forEach((n) => allowed.add(n));
    }
    const orphan = nums.filter((n) => !allowed.has(n));
    if (orphan.length) {
      unverified.push({
        sentence: short,
        reason: 'NUMBER_NOT_IN_FACT',
        detail: orphan.join(', '),
      });
      continue;
    }

    verifiedSentences += 1;
  }

  // 全文没有任何具体断言时覆盖率记 0,而不是 100 ——
  // 一篇不含任何事实的空泛软文"没有编造"是真的,但它不该被当成合格内容自动发出去。
  const coverage =
    claimSentences === 0 ? 0 : Math.round((verifiedSentences / claimSentences) * 100);

  return {
    coverage,
    claimSentences,
    unverified,
    cleanBody: body.replace(CITATION_RE, '').replace(/[ \t]{2,}/g, ' ').trim(),
    citedFactIds: [...cited],
  };
}
