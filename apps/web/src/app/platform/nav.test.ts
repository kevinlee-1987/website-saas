import { describe, expect, it } from "vitest";
import { navForRole, PLATFORM_ICONS, PLATFORM_NAV } from "./nav";

describe("platform nav: 开通申请", () => {
  it("is visible to SALES, SUPER_ADMIN and BILLING", () => {
    for (const role of ["SALES", "SUPER_ADMIN", "BILLING"] as const) {
      expect(navForRole(role).some((i) => i.href === "/platform/applications" && i.label === "开通申请")).toBe(true);
    }
  });

  it("is hidden from SUPPORT", () => {
    expect(navForRole("SUPPORT").some((i) => i.href === "/platform/applications")).toBe(false);
  });

  it("sits before 充值申请 and has an icon", () => {
    const idx = PLATFORM_NAV.findIndex((i) => i.href === "/platform/applications");
    const topup = PLATFORM_NAV.findIndex((i) => i.href === "/platform/topup-requests");
    expect(idx).toBeGreaterThanOrEqual(0);
    expect(idx).toBe(topup - 1);
    expect(PLATFORM_ICONS[PLATFORM_NAV[idx].icon]).toBeTruthy();
  });
});
