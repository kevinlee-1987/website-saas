// 区块注册表:复用 `contracts/blocks.contract.ts`,不再手抄。
//
// 历史原因(已消除):当初手抄是因为直接 import contracts 的 .ts 源码会把它拉进 nest build
// 的 rootDir,导致 dist 目录结构错位、start:prod 找不到入口。现在契约先编译到
// `contracts/dist`(与 packages/seo 同一套做法),import 编译产物就没有这个问题了。
//
// 手抄期间真实发生过漂移:契约的 logoWall 有 `heading` 字段而镜像没有,
// 而 sanitizeBlocks 按注册表白名单过滤 —— 后台能填的标题在保存时被静默丢弃。
// 注册表是区块系统的白名单唯一来源,必须与契约同源。
export type {
  BlockType,
  BlockFieldType,
  BlockFieldDef,
  BlockVariantDef,
  BlockDef,
  BlockNode,
} from '../../../../contracts/dist/blocks.contract';

export {
  BLOCK_REGISTRY,
  resolveVariant,
} from '../../../../contracts/dist/blocks.contract';

import { BLOCK_REGISTRY } from '../../../../contracts/dist/blocks.contract';

// ---- 以下是 API 内部派生的辅助函数,契约不需要暴露 ----

// 某 type 的合法变体 id 列表(restyle 取候选 / 校验白名单用)。未知 type → 空数组。
export function variantIdsForType(type: string): string[] {
  return BLOCK_REGISTRY.find((d) => d.type === type)?.variants.map((v) => v.id) ?? [];
}

// 给 LLM 的紧凑区块目录(派生自 BLOCK_REGISTRY = 白名单唯一来源):
//   type[变体id列表] {字段键, list字段[{子键}]}
// 让 LLM 知道能用哪些区块/变体/字段;它产出的 type/variant/props 仍逐一过 sanitizeBlocks,
// 这份目录只是"提示",不构成信任边界。generateSite 与 agent 设计工具共用。
export function blocksCatalogForPrompt(): string {
  return BLOCK_REGISTRY.map((def) => {
    const variants = def.variants.map((v) => v.id).join('|');
    const fields = def.fields
      .map((f) =>
        f.type === 'list'
          ? `${f.key}[{${(f.itemFields ?? []).map((x) => x.key).join(',')}}]`
          : f.key,
      )
      .join(', ');
    return `${def.type}${variants ? `[${variants}]` : ''} {${fields}}`;
  }).join('\n');
}
