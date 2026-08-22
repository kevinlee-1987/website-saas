import type { TenantRole, ModuleId } from "@/lib/api";

export interface NavSubItem {
  href: string;
  label: string;
}

export interface NavItem {
  href: string;
  label: string;
  icon: string; // simple svg path key
  // role gate: which roles may see this item. Batch one only enables a subset.
  minRoles: TenantRole[];
  enabled: boolean; // false -> rendered as disabled placeholder
  // 可选二级菜单(产品/文章):展开后跳到各子页面。
  children?: NavSubItem[];
  // 行业模板模块门控:有值时,仅当前 Site 的 modules 含它才显示;无值=恒显(媒体/SEO/AI/站点/成员)。
  module?: ModuleId;
}

const ALL: TenantRole[] = ["OWNER", "ADMIN", "EDITOR", "VIEWER"];
const MANAGE: TenantRole[] = ["OWNER", "ADMIN"];
const EDIT: TenantRole[] = ["OWNER", "ADMIN", "EDITOR"];

export interface NavGroup {
  title: string; // 分组小标题(顶层「仪表盘」用空标题表示不带标题的独立项)
  items: NavItem[];
}

// 分组侧栏。顶部「仪表盘」独立(无标题),其余按内容/外观/商务/AI/设置归类。
// 角色门控 / 路由 / 图标保持不变,仅做视觉分组。
export const NAV_GROUPS: NavGroup[] = [
  {
    title: "",
    items: [{ href: "/admin", label: "仪表盘", icon: "grid", minRoles: ALL, enabled: true }],
  },
  {
    // 增长单独成组,且排在内容之前。
    //
    // 这四项原本塞在「内容」里,那组一下变成 11 项,而且语义不搭 ——
    // 内容是"改网站上的东西",增长是"看效果、让它自己干活",
    // 老板的心智模型里这是两件事。
    // 排在前面是因为改版之后它才是他每天该看的那一屏。
    title: "增长",
    items: [
      // 都不做 module 门控:任何站点都关心搜索表现和异常,与开了哪些业务模块无关。
      // 都放 VIEWER:老板常给业务员开只读账号看数据(后端同口径)。
      { href: "/admin/insights", label: "搜索数据", icon: "chart", minRoles: ALL, enabled: true },
      { href: "/admin/content-automation", label: "自动写文章", icon: "robot", minRoles: ALL, enabled: true },
      { href: "/admin/monitor", label: "网站体检", icon: "pulse", minRoles: ALL, enabled: true },
      { href: "/admin/aeo", label: "AI 搜索", icon: "sparkles", minRoles: ALL, enabled: true },
    ],
  },
  {
    title: "内容",
    items: [
      {
        href: "/admin/products",
        label: "产品",
        icon: "box",
        minRoles: EDIT,
        enabled: true,
        module: "products",
        children: [
          { href: "/admin/products/new", label: "发布新产品" },
          { href: "/admin/products", label: "产品管理" },
          { href: "/admin/products/brands", label: "品牌" },
          { href: "/admin/products/categories", label: "分类" },
        ],
      },
      {
        href: "/admin/posts",
        label: "文章",
        icon: "doc",
        minRoles: EDIT,
        enabled: true,
        module: "blog",
        children: [
          { href: "/admin/posts/new", label: "文章发布" },
          { href: "/admin/posts", label: "文章管理" },
          { href: "/admin/posts/categories", label: "分类管理" },
        ],
      },
      { href: "/admin/portfolio", label: "案例", icon: "case", minRoles: EDIT, enabled: true, module: "portfolio" },
      { href: "/admin/pages", label: "页面", icon: "page", minRoles: EDIT, enabled: true, module: "pages" },
      { href: "/admin/forms", label: "表单", icon: "form", minRoles: EDIT, enabled: true, module: "forms" },
      { href: "/admin/media", label: "媒体库", icon: "image", minRoles: EDIT, enabled: true },
      { href: "/admin/seo", label: "搜索优化", icon: "search", minRoles: EDIT, enabled: true },
      // 搜索数据不做 module 门控:任何站点发布后都会产生搜索表现,和开了哪些模块无关。
      // VIEWER 也能看——老板常给业务员开只读账号,数据本身没有改动风险。
    ],
  },
  {
    title: "外观",
    items: [
      { href: "/admin/site", label: "站点 & 主题", icon: "palette", minRoles: MANAGE, enabled: true },
      { href: "/admin/domains", label: "域名", icon: "globe", minRoles: MANAGE, enabled: true },
    ],
  },
  {
    title: "商务",
    items: [
      // 线索横跨 forms/quote 两个模块,任一开启都会产生线索 → 不做 module 门控。
      { href: "/admin/leads", label: "线索", icon: "leads", minRoles: MANAGE, enabled: true },
      { href: "/admin/quotes", label: "询价订单", icon: "invoice", minRoles: MANAGE, enabled: true, module: "quote" },
      { href: "/admin/customer-groups", label: "客户分组", icon: "tag", minRoles: MANAGE, enabled: true, module: "customerGroup" },
      { href: "/admin/customers", label: "买家账号", icon: "buyer", minRoles: MANAGE, enabled: true, module: "customerGroup" },
      { href: "/admin/price-tiers", label: "阶梯价目表", icon: "tiers", minRoles: MANAGE, enabled: true, module: "priceTier" },
    ],
  },
  {
    title: "AI",
    items: [
      { href: "/admin/ai-generate", label: "AI 建站向导", icon: "wand", minRoles: MANAGE, enabled: true },
      { href: "/admin/ai-agent", label: "AI 助手", icon: "spark", minRoles: MANAGE, enabled: true },
      { href: "/admin/ai-credits", label: "AI 额度", icon: "credits", minRoles: EDIT, enabled: true },
    ],
  },
  {
    title: "设置",
    items: [
      { href: "/admin/billing", label: "套餐与权益", icon: "billing", minRoles: ["OWNER"], enabled: true },
      { href: "/admin/members", label: "成员", icon: "users", minRoles: ["OWNER"], enabled: true },
      { href: "/admin/security", label: "账号安全", icon: "security", minRoles: ALL, enabled: true },
      { href: "/admin/audit", label: "审计日志", icon: "audit", minRoles: MANAGE, enabled: true },
    ],
  },
];

