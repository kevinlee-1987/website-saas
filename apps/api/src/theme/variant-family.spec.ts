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

console.log('=== 按租户挑变体(皮肤没意见的区块)===');
{
  // pro-blue 的 variantFamily 没有 faq,所以 faq 是"皮肤没意见"的区块。
  const blocks = [{ id: 'f', type: 'faq', variant: 'accordion', props: {} }];

  // 不给种子 → 保留原值。编辑器预览走这条路:预览不该每次刷新换个样子。
  const noSeed = applyVariantFamily(blocks, 'pro-blue') as any[];
  check('无种子 → 保留蓝图原值', noSeed[0].variant === 'accordion', noSeed[0].variant);

  // 同种子 → 同结果。租户重复套用模板必须拿到同一个站。
  const a = applyVariantFamily(blocks, 'pro-blue', 'tenant-1') as any[];
  const b = applyVariantFamily(blocks, 'pro-blue', 'tenant-1') as any[];
  check('同种子两次结果相同', a[0].variant === b[0].variant, [a[0].variant, b[0].variant]);

  // 不同租户应该拉开差别(这是本功能的目的)。
  const picks = new Set<string>();
  for (let i = 0; i < 30; i++) {
    const r = applyVariantFamily(blocks, 'pro-blue', `t-${i}`) as any[];
    picks.add(r[0].variant);
  }
  check(`30 个租户产生 ${picks.size} 种 faq 变体(应 >= 2)`, picks.size >= 2, [...picks]);

  // 挑出来的必须是合法变体,否则前台那块直接落空。
  const allVariants = new Set(['accordion', 'two-column', 'bordered-list']);
  check('挑中的都是合法 faq 变体', [...picks].every((v) => allVariants.has(v)), [...picks]);
}

console.log('\n=== 皮肤有意见的区块不受种子影响 ===');
{
  // 这条是底线:差异化绝不能以牺牲皮肤协调性为代价。
  // mono-ink 明确规定 hero=minimal,无论哪个租户都必须是 minimal。
  const blocks = [{ id: 'h', type: 'hero', variant: 'fullbleed', props: {} }];
  const variants = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const r = applyVariantFamily(blocks, 'mono-ink', `t-${i}`) as any[];
    variants.add(r[0].variant);
  }
  check('20 个租户的 hero 变体完全一致', variants.size === 1, [...variants]);
  check('且等于皮肤指定的 minimal', variants.has('minimal'), [...variants]);
}

console.log('\n=== 同页重复出现的同类区块换变体 ===');
{
  // 一页里两块 features 用同一个变体会叠成两段一模一样的东西,
  // 是最容易被一眼认出的"模板感"。
  // 注意用一个 variantFamily 没规定 features 的皮肤,否则两块都被皮肤钉死。
  const twice = [
    { id: 'a', type: 'faq', variant: 'accordion', props: {} },
    { id: 'b', type: 'faq', variant: 'accordion', props: {} },
  ];
  let differed = 0;
  for (let i = 0; i < 30; i++) {
    const r = applyVariantFamily(twice, 'pro-blue', `t-${i}`) as any[];
    if (r[0].variant !== r[1].variant) differed++;
  }
  check(`30 次里有 ${differed} 次两块 faq 变体不同(应 > 10)`, differed > 10, differed);
}

console.log('\n=== 皮肤钉死的类型:首次听皮肤,重复实例避开 ===');
{
  // 实测发现的坑:五金蓝图首页有两块 features,pro-blue 把 features 钉死成 stat-row,
  // 结果页面上两段一模一样的 stat-row 叠在一起 —— 而且它恰恰发生在
  // 我们为了"协调"而刻意不去动的那条路上。
  // 皮肤的意图是"这个站的 features 长这样",不是"同一页要重复同一个版式"。
  const twice = [
    { id: 'a', type: 'features', variant: 'grid-3', props: {} },
    { id: 'b', type: 'features', variant: 'grid-3', props: {} },
  ];
  const r = applyVariantFamily(twice, 'pro-blue', 'tenant-x') as any[];
  check('第一块 = 皮肤指定的 stat-row', r[0].variant === 'stat-row', r[0].variant);
  check('第二块避开 stat-row', r[1].variant !== 'stat-row', r[1].variant);
  check(
    '第二块仍是合法 features 变体',
    ['grid-3', 'grid-2', 'list-rows', 'alternating', 'stat-row'].includes(r[1].variant),
    r[1].variant,
  );
  // 无种子时保持旧行为:两块都听皮肤(编辑器预览不该自己变花样)。
  const noSeed = applyVariantFamily(twice, 'pro-blue') as any[];
  check(
    '无种子 → 两块都听皮肤',
    noSeed[0].variant === 'stat-row' && noSeed[1].variant === 'stat-row',
    [noSeed[0].variant, noSeed[1].variant],
  );
  const again = applyVariantFamily(twice, 'pro-blue', 'tenant-x') as any[];
  check('同租户可复现', again[1].variant === r[1].variant);
}

console.log('\n========================================');
console.log(`结果: ${pass} 通过, ${fail} 失败`);
console.log('========================================');
if (fail > 0) process.exit(1);
