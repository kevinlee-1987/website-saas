import type { TenantPlan } from './tenant.contract';
import { PLAN_CATALOG } from './plans';

/**
 * AI 额度资源包参考价；实收以双方确认的报价为准。
 * 人民币面向国内渠道(/partners),美元面向终端客户(/pricing,与套餐同币种)。
 * 美元值按 ¥ ≈ $ 7.1 换算后取整,不是另一套定价。
 */
export const MANUAL_CREDIT_PACKAGES = [
  { id: 'starter', label: '入门包', credits: 5000, refPriceRmb: 99, refPriceUsd: 14 },
  { id: 'pro', label: '专业包', credits: 20000, refPriceRmb: 349, refPriceUsd: 49 },
  { id: 'scale', label: '规模包', credits: 100000, refPriceRmb: 1499, refPriceUsd: 209 },
] as const;

// ---------- 对外套餐(营销站 /pricing 与 /signup 共用) ----------
// 定价已敲定(Kevin 2026-09-16):专业版 USD 99/月,与内部结算口径同一个数。
// **对外月价不在这里存第二份** —— 一律从 plans.ts 的 PLAN_CATALOG[key].monthlyPriceCents 读
// (见下方 planMonthlyPriceUsdCents),所以改价只改 PLAN_CATALOG 一处,结构上不可能出现两套价。
// 数据库 / 邮件 / 申请单只存 plan key,不存价格,改价没有下游残留。

/** 对外展示的月价(美元分);0 = 免费,null = 面议。唯一来源是 PLAN_CATALOG。 */
export function planMonthlyPriceUsdCents(key: TenantPlan): number | null {
  return PLAN_CATALOG[key].monthlyPriceCents;
}

export interface SitePlanTier {
  key: TenantPlan;
  name: string;                 // 对外显示名
  tagline: string;              // 一句话定位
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
    annualDiscount: null,
    highlights: ['1 个成员', '25 个产品、10 个页面、1 个表单', '开通即赠 1,000 AI 体验额度', '平台子域名访问,不支持自定义域名', '同样由服务人员开通'],
    cta: '免费申请开通',
  },
  {
    key: 'pro',
    name: '专业',
    tagline: '正式对外接询盘的工厂站。',
    annualDiscount: null,
    highlights: ['10 个成员协作', '1,000 个产品、100 个页面、20 个表单', '3 个自定义域名 + HTTPS', '前台 AI 客服问答', '搜索数据接入、自动选题写稿、掉量预警', 'AI 额度按资源包购买'],
    recommended: true,
    cta: '申请开通专业版',
  },
  {
    key: 'enterprise',
    name: '企业',
    tagline: '多站点、多品牌或渠道商白标。',
    annualDiscount: null,
    highlights: ['专业版全部功能(含前台 AI 客服问答与增长自动化)', '成员、产品、页面、域名不限量', '专属服务人员与开通协助', '经销商后台与白标合作', '按需求报价'],
    cta: '联系我们',
  },
] as const;