// 扁平列表(供布局做标题匹配等)。由分组派生,单一数据源。
// Sidebar matrix. Role gates align with admin-feature-matrix:
//   products / posts / media / seo -> EDITOR+ ; quotes/orders -> ADMIN+.
export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export const ICONS: Record<string, string> = {
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  palette:
    "M12 22a10 10 0 1 1 0-20 8 8 0 0 1 0 16h-1.5a1.5 1.5 0 0 0-1 2.6A1 1 0 0 1 12 22z",
  doc: "M14 3v5h5M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z",
  box: "M21 8l-9-5-9 5 9 5 9-5zM3 8v8l9 5 9-5V8M12 13v8",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  // chart — 搜索表现趋势。
  chart: "M3 3v18h18M7 15l3-4 3 3 5-7",
  // robot — 内容自动化(站点自己写文章)。
  robot: "M12 2v3M7 8h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM9 13h.01M15 13h.01M9 17h6",
  // pulse — 网站体检(异常预警)。
  pulse: "M3 12h4l2-7 4 14 2-7h6",
  // sparkles — AI 引擎收录。
  sparkles: "M9 3l1.6 4.4L15 9l-4.4 1.6L9 15l-1.6-4.4L3 9l4.4-1.6zM17 13l.9 2.6L20.5 16.5l-2.6.9L17 20l-.9-2.6L13.5 16.5l2.6-.9z",
  image: "M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6",
  invoice: "M6 2h9l5 5v15H6zM15 2v5h5M9 13h6M9 17h6M9 9h2",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13A4 4 0 0 1 16 11",
  security: "M12 3l8 4v5c0 5-3.4 8.6-8 10-4.6-1.4-8-5-8-10V7zM9 12l2 2 4-5",
  audit: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h4",
  billing: "M4 5h16v14H4zM4 9h16M8 15h3M15 15h1",
  globe: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z",
  page: "M4 3h11l5 5v13H4zM15 3v5h5M8 13h8M8 17h8",
  form: "M5 3h14v18H5zM9 8h6M9 12h6M9 16h3",
  // coins / credits — AI 额度计量。
  credits: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 6v12M15 9.5a3 3 0 0 0-3-1.5c-1.7 0-3 .9-3 2s1.3 2 3 2 3 .9 3 2-1.3 2-3 2a3 3 0 0 1-3-1.5",
  // spark — AI 助手(对话式后台操作)。
  spark: "M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8zM19 14l.9 2.6L22 17.5l-2.1.9L19 21l-.9-2.6L16 17.5l2.1-.9z",
  // wand — AI 建站向导(整站生成)。
  wand: "M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8l1.4 1.4M17.8 6.2l1.4-1.4M3 21l9-9M12.2 6.2l-1.4-1.4",
  // tag — 客户分组。
  tag: "M20.59 13.41 13.42 20.6a2 2 0 0 1-2.83 0l-7-7A2 2 0 0 1 3 12.17V5a2 2 0 0 1 2-2h7.17a2 2 0 0 1 1.41.59l7 7a2 2 0 0 1 0 2.82zM7.5 7.5h.01",
  // buyer — 买家账号。
  buyer: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v6M22 11h-6",
  // tiers — 阶梯价目表。
  tiers: "M3 17h4v4H3zM10 11h4v10h-4zM17 5h4v16h-4z",
  // case — 案例/工程业绩(portfolio)。
  case: "M4 7h16v13H4zM9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M4 12h16",
  // leads — 线索漏斗(CRM)。
  leads: "M3 4h18l-7 8v7l-4 2v-9z",
};
