import { describe, expect, it } from "vitest";
import { SITE_PLANS, planMonthlyPriceUsdCents } from "@contracts/commercial-pricing";
import { PLAN_CATALOG } from "@contracts/plans";

// SITE_PLANS.highlights 是手写字符串,PLAN_CATALOG 是权益真值。
// 这条测试防止两边静默漂移:卖点里出现的成员/产品/页面/表单/域名数字必须与真值一致。
const n = (v: number) => v.toLocaleString("en-US");

describe("SITE_PLANS 与 PLAN_CATALOG 一致", () => {
  it("每个对外档位都对应一个真实套餐 key", () => {
    for (const plan of SITE_PLANS) expect(PLAN_CATALOG[plan.key]).toBeTruthy();
  });

  it("有限额的档位,卖点里的数字与权益真值一致", () => {
    for (const plan of SITE_PLANS) {
      const e = PLAN_CATALOG[plan.key].entitlements;
      const text = plan.highlights.join("\n");
      if (e.members > 0) expect(text).toContain(`${n(e.members)} 个成员`);
      if (e.products > 0) expect(text).toContain(`${n(e.products)} 个产品`);
      if (e.pages > 0) expect(text).toContain(`${n(e.pages)} 个页面`);
      if (e.forms > 0) expect(text).toContain(`${n(e.forms)} 个表单`);
      if (e.customDomains > 0) expect(text).toContain(`${n(e.customDomains)} 个自定义域名`);
      if (e.customDomains === 0) expect(text).toMatch(/不支持自定义域名/);
      if (e.publicAi) expect(text).toMatch(/AI 客服/);
    }
  });

  it("卖点里不出现价格数字(月价只从 PLAN_CATALOG 读)", () => {
    for (const plan of SITE_PLANS) {
      expect(plan.highlights.join(" ")).not.toMatch(/[¥$]\s?\d/);
    }
  });

  it("对外月价与内部结算口径是同一个数", () => {
    for (const plan of SITE_PLANS) {
      expect(planMonthlyPriceUsdCents(plan.key)).toBe(PLAN_CATALOG[plan.key].monthlyPriceCents);
    }
    // 专业版 = USD 99/月(Kevin 2026-09-16 敲定)。
    expect(planMonthlyPriceUsdCents("pro")).toBe(9900);
  });
});
