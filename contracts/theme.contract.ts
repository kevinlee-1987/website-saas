// contracts/theme.contract.ts
// 归属实现: Sub-agent A | 消费方: Sub-agent C (前端渲染), 平台后台
// Phase 0 冻结。

// ---------- 平台级模板 (跨租户蓝本) ----------
// 行业/用途分类(画廊按此分组筛选)。corporate=官网,dtc=面向消费者展示(电商功能后期)。
export type TemplateCategory =
  | 'b2b'
  | 'dtc'
  | 'blog'
  | 'corporate'
  | 'landing'
  | 'shop';      // 旧值保留兼容

export interface TemplateDto {
  id: string;
  key: string;            // "b2b-classic" / "shop-modern"
  name: string;
  category: TemplateCategory;
  schemaJson: ThemeTokenSchema;  // 可配置项 schema,供后台动态生成表单
  previewUrl?: string;
  isPublished: boolean;
}

export interface UpdateTemplatePublishDto {
  isPublished: boolean;   // 平台方上下架
}

// ---------- 主题 token schema (描述某模板可配什么) ----------
// ---------- 行业模板 v2:模块门控 + 皮肤 ----------
// 模块闭合枚举:决定该模板(行业蓝图)开放哪些业务能力。
// media/seo/ai/site&theme/members 恒开,不在枚举内;购物车/支付/评价不在内(商城搁置)。
export type ModuleId =
  | 'products'
  | 'quote'
  | 'priceTier'
  | 'customerGroup'
  | 'blog'
  | 'portfolio'
  | 'pages'
  | 'forms';

// 风格皮肤 id(完整设计语言;数据见后端 SKINS 库)。
export type SkinId =
  | 'pro-blue'
  | 'mono-ink'
  | 'corp-calm'
  | 'warm-trust'
  | 'tech-dark'
  | 'bold-studio';

export interface ThemeTokenSchema {
  colors: { key: string; label: string; default: string }[];
  fonts: { key: string; label: string; options: string[] }[];
  radius?: { key: string; label: string; default: number }[];
  assets?: { key: string; label: string; type: 'image' }[]; // 指向 MediaAsset
  layout?: LayoutVariant;   // 该模板默认的布局变体(选模板时写入主题 tokens)
  // v2 行业蓝图:模块门控 + 推荐皮肤。运行时(后台 nav / 公开站点)按 modules 显隐能力。
  modules?: ModuleId[];     // 缺省 = 全开(向后兼容旧模板)
  defaultSkin?: SkinId;     // 推荐皮肤
}

// ---------- 主题控制台:全局设计 token(租户可调,超出配色)----------
// 安全:这些 token 经 API sanitizeTokens(值安全)后,由 web tokensToCssVars **按下列枚举/范围严格映射**
// 成固定 CSS 值(字体→固定字体栈、档位→固定倍率、圆角→钳制数值);非法值丢弃。绝不把原始串写进 CSS。
// ThemeConfig.tokens 里除 primary/bg 外可含下列键:
export type FontId =                 // 字体族(枚举;web 映射到固定字体栈 + next/font 加载)
  | 'jakarta' | 'inter' | 'sora' | 'poppins' | 'playfair' | 'lora' | 'archivo';
export type TypeScaleId = 'compact' | 'normal' | 'relaxed';  // 字号/排版比例
export type SpacingId   = 'tight' | 'cozy' | 'roomy';         // 间距/留白密度
// radius: 数字,web 钳制到 [0,28]
export interface ThemeConsoleTokens {
  primary?: string;     // hex(已有)
  bg?: string;          // hex(已有)
  fontHead?: FontId;    // 标题字体
  fontBody?: FontId;    // 正文字体
  typeScale?: TypeScaleId;
  spacing?: SpacingId;
  radius?: number;      // 卡片/按钮圆角基准(px,0-28)
  navLayout?: NavLayout;
  heroLayout?: HeroLayout;
  cardLayout?: CardLayout;
}
// ---------- 布局变体(让模板"结构"也不同,不只换色)----------
// 这些是枚举型结构 token,存进 ThemeConfig.tokens(随选模板写入),由 SiteShell / BlockRenderer
// 按值切换 DOM 排布(非纯 CSS 变量)。web 侧严格按枚举校验,非法回退默认。
export type NavLayout = 'left' | 'center' | 'split';        // 头部:logo+导航左 / 导航居中 / 导航靠右
export type HeroLayout = 'centered' | 'split' | 'fullbleed' | 'minimal' | 'card'; // 首屏:居中 / 左右分栏 / 全幅图叠加 / 极简左对齐 / 卡片式
export type CardLayout = 'soft' | 'bordered' | 'sharp';     // 卡片/区块:柔和阴影 / 描边扁平 / 直角编辑感
export interface LayoutVariant {
  nav?: NavLayout;
  hero?: HeroLayout;
  card?: CardLayout;
}
export const DEFAULT_LAYOUT: Required<LayoutVariant> = { nav: 'split', hero: 'centered', card: 'soft' };
export const LAYOUT_LABELS = {
  nav: { left: '导航靠左', center: '导航居中', split: '导航靠右' },
  hero: { centered: '居中首屏', split: '左右分栏', fullbleed: '全幅图叠加', minimal: '极简左对齐', card: '卡片式首屏' },
  card: { soft: '柔和阴影', bordered: '描边扁平', sharp: '直角编辑感' },
} as const;

