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
export function applyVariantFamily<T>(blocks: T[], skinId: string | undefined): T[] {
  const list = Array.isArray(blocks) ? blocks : [];
  const skin = skinId ? getSkin(skinId) : undefined;
  if (!skin) return list;
  return list.map((b) => {
    if (!b || typeof b !== 'object') return b;
    const node = b as { type?: unknown; variant?: unknown };
    if (typeof node.type !== 'string') return b;
    const want = skin.variantFamily[node.type];
    if (!want) return b; // 该族没为这类区块指定编排 → 保留原值
    if (!variantIdsForType(node.type).includes(want)) return b; // 白名单外 → 保留原值
    return { ...(b as object), variant: want } as T;
  });
}
