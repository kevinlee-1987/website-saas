import type { BpBlock, BpPage } from './blueprints.data';

// 区块池:让同一行业的不同租户拿到**不一样的页面**。
//
// 解决的问题:行业蓝图把"玩具站该长什么样"定下来了,但十家玩具厂套同一套蓝图,
// 拿到的是十个一模一样的站 —— 而他们是同行,会互相看到。
// "行业不够"是外人看着差不多,"同行撞脸"是当事人当场认出来,后者更伤。
//
// 做法:蓝图页分成两部分 ——
//   blocks(骨架):每个站都必须有的(首屏 / 产品栅格 / 询价 CTA),不参与抽选
//   pool(池):该行业**可选**的加分项,按租户抽 N 个插进去
//
// ── 为什么必须是确定性的,不能用随机 ──
//
// 同一个租户重复套用蓝图,必须得到同一个站。用随机数的话:
//   · 客户点两次"套用模板",页面组成变了,他会以为系统坏了
//   · 出问题时无法复现 —— "他那个站怎么多了一块"永远查不清
//   · applyBlueprint 不是幂等的,重跑一次就是一次不可预期的改动
// 所以用租户 id 做种子:同 id 必然同结果,不同 id 大概率不同结果。

// FNV-1a。不要求密码学强度,只要求**同输入同输出、跨进程一致**。
// 不用 Math.random,也不用 crypto —— 这里的重点是可复现,不是不可预测。
function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// 由种子派生一串伪随机数(xorshift32)。同样只要求可复现。
function makeRng(seed: number): () => number {
  let x = seed || 0x9e3779b9;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >> 17;
    x ^= x << 5;
    x >>>= 0;
    return x;
  };
}

// 从池里抽 pick 个,顺序也由种子决定(Fisher-Yates 取前 pick 个)。
// pick <= 0 或池为空 → 空数组;pick >= 池长度 → 整池(仍打乱顺序)。
export function pickFromPool(pool: BpBlock[], pick: number, seed: string): BpBlock[] {
  const list = Array.isArray(pool) ? [...pool] : [];
  if (list.length === 0 || pick <= 0) return [];
  const rng = makeRng(hashSeed(seed));
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng() % (i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, Math.min(pick, list.length));
}

// 组页:骨架 + 抽中的池区块。
//
// 插入位置固定在**最后一块之前** —— 蓝图页的最后一块惯例是询价 CTA,
// 它必须留在页尾。把可选区块插在它前面,既让页面有变化,又不会把转化入口挤到中间。
// 页面只有一块时直接追加(没有"最后一块之前"可言)。
export function composePage(page: BpPage, seed: string): BpBlock[] {
  const spine = Array.isArray(page.blocks) ? page.blocks : [];
  const extra = pickFromPool(page.pool ?? [], page.poolPick ?? 2, `${seed}:${page.slug}`);
  if (extra.length === 0) return spine;
  if (spine.length <= 1) return [...spine, ...extra];
  const last = spine[spine.length - 1];
  return [...spine.slice(0, -1), ...extra, last];
}
