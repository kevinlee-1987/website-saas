// 蓝图文案本地化单测。
//
// 两件事必须钉死,因为它们坏掉的时候都不会报错:
//   1. 结构被改 —— 页面还能渲染,只是行业蓝图的编排被 LLM 悄悄换掉了,
//      而我们做行业蓝图的全部意义就在那套编排上
//   2. 编造资质漏过去 —— 客户站上凭空多出"20 年经验""已通过 EN71",
//      客户自己都不知道,直到有人拿它当承诺
import {
  applyTextSlots,
  collectTextSlots,
  hasFabricatedCredential,
  rewriteIsSafe,
} from './copy-rewrite.util';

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

const blocks = [
  {
    id: 'b1',
    type: 'hero',
    variant: 'split',
    props: {
      heading: 'Metal Parts Built to Your Drawing',
      subheading: 'Send a drawing and we quote on spec.',
      ctaLabel: 'Send a Drawing',
      ctaUrl: '/site/contact',
      bgImage: 'https://picsum.photos/seed/x/1600/900',
    },
  },
  {
    id: 'b2',
    type: 'features',
    variant: 'grid-2',
    props: {
      heading: 'What We Quote On',
      items: [
        { title: 'Material', desc: 'Carbon steel, stainless, aluminium.' },
        { title: 'Tolerance', desc: 'Confirmed before you order.' },
      ],
    },
  },
  { id: 'b3', type: 'contactForm', variant: 'default', props: { heading: 'Inquiry', formSlug: 'contact' } },
];

console.log('=== 收集文本槽位 ===');
const slots = collectTextSlots(blocks);
{
  const texts = slots.map((s) => s.text);
  check('收到全部标题/正文/按钮文字', texts.includes('Metal Parts Built to Your Drawing') && texts.includes('Send a Drawing') && texts.includes('Carbon steel, stainless, aluminium.'), texts);
  // 白名单之外的键一律不进槽位 —— 改掉 URL / formSlug 就是把页面改坏。
  check('不收 ctaUrl', !texts.some((t) => t.includes('/site/contact')), texts);
  check('不收图片地址', !texts.some((t) => t.startsWith('http')), texts);
  check('不收 formSlug', !texts.includes('contact'), texts);
}

console.log('\n=== 回填:只改文字,结构一个字节不动 ===');
{
  const replaced = slots.map((_, i) => `NEW-${i}`);
  const out = applyTextSlots(blocks, slots, replaced) as typeof blocks;
  check('区块数量不变', out.length === blocks.length, out.length);
  check('区块类型不变', out.map((b) => b.type).join() === blocks.map((b) => b.type).join());
  check('变体不变', out.map((b) => b.variant).join() === blocks.map((b) => b.variant).join());
  check('id 不变', out.map((b) => b.id).join() === blocks.map((b) => b.id).join());
  check('ctaUrl 不变', (out[0].props as any).ctaUrl === '/site/contact', (out[0].props as any).ctaUrl);
  check('图片不变', (out[0].props as any).bgImage === 'https://picsum.photos/seed/x/1600/900');
  check('formSlug 不变', (out[2].props as any).formSlug === 'contact');
  check('标题确实被替换', (out[0].props as any).heading.startsWith('NEW-'), (out[0].props as any).heading);
  check('嵌套 items 里的文字也被替换', (out[1].props as any).items[0].title.startsWith('NEW-'));
  // 入参必须不被就地修改 —— 否则回退到"蓝图原文"时原文已经被改花了。
  check('不修改入参', blocks[0].props.heading === 'Metal Parts Built to Your Drawing');
}

console.log('\n=== 回填的边界 ===');
{
  const out = applyTextSlots(blocks, slots, slots.map(() => '')) as typeof blocks;
  // 空串保留原文:宁可不改,也不要制造一个空标题。
  check('空串保留原文', (out[0].props as any).heading === 'Metal Parts Built to Your Drawing');
  const out2 = applyTextSlots(blocks, slots, []) as typeof blocks;
  check('数组过短不崩,未覆盖处保留原文', (out2[0].props as any).heading === 'Metal Parts Built to Your Drawing');
  const long = applyTextSlots(blocks, slots, slots.map(() => 'x'.repeat(999))) as typeof blocks;
  check('超长被截断(不撑坏版式)', (long[0].props as any).heading.length <= 400, (long[0].props as any).heading.length);
}

console.log('\n=== 编造资质拦截 ===');
{
  // 每一条都是 LLM 拿到"我们是浙江玩具厂"之后很自然会写出来的话。
  const bad = [
    'With 20 years of manufacturing experience',
    'We have 15 yrs in the industry',
    '99% on-time delivery rate',
    'Trusted by 200+ clients worldwide',
    'Our factory is ISO 9001 certified',
    'EN 71 certified toys for the EU market',
    'We are a certified manufacturer of pet products',
    'A 12,000 m2 production base',
  ];
  for (const t of bad) check(`拦住:「${t.slice(0, 34)}」`, hasFabricatedCredential(t), t);
}

console.log('\n=== 正常文案不被误伤 ===');
{
  // 这些是我们**希望** LLM 写出来的话:讲能力、讲流程、讲配合方式。
  const good = [
    'Metal parts built to your drawing',
    'Testing to EN 71 arranged when your market requires it',
    'Send a drawing and target quantity — we reply within 24 hours',
    'Stamping, CNC machining and die casting',
    'Low MOQ so you can test a style before committing',
    'Inspection report with every shipment',
    'Voltage 36V / 48V, hub or mid motor',
  ];
  for (const t of good) check(`放行:「${t.slice(0, 34)}」`, !hasFabricatedCredential(t), t);
}

console.log('\n=== 整批作废语义 ===');
{
  check('全部干净 → 安全', rewriteIsSafe(['Built to your drawing', 'Low MOQ']));
  // 一条脏就整批作废:剔掉其中一句会让上下文对不上
  // (小标题还在吹 20 年经验,正文却换了),而回退代价极低。
  check('一条脏 → 整批作废', !rewriteIsSafe(['Built to your drawing', '20 years of experience']));
  check('空数组 → 安全', rewriteIsSafe([]));
  check('非字符串项不误判', rewriteIsSafe([undefined as unknown as string]));
}

console.log('\n========================================');
console.log(`结果: ${pass} 通过, ${fail} 失败`);
console.log('========================================');
if (fail > 0) process.exit(1);
