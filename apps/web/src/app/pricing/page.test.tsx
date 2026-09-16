// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MANUAL_CREDIT_PACKAGES, SITE_PLANS } from "@contracts/commercial-pricing";
import { PLAN_CATALOG } from "@contracts/plans";
import PricingPage from "./page";

function serverDocument(): Document {
  return new DOMParser().parseFromString(renderToStaticMarkup(<PricingPage />), "text/html");
}

describe("marketing pricing page", () => {
  it("renders every plan tier by name", () => {
    const text = serverDocument().body.textContent ?? "";
    for (const plan of SITE_PLANS) {
      expect(text).toContain(plan.name);
    }
  });

  it("marks exactly one recommended plan", () => {
    const html = renderToStaticMarkup(<PricingPage />);
    expect(html.match(/最受欢迎/g)).toHaveLength(1);
  });

  it("links the pro plan into signup with its plan key", () => {
    expect(serverDocument().querySelector("a[href='/signup?plan=pro']")).toBeTruthy();
  });

  it("takes comparison numbers from PLAN_CATALOG", () => {
    const document = serverDocument();
    const productsRow = Array.from(document.querySelectorAll("tbody tr")).find((row) =>
      row.querySelector("th")?.textContent?.includes("产品数"),
    );
    expect(productsRow).toBeTruthy();
    expect(productsRow?.textContent).toContain(PLAN_CATALOG.pro.entitlements.products.toLocaleString("en-US"));
    expect(productsRow?.textContent).toContain("不限");
  });

  it("only shows RMB amounts that exist in the pricing contracts", () => {
    const text = serverDocument().body.textContent ?? "";
    const allowed = new Set<number>([
      ...SITE_PLANS.flatMap((plan) => (plan.refPriceRmbMonthly === null ? [] : [plan.refPriceRmbMonthly])),
      ...MANUAL_CREDIT_PACKAGES.map((pack) => pack.refPriceRmb),
    ]);
    // 参考价带一位小数(¥19.9),正则必须吃掉小数部分 —— 只匹配整数会把 19.9 读成 19,
    // 然后拿 19 去比对 allowed 里的 19.9,报出一个根本不存在的"页面上有未授权价格"。
    const amounts = Array.from(text.matchAll(/¥([\d,]+(?:\.\d+)?)/g)).map((match) =>
      Number(match[1].replace(/,/g, "")),
    );
    expect(amounts.length).toBeGreaterThan(0);
    for (const amount of amounts) {
      expect(allowed.has(amount)).toBe(true);
    }
  });

  // 主要受众在中国地区:营销站一律标人民币,不出现美元(美元只是内部结算口径)。
  it("shows no USD amount at all (the audience is in China)", () => {
    expect(serverDocument().body.textContent ?? "").not.toMatch(/\$\s?\d/);
  });

  it("states the manual-confirmation, no-card policy", () => {
    const text = serverDocument().body.textContent ?? "";
    expect(text).toContain("不绑卡");
    expect(text).toContain("不会自动扣款");
  });
});
