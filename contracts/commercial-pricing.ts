/** 官网与人工充值申请共用的参考价；实收以双方确认的报价为准。 */
export const MANUAL_CREDIT_PACKAGES = [
  { id: 'starter', label: '入门包', credits: 5000, refPriceRmb: 99 },
  { id: 'pro', label: '专业包', credits: 20000, refPriceRmb: 349 },
  { id: 'scale', label: '规模包', credits: 100000, refPriceRmb: 1499 },
] as const;