export const THEME_FONT_OPTIONS: { id: FontId; label: string }[] = [
  { id: 'jakarta', label: 'Plus Jakarta Sans(无衬线·现代)' },
  { id: 'inter', label: 'Inter(无衬线·中性)' },
  { id: 'sora', label: 'Sora(无衬线·几何科技)' },
  { id: 'poppins', label: 'Poppins(无衬线·圆润)' },
  { id: 'playfair', label: 'Playfair Display(衬线·高对比)' },
  { id: 'lora', label: 'Lora(衬线·人文)' },
  { id: 'archivo', label: 'Archivo(无衬线·超粗)' },
];

// ---------- 租户级主题配置 (换肤实例) ----------
export interface ThemeConfigDto {
  id: string;
  name: string;
  templateKey: string;
  tokens: Record<string, string | number>;  // 实际取值
  assets?: Record<string, string>;           // mediaAssetId 映射
  version: number;
  isDefault: boolean;
}

export interface UpsertThemeConfigDto {
  name: string;
  templateKey: string;
  tokens: Record<string, string | number>;
  assets?: Record<string, string>;
  setDefault?: boolean;
}

// ---------- 站点 ----------
export interface SiteDto {
  id: string;
  name: string;
  publicAiEnabled?: boolean;
  publicAiDailyRequestLimit?: number;
  primaryDomain?: string;
  templateId: string;
  activeThemeId?: string;
  defaultLocale?: string;   // 默认语言(空=zh)
  locales?: string[];       // 启用语言列表(含默认),如 ["zh","en"]
  headerNav?: NavItem[];    // 头部导航
  footerNav?: NavItem[];    // 底部导航
  modules?: ModuleId[];     // 该站点(按所属模板)开放的业务模块;后台 nav / 公开站点据此门控
}

export interface NavItem {
  label: string;
  url: string;              // 站内相对(/about)或外链(https://)
  children?: NavItem[];     // 二级子菜单(仅支持一级嵌套;孙级被忽略)
}

export interface UpdateSiteDto {
  publicAiEnabled?: boolean;
  publicAiDailyRequestLimit?: number;
  name?: string;
  primaryDomain?: string;
  templateId?: string;
  activeThemeId?: string;   // 切换启用主题
  defaultLocale?: string;
  locales?: string[];
  headerNav?: NavItem[];
  footerNav?: NavItem[];
}

// ---------- 前端渲染用:站点运行时配置 (C 拉这个换肤) ----------
export interface SiteRuntimeConfig {
  site: SiteDto;
  template: Pick<TemplateDto, 'key' | 'category'>;
  theme: { tokens: Record<string, string | number>; assets: Record<string, string> };
  /**
   * Search Console 站点所有权验证令牌(增长第一期)。
   * 前台需把它渲染成 <meta name="google-site-verification" content="..."> ——
   * Google 抓到这个标签才认可平台对该站点的所有权,老板因此无需任何操作。
   * 未接入时为空。
   */
  siteVerification?: string;
}

// ---------- 路由约定 ----------
//   平台: GET /platform/templates  | PATCH /platform/templates/:id/publish
//   租户: GET /admin/site | PATCH /admin/site
//         GET /admin/themes | POST /admin/themes | PATCH /admin/themes/:id
//   渲染: GET /site/runtime-config   (按子域名,公开,供前端 SSR/ISR)
//
// 安全 (交给 Code Reviewer 重点审):
//   tokens/assets 是用户可控 JSON,渲染前必须白名单校验,防 CSS 注入/XSS/原型污染。
