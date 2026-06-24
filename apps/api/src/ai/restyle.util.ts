import { type BlockNode, variantIdsForType } from '../page/blocks.registry';

// 「换风格」共享逻辑:agent restyle_page 工具(按 pageId 落库)与 design/restyle 端点
//   (按 blocks 返草稿)共用一份,避免漂移。
// 核心不变量:只重排顺序 + 换变体,绝不改 props/id;变体必在该 type 白名单内;绝不丢块。

export interface RestyleSlot {
  i: number;
  type: string;
  variant: string | null;
  options: string[];
}

function isValidVariant(type: string, v: string): boolean {
  return variantIdsForType(type).includes(v);
}

// 给 LLM 的当前区块清单(只含布局信息,不含文案)。
export function buildRestyleInventory(blocks: BlockNode[]): RestyleSlot[] {
  return blocks.map((b, i) => ({
    i,
    type: b.type,
    variant: b.variant ?? null,
    options: variantIdsForType(b.type),
  }));
}

// 换风格 prompt:只动布局,不含文案。
export function restylePrompt(style: string, inventory: RestyleSlot[]): string {
  return (
    '下面是某页面当前的区块清单(只含布局信息,不含文案)。请按风格意图重排区块顺序,并为每块挑选更贴合风格的变体。\n' +
    '只能动顺序与变体,绝不改动任何文案/图片(它们不在这里,也不要返回)。\n' +
    '<风格意图>\n' +
    style +
    '\n</风格意图>\n<当前区块>\n' +
    JSON.stringify(inventory) +
    '\n</当前区块>\n' +
    '返回 JSON:{"order":[按新顺序排列的原 i 数组],"variants":{"<i>":"该块的新变体id(必须在该块 options 内)"}}'
  );
}

// 把 LLM 的 restyle 结果落到原 blocks 上:只重排 + 换变体,props/id 原样保留。
// 防御:order 取合法去重排列、遗漏的原块补回(内容不丢);变体非白名单 → 保留原变体。
export function applyRestyle(blocks: BlockNode[], parsed: any): BlockNode[] {
  const n = blocks.length;
  const variantMap =
    parsed && typeof parsed.variants === 'object' && !Array.isArray(parsed.variants)
      ? (parsed.variants as Record<string, unknown>)
      : {};
  const rawOrder = Array.isArray(parsed?.order) ? parsed.order : [];
  const seen = new Set<number>();
  const order: number[] = [];
  for (const o of rawOrder) {
    const idx = typeof o === 'number' ? o : Number(o);
    if (Number.isInteger(idx) && idx >= 0 && idx < n && !seen.has(idx)) {
      seen.add(idx);
      order.push(idx);
    }
  }
  for (let i = 0; i < n; i++) if (!seen.has(i)) order.push(i); // 补回遗漏,绝不丢块
  return order.map((i) => {
    const b = blocks[i];
    const chosen = variantMap[String(i)];
    const next =
      typeof chosen === 'string' && isValidVariant(b.type, chosen) ? chosen : b.variant;
    return next
      ? { ...b, variant: next }
      : { id: b.id, type: b.type, props: b.props };
  });
}
