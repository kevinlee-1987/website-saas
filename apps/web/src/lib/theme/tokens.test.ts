import { describe, it, expect } from "vitest";
import { tokensToCssVars, DEFAULT_TOKENS } from "./tokens";

// tokensToCssVars 是租户主题 token → CSS 变量的**白名单咽喉点**:租户 token 为用户可控 JSON,
// 任何原始串绝不能写进 CSS 变量(否则 CSS 注入 / XSS)。这些用例锁死安全不变量:非法值一律丢弃
// 回退默认,输出只含闭合枚举/夹取后的固定值,绝不含攻击者原文。

const COBALT_CHANNELS = "42 79 221"; // #2A4FDD

describe("tokensToCssVars — 颜色白名单", () => {
  it("合法 hex → RGB 通道", () => {
    const out = tokensToCssVars({ primary: "#ff0000", bg: "#000000" });
    expect(out["--brand"]).toBe("255 0 0");
    expect(out["--tenant-bg"]).toBe("0 0 0");
  });

  it("3 位 hex 扩展为 6 位通道", () => {
    const out = tokensToCssVars({ primary: "#f00" });
    expect(out["--brand"]).toBe("255 0 0");
  });

  it("非 hex 的恶意串 → 丢弃并回退默认,绝不写入原文", () => {
    const evil = "red; } body { display:none } .x{color:red";
    const out = tokensToCssVars({ primary: evil, bg: "javascript:alert(1)" });
    // 回退到默认 cobalt,而非注入原文
    expect(out["--brand"]).toBe(COBALT_CHANNELS);
    // 输出的任何值都不含攻击者原文片段
    for (const v of Object.values(out)) {
      expect(v).not.toContain("display:none");
      expect(v).not.toContain("javascript:");
      expect(v).not.toContain("}");
    }
  });

  it("缺省 → 用 DEFAULT_TOKENS", () => {
    const out = tokensToCssVars({});
    expect(out["--brand"]).toBe(COBALT_CHANNELS);
    expect(DEFAULT_TOKENS.primary).toBe("#2A4FDD");
  });

  it("计算可读前景色 --brand-fg(亮底→深字 / 暗底→白字)", () => {
    expect(tokensToCssVars({ primary: "#ffffff" })["--brand-fg"]).toBe("15 23 42");
    expect(tokensToCssVars({ primary: "#000000" })["--brand-fg"]).toBe("255 255 255");
  });
});

describe("tokensToCssVars — 字体/密度枚举", () => {
  it("合法 FontId → 固定字体栈(引用 next/font 变量,非原文)", () => {
    const out = tokensToCssVars({ fontHead: "playfair", fontBody: "inter" });
    expect(out["--site-font-head"]).toContain("var(--font-playfair");
    expect(out["--site-font-head"]).toContain("serif");
    expect(out["--site-font-body"]).toContain("var(--font-inter");
  });

  it("未知字体 → 不产出该 CSS 变量(回退 globals 默认)", () => {
    const out = tokensToCssVars({ fontHead: "comic-sans; }" });
    expect(out["--site-font-head"]).toBeUndefined();
  });

  it("typeScale / spacing 仅接受枚举,非法丢弃", () => {
    expect(tokensToCssVars({ typeScale: "relaxed" })["--site-type-scale"]).toBe("1.12");
    expect(tokensToCssVars({ typeScale: "huge" })["--site-type-scale"]).toBeUndefined();
    expect(tokensToCssVars({ spacing: "roomy" })["--site-space"]).toBe("1.2");
    expect(tokensToCssVars({ spacing: "nope" })["--site-space"]).toBeUndefined();
  });
});

describe("tokensToCssVars — 圆角夹取", () => {
  it("数值夹取到 [0,28] 并取整", () => {
    expect(tokensToCssVars({ radius: 999 })["--site-r-md"]).toBe("28px");
    expect(tokensToCssVars({ radius: -5 })["--site-r-md"]).toBe("0px");
    expect(tokensToCssVars({ radius: 12.6 })["--site-r-md"]).toBe("13px");
  });

  it("数字字符串接受;非数字丢弃(不产出圆角变量)", () => {
    expect(tokensToCssVars({ radius: "10" })["--site-r-md"]).toBe("10px");
    const bad = tokensToCssVars({ radius: "abc" as unknown as number });
    expect(bad["--site-r-md"]).toBeUndefined();
  });
});

describe("tokensToCssVars — 输出键白名单", () => {
  it("绝不把任意 token 键泄漏为输出键", () => {
    const out = tokensToCssVars({
      primary: "#2A4FDD",
      evilKey: "boom" as unknown as string,
      "--injected": "x" as unknown as string,
    });
    const allowed = new Set([
      "--brand",
      "--brand-fg",
      "--tenant-bg",
      "--site-font-head",
      "--site-font-body",
      "--site-type-scale",
      "--site-space",
      "--site-r-md",
      "--site-r-sm",
      "--site-r-lg",
    ]);
    for (const k of Object.keys(out)) expect(allowed.has(k)).toBe(true);
    expect(out).not.toHaveProperty("evilKey");
    expect(out).not.toHaveProperty("--injected");
  });
});
