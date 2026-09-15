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
  { href: "/platform/resellers", label: "经销商", icon: "resellers" },
  { href: "/platform/subscriptions", label: "订阅与权益", icon: "subscriptions", roles: ["SUPER_ADMIN", "BILLING", "SUPPORT", "SALES"] },
  // 用量报表: SUPER_ADMIN + BILLING (收入/成本视角对账面角色开放, 不止超管)。
  { href: "/platform/ai-report", label: "用量报表", icon: "report", roles: ["SUPER_ADMIN", "BILLING"] },
  // 开通申请(引导注册)审批: SUPER_ADMIN / SALES / BILLING (镜像后端 GET /platform/signup-applications)。
  { href: "/platform/applications", label: "开通申请", icon: "signup", roles: ["SUPER_ADMIN", "SALES", "BILLING"] },
  // 充值申请审批: SUPER_ADMIN / SALES / BILLING (镜像后端 GET /platform/topup-requests)。
  { href: "/platform/topup-requests", label: "充值申请", icon: "topup", roles: ["SUPER_ADMIN", "SALES", "BILLING"] },
  { href: "/platform/templates", label: "模板上下架", icon: "templates", roles: ["SUPER_ADMIN"] },
  // 可复用自定义模板库(仿站量产):建一份 assign 多租户。SUPER_ADMIN only。
  { href: "/platform/custom-templates", label: "自定义模板", icon: "customTpl", roles: ["SUPER_ADMIN"] },
  { href: "/platform/staff", label: "员工管理", icon: "staff", roles: ["SUPER_ADMIN"] },
  { href: "/platform/ai-config", label: "API 配置", icon: "aiConfig", roles: ["SUPER_ADMIN"] },
  // Search Console 账号池:单个 Google 账号最多绑 1000 个站点,租户上千要分片。
  { href: "/platform/gsc-accounts", label: "搜索账号池", icon: "gscPool", roles: ["SUPER_ADMIN"] },
  { href: "/platform/security", label: "账号安全", icon: "security" },
  { href: "/platform/audit", label: "审计日志", icon: "audit", roles: ["SUPER_ADMIN", "SUPPORT"] },
  { href: "/platform/jobs", label: "后台任务", icon: "jobs", roles: ["SUPER_ADMIN"] },
];

// Filter the nav for a given platform role. A missing role (shouldn't happen on
// a platform session) sees only the unrestricted items.
export function navForRole(role: PlatformRole | null): PlatformNavItem[] {
  return PLATFORM_NAV.filter((item) => !item.roles || (role != null && item.roles.includes(role)));
}

export const PLATFORM_ICONS: Record<string, string> = {
  tenants:
    "M3 21V8l9-5 9 5v13M3 21h18M9 21v-6h6v6M7 11h.01M12 11h.01M17 11h.01",
  resellers:
    "M4 20V10l8-6 8 6v10M4 20h16M8 20v-5h8v5M8 11h.01M12 11h.01M16 11h.01",
  subscriptions: "M4 5h16v14H4zM4 9h16M8 15h3M15 15h1",
  templates: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  staff: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  // bar chart — 用量/收入报表。
  report: "M3 3v18h18M7 16v-5M12 16V8M17 16v-9",
  // sliders / settings — represents provider key & model configuration.
  aiConfig:
    "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
  // stacked layers — Search Console 账号分片池。
  gscPool: "M12 2 2 7l10 5 10-5zM2 12l10 5 10-5M2 17l10 5 10-5",
  // user-plus — 开通申请(引导注册)审批。
  signup: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M22 11h-6",
  // wallet / topup — 充值申请审批。
  topup: "M3 7h18v12H3zM3 7l3-4h12l3 4M16 13h2",
  // code brackets — 可复用自定义 HTML 模板库。
  customTpl: "M8 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3M10 9l-2 3 2 3M14 9l2 3-2 3",
  security: "M12 3l8 4v5c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V7zM9 12l2 2 4-5",
  audit: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h4",
  jobs: "M4 7h16M4 12h16M4 17h16M7 5v4M12 10v4M17 15v4",
};
