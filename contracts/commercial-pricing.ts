import type { TenantPlan } from './tenant.contract';
import { PLAN_CATALOG } from './plans';

/** AI 额度资源包参考价(人民币);实收以双方确认的报价为准。营销站与 /partners 共用同一份。 */
export const MANUAL_CREDIT_PACKAGES = [
  { id: 'starter', label: '入门包', credits: 5000, refPriceRmb: 99 },
  { id: 'pro', label: '专业包', credits: 20000, refPriceRmb: 349 },
  { id: 'scale', label: '规模包', credits: 100000, refPriceRmb: 1499 },
] as const;

// ---------- 对外套餐(营销站 /pricing 与 /signup 共用) ----------
// 定价档位(Kevin 2026-09-16 第二次拍板):四档 —— 体验 ¥0 / 入门 ¥19.9 / 专业 ¥39.9 / 企业 ¥99.9(每月)。
// **展示币种是人民币** —— 主要受众在中国地区,营销站一律标 ¥,不出现美元。
//
// 于是这里确实存在两个数字:内部结算的 `PLAN_CATALOG.monthlyPriceCents`(USD 分)与对外展示的
// `refPriceRmbMonthly`(¥/月)。不把人民币价写成"美元 × 汇率"自动算出来,是因为营销价要落在
// ¥19.9/¥39.9/¥99.9 这种心理价位上,而汇率换算给的是带零头的数 —— 自动取整规则解释不清,
// 不如把定价直接写明。代价用一条测试兜住:`apps/web/src/lib/marketing/site-plans.test.ts`
// 断言人民币价必须落在美元价按 CNY_PER_USD 换算的 ±5% 内,两个数字漂到不同量级会直接红。
// 汇率变动导致超出区间时,改 refPriceRmbMonthly(或调 CNY_PER_USD),不要去动内部结算口径。
//
// 人民币价是**带一位小数**的(19.9 而非 19),渲染与测试都不能假设整数 —— 只匹配 `¥\d+` 的正则
// 会把 ¥19.9 读成 19,看着像价格对不上。
//
// 数据库 / 邮件 / 申请单只存 plan key,不存价格,所以改价没有下游残留。

/** 对外人民币参考价与内部美元结算口径的换算基准;只用于一致性校验,不用于展示取值。 */
export const CNY_PER_USD = 7.1;

/** 内部结算月价(美元分);0 = 免费,null = 面议。接支付时用它,不用对外参考价。 */
export function planMonthlyPriceUsdCents(key: TenantPlan): number | null {
  return PLAN_CATALOG[key].monthlyPriceCents;
}

export interface SitePlanTier {
  key: TenantPlan;
  name: string;                 // 对外显示名
  tagline: string;              // 一句话定位
  refPriceRmbMonthly: number | null; // 对外展示的月参考价(¥);0 = 免费,null = 面议
  annualDiscount: number | null;     // 0.8 = 年付 8 折;null = 不展示(未敲定)
  highlights: string[];         // 卖点(只写已具备的能力)
  recommended?: boolean;
  cta: string;
}

export const SITE_PLANS: readonly SitePlanTier[] = [
  {
    key: 'free',
    name: '体验',
    tagline: '先把站做出来,看看 AI 整理得对不对。',
    refPriceRmbMonthly: 0,
    annualDiscount: null,
    highlights: ['1 个成员', '25 个产品、10 个页面、1 个表单', '开通即赠 1,000 AI 体验额度', '平台子域名访问,不支持自定义域名', '同样由服务人员开通'],
    cta: '免费申请开通',
  },
  {
    key: 'starter',
    name: '入门',
    tagline: '有了自己的域名,可以开始发给客户看。',
    refPriceRmbMonthly: 19.9,
    annualDiscount: null,
    highlights: ['3 个成员协作', '200 个产品、30 个页面、5 个表单', '1 个自定义域名 + HTTPS', '多语言 SEO 与站点地图', 'AI 额度按资源包购买'],
    cta: '申请开通入门版',
  },
  {
    key: 'pro',
    name: '专业',
    tagline: '正式对外接询盘的工厂站。',
    refPriceRmbMonthly: 39.9,
    annualDiscount: null,
    highlights: ['10 个成员协作', '1,000 个产品、100 个页面、20 个表单', '3 个自定义域名 + HTTPS', '前台 AI 客服问答', '搜索数据接入、自动选题写稿、掉量预警', 'AI 额度按资源包购买'],
    recommended: true,
    cta: '申请开通专业版',
  },
  {
    key: 'enterprise',
    name: '企业',
    tagline: '多站点、多品牌或渠道商白标。',
    refPriceRmbMonthly: 99.9,
    annualDiscount: null,
    highlights: ['专业版全部功能(含前台 AI 客服问答与增长自动化)', '成员、产品、页面、域名不限量', '专属服务人员与开通协助', '经销商后台与白标合作'],
    cta: '申请开通企业版',
  },
] as const;
