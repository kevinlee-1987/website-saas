import { describe, it, expect } from "vitest";
import { langParam } from "./list-meta";

// langParam 归一化 ?lang= 查询串:数组取首项,缺省 undefined。Next 的 searchParams 可能是
// string | string[](同名多值),此处保证下游拿到单值。
describe("langParam", () => {
  it("缺省 → undefined", () => {
    expect(langParam(undefined)).toBeUndefined();
    expect(langParam({})).toBeUndefined();
  });

  it("单值原样", () => {
    expect(langParam({ lang: "en" })).toBe("en");
  });

  it("数组取首项(同名多值 ?lang=en&lang=zh)", () => {
    expect(langParam({ lang: ["en", "zh"] })).toBe("en");
  });

  it("空数组 → undefined", () => {
    expect(langParam({ lang: [] })).toBeUndefined();
  });
});
