import { describe, it, expect } from "vitest";
import { resolveLayout, DEFAULT_LAYOUT } from "./layout";

// resolveLayout 严格按枚举校验 nav/hero/card,非法/缺失独立回退默认 —— 绝不把原始串注入
// class/DOM。保证即便部分非法也拿到完整合法布局。

describe("resolveLayout", () => {
  it("合法枚举原样返回", () => {
    expect(resolveLayout({ navLayout: "split", heroLayout: "card", cardLayout: "sharp" })).toEqual({
      nav: "split",
      hero: "card",
      card: "sharp",
    });
  });

  it("缺失 → 全默认", () => {
    expect(resolveLayout({})).toEqual(DEFAULT_LAYOUT);
    expect(resolveLayout(null)).toEqual(DEFAULT_LAYOUT);
    expect(resolveLayout(undefined)).toEqual(DEFAULT_LAYOUT);
  });

  it("非法值逐项独立回退，合法项保留", () => {
    const r = resolveLayout({ navLayout: "center", heroLayout: "evil; }", cardLayout: 123 as unknown as string });
    expect(r.nav).toBe("center"); // 合法保留
    expect(r.hero).toBe(DEFAULT_LAYOUT.hero); // 非法回退
    expect(r.card).toBe(DEFAULT_LAYOUT.card); // 非法回退
  });

  it("card hero 变体被识别(改版新增枚举不回退)", () => {
    expect(resolveLayout({ heroLayout: "card" }).hero).toBe("card");
  });
});
