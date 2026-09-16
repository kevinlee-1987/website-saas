import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

// 中文文案里混用半角标点是最强的"没人校对过"信号 —— 中文读者三秒内就能察觉,
// 而它不会让任何测试变红,也不会让 lint 报错。2026-09-16 审查时全站是 578 个半角
// 逗号对 521 个全角,同一个页面里两种混着用。这条测试守住不再漂回去。
//
// 只管**用户看得见的中文文案**:
//   · 代码注释不算 —— 注释不对外,统一它只会把 diff 撑大;
//   · `{ 颜色: "黑" }` 这种中文对象键不算 —— 那个冒号是 JS 语法,改了就是语法错误。
// 所以下面先剥掉注释,再要求标点两侧"确实处在中文句子里"。

const SRC = path.resolve(__dirname, "..", "..");
const DOCS = path.resolve(SRC, "..", "..", "..", "docs", "marketing-blog");

/** 用户可见面:营销站 + 法务页 + 注册。后台页暂不纳入(量大,另行整理)。 */
const PAGES = [
  "app/page.tsx",
  "app/pricing/page.tsx",
  "app/blog/page.tsx",
  "app/partners/page.tsx",
  "app/signup/SignupWizard.tsx",
  "app/legal/terms/page.tsx",
  "app/legal/privacy/page.tsx",
  "components/marketing/BuilderHome.tsx",
  "components/marketing/MarketingShell.tsx",
];

const CJK = "[\\u4e00-\\u9fff\\u3000-\\u303f]";
// 半角标点,且左右**至少一侧紧贴汉字**,同时排除代码语法:
//   · 冒号后跟空白 -> 对象键 / TS 类型标注 / 三元
//   · 冒号后跟 /   -> http://
const OFFENDERS = new RegExp(
  `(?:(?<=${CJK})[,;?!])|(?:(?<=${CJK}):(?![\\s/]))|(?:[,;?!](?=${CJK}))`,
  "g",
);

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
}

function offendersIn(text: string): string[] {
  return Array.from(text.matchAll(OFFENDERS)).map((m) =>
    text.slice(Math.max(0, m.index - 16), m.index + 16).replace(/\s+/g, " "),
  );
}

describe("中文文案标点", () => {
  it.each(PAGES)("%s 只用全角标点", (rel) => {
    const found = offendersIn(stripComments(fs.readFileSync(path.join(SRC, rel), "utf8")));
    expect(found, `发现半角标点:\n${found.join("\n")}`).toEqual([]);
  });

  it("博客初稿只用全角标点", () => {
    const bad: string[] = [];
    for (const fn of fs.readdirSync(DOCS).filter((f) => f.endsWith(".md"))) {
      const text = fs
        .readFileSync(path.join(DOCS, fn), "utf8")
        .replace(/```[\s\S]*?```/g, "")
        .replace(/`[^`\n]*`/g, "");
      bad.push(...offendersIn(text).map((s) => `${fn}: ${s}`));
    }
    expect(bad, `发现半角标点:\n${bad.join("\n")}`).toEqual([]);
  });
});
