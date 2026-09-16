import { describe, expect, it } from "vitest";
import { CNY_PER_USD, SITE_PLANS, planMonthlyPriceUsdCents } from "@contracts/commercial-pricing";
import { PLAN_CATALOG } from "@contracts/plans";

// SITE_PLANS.highlights 是手写字符串,PLAN_CATALOG 是权益真值。
// 这条测试防止两边静默漂移:卖点里出现的成员/产品/页面/表单/域名数字必须与真值一致。
const n = (v: number) => v.toLocaleString("en-US");

describe("SITE_PLANS 与 PLAN_CATALOG 一致", () => {
  it("每个对外档位都对应一个真实套餐 key", () => {
    for (const plan of SITE_PLANS) expect(PLAN_CATALOG[plan.key]).toBeTruthy();
  });

  // 加了档位却忘了挂到营销站,页面会静默少一张卡;反过来同理。
  it("每个真实套餐 key 都有对外档位", () => {
    expect(SITE_PLANS.map((p) => p.key).sort()).toEqual(Object.keys(PLAN_CATALOG).sort());
  });

  // 档位必须是单调递增的阶梯,否则"升级"没有意义(限额 -1 = 不限,排在最后)。
  it("限额随档位单调不降", () => {
    const rank = (v: number) => (v === -1 ? Number.POSITIVE_INFINITY : v);
    const keys = ["members", "customDomains", "products", "pages", "forms"] as const;
    for (const key of keys) {
      const values = SITE_PLANS.map((p) => rank(PLAN_CATALOG[p.key].entitlements[key]));
      for (let i = 1; i < values.length; i += 1) {
        expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
      }
    }
  });

  it("有限额的档位，卖点里的数字与权益真值一致", () => {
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

  // 展示币种是人民币,内部结算口径是美元,所以这里确实有两个数字。
  // 这条测试是它们之间的唯一约束:人民币价必须落在美元价按 CNY_PER_USD 换算的 ±5% 内。
  // 谁单独改了其中一个(比如对外降价却没动结算口径),这里会直接红。
  it("对外人民币价与内部美元结算口径量级一致", () => {
    for (const plan of SITE_PLANS) {
      const usdCents = planMonthlyPriceUsdCents(plan.key);
      const rmb = plan.refPriceRmbMonthly;
      // 面议档两边都必须是"没有价格",不能一边有数一边面议。
      if (usdCents === null || rmb === null) {
        expect(usdCents === null && rmb === null).toBe(true);
        continue;
      }
      if (usdCents === 0) {
        expect(rmb).toBe(0);
        continue;
      }
      const expected = (usdCents / 100) * CNY_PER_USD;
      expect(Math.abs(rmb - expected) / expected).toBeLessThan(0.05);
    }
    // 四档对外月价(Kevin 2026-09-16 第二次拍板):0 / 19.9 / 39.9 / 99.9。
    // 写死在这里是为了"改价必须是一次有意识的改动" —— 顺手动 SITE_PLANS 会直接红。
    const rmbByKey = Object.fromEntries(SITE_PLANS.map((p) => [p.key, p.refPriceRmbMonthly]));
    expect(rmbByKey).toEqual({ free: 0, starter: 19.9, pro: 39.9, enterprise: 99.9 });
  });
});
