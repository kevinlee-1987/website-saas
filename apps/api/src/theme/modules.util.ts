import type { ModuleId } from '../common/contract.types';

// 全部业务模块。缺省(旧模板无 modules 字段)时兜底全开,向后兼容。
export const ALL_MODULES: ModuleId[] = [
  'products',
  'quote',
  'priceTier',
  'customerGroup',
  'blog',
  'portfolio',
  'pages',
  'forms',
];

// 解析租户站点启用的模块白名单(单一数据源:ThemeService 与 ModuleGuard 共用)。
// 入参是 Site.modules 字段(租户级门控,见 schema.prisma)。语义:
//   - null / 非数组(缺失)→ 全开(向后兼容尚未回填的旧站点)。
//   - 是数组 → 按白名单过滤后原样返回,包括空数组 [](= 显式全部关闭,尊重意图,不兜底全开)。
// 注意:空数组的"全关"语义与前端 Sidebar/SiteShell 的 [] 处理一致;
// 绝不把库里的非法串透出(只回白名单内的 ModuleId)。
export function resolveModules(modules: unknown): ModuleId[] {
  if (!Array.isArray(modules)) return [...ALL_MODULES];
  return modules.filter((m): m is ModuleId => ALL_MODULES.includes(m as ModuleId));
}
