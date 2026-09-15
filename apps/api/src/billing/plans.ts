// 套餐目录已搬到 contracts/plans.ts(web 定价页也要读同一份权益数字)。这里只做再导出,
// 保住全仓既有 import 路径。新增/修改套餐一律改 contracts。
export type { PlanDefinition } from '../../../../contracts/dist/plans';
export { PLAN_CATALOG, isTenantPlan, entitlementSnapshot } from '../../../../contracts/dist/plans';
