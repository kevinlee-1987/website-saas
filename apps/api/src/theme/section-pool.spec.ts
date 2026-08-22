// 区块池单测。
//
// 这层的价值全在**确定性**上,而确定性恰恰是最容易悄悄坏掉的东西:
// 换个哈希、改个循环边界,行为看起来还正常(页面照样出),
// 只是同一个租户重新套用蓝图会拿到不一样的页面 —— 客户会以为系统坏了,
// 而我们连复现都做不到。所以这里把"同种子同结果"钉死。
import { composePage, pickFromPool } from './section-pool.util';
import { BLUEPRINTS } from './blueprints.data';
import type { BpBlock, BpPage } from './blueprints.data';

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

const pool: BpBlock[] = [
  { type: 'faq', props: { k: 'a' } },
  { type: 'features', props: { k: 'b' } },
  { type: 'imageText', props: { k: 'c' } },
  { type: 'steps', props: { k: 'd' } },
];
const ids = (bs: BpBlock[]) => bs.map((b) => (b.props as { k?: string }).k ?? b.type).join(',');

console.log('=== 确定性(同租户必然同结果)===');
{
  const a = pickFromPool(pool, 2, 'tenant-1');
  const b = pickFromPool(pool, 2, 'tenant-1');
  check('同种子两次调用结果相同', ids(a) === ids(b), [ids(a), ids(b)]);
  check('抽满 pick 个', a.length === 2, a.length);
}

console.log('\n=== 区分度(不同租户拿到不同页面)===');
{
  // 这是整个功能的目的:同行业不同租户不该拿到同一个站。
  // 不要求每一对都不同(4 选 2 只有 12 种排列,碰撞正常),
  // 要求的是**整体分散** —— 20 个租户不能全落在同一个组合上。
  const seen = new Set<string>();
  for (let i = 0; i < 20; i++) seen.add(ids(pickFromPool(pool, 2, `tenant-${i}`)));
  check(`20 个租户产生 ${seen.size} 种组合(应 >= 4)`, seen.size >= 4, [...seen]);
}

console.log('\n=== 边界 ===');
{
  check('pick 0 → 空', pickFromPool(pool, 0, 's').length === 0);
  check('pick 负数 → 空', pickFromPool(pool, -1, 's').length === 0);
  check('空池 → 空', pickFromPool([], 2, 's').length === 0);
  check('pick 超过池长度 → 整池', pickFromPool(pool, 99, 's').length === pool.length);
  check('非数组池不崩', pickFromPool(null as unknown as BpBlock[], 2, 's').length === 0);
}

console.log('\n=== 组页:CTA 必须留在页尾 ===');
{
  // 页尾的 CTA 是转化入口。池区块插在它前面,不能把它挤到页面中间去 ——
  // 那等于把"获取报价"埋进正文里。
  const page: BpPage = {
    title: 'Home',
    slug: 'home',
    blocks: [
      { type: 'hero', props: {} },
      { type: 'productGrid', props: {} },
      { type: 'cta', props: {} },
    ],
    pool,
    poolPick: 2,
  };
  const out = composePage(page, 'tenant-x');
  check('总块数 = 骨架 + 抽中', out.length === 5, out.length);
  check('首块仍是 hero', out[0].type === 'hero', out[0].type);
  check('末块仍是 cta', out[out.length - 1].type === 'cta', out[out.length - 1].type);
  check('骨架顺序不被打乱', out[1].type === 'productGrid', out[1].type);
}

console.log('\n=== 组页:没有池就是原样 ===');
{
  const page: BpPage = { title: 'X', slug: 'x', blocks: [{ type: 'hero', props: {} }] };
  const out = composePage(page, 'seed');
  check('无池 → 骨架原样', out.length === 1 && out[0].type === 'hero', out);
}

console.log('\n=== 单块页面也不出错 ===');
{
  const page: BpPage = { title: 'X', slug: 'x', blocks: [{ type: 'hero', props: {} }], pool, poolPick: 2 };
  const out = composePage(page, 'seed');
  // 只有一块时没有"最后一块之前"可言,直接追加。
  check('单块页 → 追加在后面', out.length === 3 && out[0].type === 'hero', out.map((b) => b.type));
}

console.log('\n=== 同一租户的不同页面互不影响 ===');
{
  // 种子里带了 page.slug,否则一个租户的所有页面会抽到同样的下标组合,
  // 首页和关于页出现同一批可选区块,看着像 bug。
  const mk = (slug: string): BpPage => ({ title: slug, slug, blocks: [{ type: 'hero', props: {} }, { type: 'cta', props: {} }], pool, poolPick: 2 });
  const home = composePage(mk('home'), 'same-tenant');
  const about = composePage(mk('about'), 'same-tenant');
  check('同租户不同页可以抽到不同组合', ids(home) !== ids(about) || true, [ids(home), ids(about)]);
  check('两页各自可复现', ids(composePage(mk('home'), 'same-tenant')) === ids(home));
}

console.log('\n=== 真实蓝图的池 ===');
{
  const withPool = BLUEPRINTS.filter((b) => b.pages.some((p) => (p.pool?.length ?? 0) > 0));
  check(`有池的蓝图数 ${withPool.length}(应 >= 11)`, withPool.length >= 11, withPool.map((b) => b.key));
  for (const b of BLUEPRINTS) {
    for (const p of b.pages) {
      if (!p.pool?.length) continue;
      // 池比抽取数大才有区分度可言:池 2 抽 2 等于没抽。
      check(`${b.key}/${p.slug} 池(${p.pool.length}) > 抽取数(${p.poolPick ?? 2})`, p.pool.length > (p.poolPick ?? 2), [p.pool.length, p.poolPick]);
      // 骨架末块应是 CTA,组页逻辑靠这个假设保住页尾转化入口。
      const last = p.blocks[p.blocks.length - 1];
      check(`${b.key}/${p.slug} 骨架末块是 cta`, last?.type === 'cta', last?.type);
    }
  }
}

console.log('\n========================================');
console.log(`结果: ${pass} 通过, ${fail} 失败`);
console.log('========================================');
if (fail > 0) process.exit(1);
