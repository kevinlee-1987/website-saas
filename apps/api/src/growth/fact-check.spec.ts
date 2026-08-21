// 来源核验单测。
//
// 这是"不编造"落地的唯一判定点,所以每一类编造手法都要有一条用例钉住:
// 引用不存在的出处、引用真事实但改数字、有参数却不给出处、以及最容易被漏掉的
// "通篇正确的废话"(不含任何事实,不该被当合格内容自动发出去)。
import { checkFacts } from './fact-check';
import type { FactSheet } from './fact-sheet.service';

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

const sheet: FactSheet = {
  sufficient: true,
  facts: [
    {
      id: 'f1',
      kind: 'spec',
      text: '产品「重磅卫衣」的克重为 320gsm。',
      source: { type: 'product', id: 'p1', field: 'specs.克重' },
      numbers: ['320'],
    },
    {
      id: 'f2',
      kind: 'trade',
      text: '产品「重磅卫衣」的最小起订量为 500。',
      source: { type: 'product', id: 'p1', field: 'moq' },
      numbers: ['500'],
    },
    {
      id: 'f3',
      kind: 'site',
      text: '本公司站点名称为「示例制衣」。',
      source: { type: 'site', field: 'name' },
      numbers: [],
    },
  ],
};

console.log('=== 正常引用 ===');
{
  const r = checkFacts('我们的重磅卫衣克重为 320gsm[[f1]]。起订量 500 件[[f2]]。', sheet);
  check('覆盖率 100', r.coverage === 100, r);
  check('无未核验项', r.unverified.length === 0, r.unverified);
  check('引用到 f1/f2', r.citedFactIds.sort().join(',') === 'f1,f2', r.citedFactIds);
  check('正文剥掉引用标记', !r.cleanBody.includes('[[f1]]'), r.cleanBody);
  check('剥标记后正文保留内容', r.cleanBody.includes('320gsm'), r.cleanBody);
}

console.log('=== 引用了不存在的出处 ===');
{
  const r = checkFacts('本品通过了 ISO9001 认证[[f9]]。', sheet);
  check('记为 DANGLING_CITATION', r.unverified[0]?.reason === 'DANGLING_CITATION', r.unverified);
  check('覆盖率 0', r.coverage === 0, r.coverage);
  check('指出是哪个 id', r.unverified[0]?.detail === 'f9', r.unverified[0]);
}

console.log('=== 引用真事实但把数字改了(最隐蔽的一类) ===');
{
  const r = checkFacts('我们的重磅卫衣克重为 480gsm[[f1]]。', sheet);
  check('记为 NUMBER_NOT_IN_FACT', r.unverified[0]?.reason === 'NUMBER_NOT_IN_FACT', r.unverified);
  check('指出是哪个数字', r.unverified[0]?.detail === '480', r.unverified[0]);
  check('覆盖率 0', r.coverage === 0, r.coverage);
}

console.log('=== 有参数却完全不给出处 ===');
{
  const r = checkFacts('我们的工厂年产能达到 200 万件。', sheet);
  check('记为 UNCITED_CLAIM', r.unverified[0]?.reason === 'UNCITED_CLAIM', r.unverified);
  check('覆盖率 0', r.coverage === 0, r.coverage);
}

console.log('=== 年份不算需要出处的参数 ===');
{
  // "2024 年以来"这类通用表述若被当成产品参数,覆盖率会被拖垮,阈值就形同虚设。
  const r = checkFacts('自 2024 年以来,越来越多采购商关注克重。', sheet);
  check('不产生未核验项', r.unverified.length === 0, r.unverified);
  check('不计入断言句', r.claimSentences === 0, r.claimSentences);
}

console.log('=== 通篇没有具体事实的空泛软文 ===');
{
  const r = checkFacts('我们始终坚持品质优先,为客户提供优质的服务与体验。', sheet);
  check('断言句为 0', r.claimSentences === 0, r.claimSentences);
  // 它确实没编造,但也不该被当成合格内容自动发出去。
  check('覆盖率记 0 而非 100', r.coverage === 0, r.coverage);
}

console.log('=== 部分达标:一句有据一句无据 ===');
{
  const r = checkFacts(
    '重磅卫衣克重 320gsm[[f1]]。我们的年产能是 200 万件。',
    sheet,
  );
  check('两句都计入断言', r.claimSentences === 2, r.claimSentences);
  check('覆盖率 50', r.coverage === 50, r.coverage);
  check('只报无据的那句', r.unverified.length === 1, r.unverified);
}

console.log('=== 引用标记内的数字不被误当参数 ===');
{
  // [[f12]] 里的 12 若被当成正文数字,任何高编号引用都会被误判为编造。
  const big: FactSheet = {
    sufficient: true,
    facts: [
      {
        id: 'f12',
        kind: 'product',
        text: '本公司有产品「测试品」。',
        source: { type: 'product', id: 'p2' },
        numbers: [],
      },
    ],
  };
  const r = checkFacts('本公司提供测试品[[f12]]。', big);
  check('不误报', r.unverified.length === 0, r.unverified);
  check('覆盖率 100', r.coverage === 100, r.coverage);
}

console.log('=== 英文正文同样适用 ===');
{
  const r = checkFacts('Our hoodie weighs 320gsm[[f1]]. MOQ is 500 pieces[[f2]].', sheet);
  check('英文句切分正常', r.claimSentences === 2, r.claimSentences);
  check('覆盖率 100', r.coverage === 100, r);
}

console.log('=== 标题:计数不算断言,规格数字仍要有据 ===');
{
  // 之前把整个标题行按断言算,导致「指南 #1」这种计数把覆盖率拖到 86,
  // 无人值守永远发不出去 —— 阈值形同虚设。标题是标签,不该进分母。
  const r = checkFacts('## 重磅卫衣选购指南 #1\n\n克重 320gsm[[f1]]。', sheet);
  check('标题不计入断言句', r.claimSentences === 1, r.claimSentences);
  check('计数不报错', r.unverified.length === 0, r.unverified);
  check('覆盖率 100', r.coverage === 100, r.coverage);
}
{
  const r = checkFacts('## 5 个选购要点\n\n克重 320gsm[[f1]]。', sheet);
  check('「5 个要点」不报错', r.unverified.length === 0, r.unverified);
}
{
  // 但标题里出现本厂根本没有的规格,是实打实的编造,还在最显眼的位置。
  const r = checkFacts('## 380gsm 卫衣完全指南\n\n克重 320gsm[[f1]]。', sheet);
  check('标题里的假规格被抓出', r.unverified.length === 1, r.unverified);
  check('指出是哪个数字', r.unverified[0]?.detail === '380', r.unverified[0]);
  check('仍不计入分母', r.claimSentences === 1, r.claimSentences);
}
{
  const r = checkFacts('## 320gsm 卫衣完全指南\n\n克重 320gsm[[f1]]。', sheet);
  check('标题里的真规格放行', r.unverified.length === 0, r.unverified);
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
if (fail > 0) process.exit(1);
