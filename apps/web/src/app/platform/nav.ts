import type { PlatformRole } from "@/lib/api";

export interface PlatformNavItem {
  href: string;
  label: string;
  icon: string; // svg path key (shares the same draw style as admin nav)
  // Platform roles allowed to see this item. Omitted = all platform roles.
  roles?: PlatformRole[];
}

// Platform back-office sidebar. Role gating:
//   - 用户管理: all platform roles (incl. SALES) — matches backend GET /platform/tenants.
//   - 模板上下架 / 员工管理: SUPER_ADMIN only.
export const PLATFORM_NAV: PlatformNavItem[] = [
  { href: "/platform", label: "用户管理", icon: "tenants" },
  // 用量报表: SUPER_ADMIN + BILLING (收入/成本视角对账面角色开放, 不止超管)。
  { href: "/platform/ai-report", label: "用量报表", icon: "report", roles: ["SUPER_ADMIN", "BILLING"] },
  // 充值申请审批: SUPER_ADMIN / SALES / BILLING (镜像后端 GET /platform/topup-requests)。
  { href: "/platform/topup-requests", label: "充值申请", icon: "topup", roles: ["SUPER_ADMIN", "SALES", "BILLING"] },
  { href: "/platform/templates", label: "模板上下架", icon: "templates", roles: ["SUPER_ADMIN"] },
  { href: "/platform/staff", label: "员工管理", icon: "staff", roles: ["SUPER_ADMIN"] },
  { href: "/platform/ai-config", label: "API 配置", icon: "aiConfig", roles: ["SUPER_ADMIN"] },
];

// Filter the nav for a given platform role. A missing role (shouldn't happen on
// a platform session) sees only the unrestricted items.
export function navForRole(role: PlatformRole | null): PlatformNavItem[] {
  return PLATFORM_NAV.filter((item) => !item.roles || (role != null && item.roles.includes(role)));
}

export const PLATFORM_ICONS: Record<string, string> = {
  tenants:
    "M3 21V8l9-5 9 5v13M3 21h18M9 21v-6h6v6M7 11h.01M12 11h.01M17 11h.01",
  templates: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  staff: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  // bar chart — 用量/收入报表。
  report: "M3 3v18h18M7 16v-5M12 16V8M17 16v-9",
  // sliders / settings — represents provider key & model configuration.
  aiConfig:
    "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
  // wallet / topup — 充值申请审批。
  topup: "M3 7h18v12H3zM3 7l3-4h12l3 4M16 13h2",
};
