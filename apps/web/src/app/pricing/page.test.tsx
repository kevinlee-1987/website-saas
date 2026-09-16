// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MANUAL_CREDIT_PACKAGES, SITE_PLANS, planMonthlyPriceUsdCents } from "@contracts/commercial-pricing";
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

  it("only shows USD amounts that exist in the pricing contracts", () => {
    const text = serverDocument().body.textContent ?? "";
    const allowed = new Set<number>([
      ...SITE_PLANS.flatMap((plan) => {
        const cents = planMonthlyPriceUsdCents(plan.key);
        return cents === null ? [] : [cents / 100];
      }),
      ...MANUAL_CREDIT_PACKAGES.map((pack) => pack.refPriceUsd),
    ]);
    const amounts = Array.from(text.matchAll(/\$([\d,]+)/g)).map((match) => Number(match[1].replace(/,/g, "")));
    expect(amounts.length).toBeGreaterThan(0);
    for (const amount of amounts) {
      expect(allowed.has(amount)).toBe(true);
    }
  });

  it("shows no RMB amount at all (client-facing pricing is USD)", () => {
    expect(serverDocument().body.textContent ?? "").not.toContain("¥");
  });

  it("quotes the professional tier at the internal settlement price", () => {
    const text = serverDocument().body.textContent ?? "";
    expect(text).toContain(`$${PLAN_CATALOG.pro.monthlyPriceCents! / 100}`);
  });

  it("states the manual-confirmation, no-card policy", () => {
    const text = serverDocument().body.textContent ?? "";
    expect(text).toContain("不绑卡");
    expect(text).toContain("不会自动扣款");
  });
});
