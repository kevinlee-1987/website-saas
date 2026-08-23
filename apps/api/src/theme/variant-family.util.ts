import { variantIdsForType } from '../page/blocks.registry';
import { getSkin } from './blueprints.data';

// 按变体族统一编排各区块的 variant。
//
// 为什么需要这一层:token(颜色/版式/字体)各选各的只保证**合法**,不保证**协调**。
// 页面里每个区块的 variant 若也各选各的,结果就是首屏极简风、下面 features 是大卡片、
// cta 又是通栏 —— 每一块单看都对,合起来不像一个站。
// 皮肤里那份 variantFamily 是设计时一起定的(hero=split 配 features=stat-row 配 cta=band),
// 这里只借它做编排,不动任何 token。
//
// 三条硬规则:
//   1. **只改 variant,props 一律原样** —— props 是文案和图片,编排不该碰内容。
//   2. **变体必须在该 type 的白名单内** —— 皮肤数据写错/区块注册表改过之后,
//      写进去的会是一个渲染不出来的 variant,前台直接落空。宁可保留原值。
//   3. **skinId 非法 → 整体原样返回** —— 一个拼错的 id 不该把整页打乱。
export function applyVariantFamily<T>(
  blocks: T[],
  skinId: string | undefined,
  seed?: string,
): T[] {
  const list = Array.isArray(blocks) ? blocks : [];
  const skin = skinId ? getSkin(skinId) : undefined;
  if (!skin) return list;
  // 同类区块在一页里出现第几次。用于让重复出现的同类区块换个变体 ——
  // 一页里两块 features 用同一个变体会叠成两段一模一样的东西,是最明显的"模板感"。
  const seenByType = new Map<string, number>();
  return list.map((b) => {
    if (!b || typeof b !== 'object') return b;
    const node = b as { type?: unknown; variant?: unknown };
    if (typeof node.type !== 'string') return b;
    const type = node.type;
    const occurrence = seenByType.get(type) ?? 0;
    seenByType.set(type, occurrence + 1);

    // ① 皮肤对这类区块有意见 → 听皮肤。
    //    这是"整体感"的来源(hero=split 配 features=stat-row 配 cta=band 是一起定的),
    //    绝不为了让租户之间有差别而牺牲它。
    const want = skin.variantFamily[type];
    if (want) {
      const allowedForType = variantIdsForType(type);
      if (!allowedForType.includes(want)) return b; // 白名单外 → 保留原值
      // 第一次出现:听皮肤,这是整体感的来源。
      if (occurrence === 0) return { ...(b as object), variant: want } as T;
      // 第二次及以后:**换一个**。
      //
      // 实测发现的问题:五金蓝图首页有两块 features,而皮肤把 features 钉死成 stat-row,
      // 于是页面上出现两段一模一样的 stat-row 叠在一起 —— 这是最容易被一眼认出的
      // "模板感",而且它恰恰发生在我们为了"协调"而不去动的那条路上。
      // 皮肤的意图是"这个站的 features 长这样",不是"同一页里要重复同一个版式"。
      // 所以主实例仍然听皮肤,重复实例避开它。
      const alt = allowedForType.filter((v) => v !== want);
      if (alt.length === 0 || !seed) return { ...(b as object), variant: want } as T;
      const i = hashSeed(`${seed}:${type}:${occurrence}`) % alt.length;
      return { ...(b as object), variant: alt[i] } as T;
    }

    // ② 皮肤没意见 → 按租户挑一个。
    //    每套皮肤都有 8~10 种区块是"没意见"的,这些位置上所有租户此前拿到的是
    //    完全相同的变体(蓝图作者随手定的那个)。这里正是可以拉开差别、
    //    又不动皮肤协调性的空间。
    //    没给种子(例如编辑器预览)就保留原值 —— 预览不该每次刷新都换个样子。
    if (!seed) return b;
    const allowed = variantIdsForType(type);
    if (allowed.length <= 1) return b;
    const idx = hashSeed(`${seed}:${type}:${occurrence}`) % allowed.length;
    return { ...(b as object), variant: allowed[idx] } as T;
  });
}

// FNV-1a。与 section-pool 同样的取舍:只要求同输入同输出,不要求不可预测。
// 租户重复套用模板必须得到同一个站,否则客户会以为系统坏了、我们也无法复现。
function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}
