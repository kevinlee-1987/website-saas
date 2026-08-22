// 变体族编排单测。
//
// 这一层是 AI 建站"整体感"的唯一保障:token 各选各的只保证合法,
// 页面协调与否全看这里。而它偏偏是最难在 e2e 里覆盖的 ——
// stub 模式下 LLM 不产页面,跑一百遍 e2e 也碰不到这段代码。
//
// 每条用例钉住一类会静默出错的情况:props 被顺手改掉、写进渲染不出来的 variant、
// 一个拼错的皮肤 id 把整页打乱。这些都不会报错,只会让页面变得不对劲。
import { applyVariantFamily } from './variant-family.util';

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

console.log('=== 按族编排 variant ===');
{
  // mono-ink 的编排:hero=minimal / features=list-rows / cta=inline
  const out = applyVariantFamily(
    [
      { id: 'a', type: 'hero', variant: 'fullbleed', props: { heading: '原标题' } },
      { id: 'b', type: 'features', variant: 'cards', props: { items: [] } },
    ],
    'mono-ink',
  ) as any[];
  check('hero 被改成该族的编排', out[0].variant === 'minimal', out[0].variant);
  check('features 被改成该族的编排', out[1].variant === 'list-rows', out[1].variant);
  // props 是文案和图片。编排只该动排版,碰内容就是越权 ——
  // 而且这种越权极难发现:页面还在,文案悄悄少了一段。
  check('props 原样保留', out[0].props.heading === '原标题', out[0].props);
  check('id 原样保留', out[0].id === 'a', out[0].id);
}

console.log('=== 该族没指定的区块保持原样 ===');
{
  // mono-ink 的 variantFamily 里没有 pricing 这一项。
  const out = applyVariantFamily(
    [{ id: 'p', type: 'pricing', variant: 'table', props: {} }],
    'mono-ink',
  ) as any[];
  check('未指定编排的区块 variant 不变', out[0].variant === 'table', out[0].variant);
}

console.log('=== 非法皮肤 id ===');
{
  const input = [{ id: 'a', type: 'hero', variant: 'split', props: {} }];
  const out = applyVariantFamily(input, 'not-a-skin') as any[];
  check('拼错的 id → 整体原样返回', out[0].variant === 'split', out[0].variant);
  const out2 = applyVariantFamily(input, undefined) as any[];
  check('未指定族 → 整体原样返回', out2[0].variant === 'split', out2[0].variant);
}

console.log('=== 脏输入不崩 ===');
{
  const out = applyVariantFamily(
    [null, undefined, 'string', 42, { noType: true }, { type: 123 }] as any[],
    'pro-blue',
  ) as any[];
  check('非对象/缺 type 的项原样带过', out.length === 6, out.length);
  check('null 仍是 null', out[0] === null, out[0]);
  check('缺 type 的对象不被加 variant', out[4].variant === undefined, out[4]);
  check('非数组入参 → 空数组', (applyVariantFamily(null as any, 'pro-blue') as any[]).length === 0);
}

console.log('=== 白名单校验 ===');
{
  // 皮肤数据若指向一个该 type 不存在的 variant(改过区块注册表之后很容易发生),
  // 写进去的会是一个渲染不出来的值 —— 前台那一块直接落空,而且不报错。
  // 这里用真实数据反证:所有族对所有 type 指定的 variant 都必须是合法的。
  const { SKINS } = require('./blueprints.data');
  const { variantIdsForType } = require('../page/blocks.registry');
  const bad: string[] = [];
  for (const skin of SKINS) {
    for (const [type, variant] of Object.entries(skin.variantFamily as Record<string, string>)) {
      if (!variantIdsForType(type).includes(variant)) bad.push(`${skin.id}.${type}=${variant}`);
    }
  }
  check('所有皮肤的 variantFamily 都在区块白名单内', bad.length === 0, bad);
}

console.log('\n========================================');
console.log(`结果: ${pass} 通过, ${fail} 失败`);
console.log('========================================');
if (fail > 0) process.exit(1);
