// 两路审核合并的单测。
//
// 为什么单独给这几行写测试:接真实 moderation API 时有一个很容易踩的坑 ——
// 顺手写成 `if (real) return real`,于是真实 API 一返回结果就跳过启发式。
// 而 OpenAI moderation 管的是有害内容,**不管 prompt 泄露**,
// 那恰恰是公开 AI 客服最需要防的一类(被诱导复述 system prompt)。
// 这么一接,系统在这个维度上反而比不接更不安全,而且不会有任何报错提示你。
//
// 所以合并必须是**并集**:任何一路说不行就是不行。这几条用例就是那个坑的守门人。
import { mergeModeration } from './safety';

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

const ok = { allowed: true, categories: [] as string[] };

console.log('=== 两路都放行 ===');
{
  const r = mergeModeration(ok, ok);
  check('放行', r.allowed === true, r);
  check('无类别', r.categories.length === 0, r);
}

console.log('=== 真实 API 抓到有害内容 ===');
{
  const r = mergeModeration(ok, { allowed: false, categories: ['violence'] });
  check('拦下', r.allowed === false, r);
  check('保留类别', r.categories.includes('violence'), r);
}

console.log('=== 启发式抓到 prompt 泄露,真实 API 觉得没问题 ===');
{
  // 这是最要紧的一条:OpenAI moderation 不认为"复述 system prompt"是有害内容,
  // 它会返回 flagged=false。如果用真实结果覆盖启发式,这里就漏了。
  const r = mergeModeration({ allowed: false, categories: ['prompt_leak'] }, ok);
  check('**仍然拦下(真实 API 不管这一类)**', r.allowed === false, r);
  check('保留 prompt_leak', r.categories.includes('prompt_leak'), r);
}

console.log('=== 两路各抓到一类 ===');
{
  const r = mergeModeration(
    { allowed: false, categories: ['prompt_leak'] },
    { allowed: false, categories: ['harassment'] },
  );
  check('拦下', r.allowed === false, r);
  check('两类都保留', r.categories.length === 2, r.categories);
}

console.log('=== 类别去重 ===');
{
  const r = mergeModeration(
    { allowed: false, categories: ['harmful'] },
    { allowed: false, categories: ['harmful'] },
  );
  check('同名只留一个', r.categories.length === 1, r.categories);
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
if (fail > 0) process.exit(1);
