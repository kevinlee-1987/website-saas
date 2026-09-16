import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { MANUAL_CREDIT_PACKAGES, SITE_PLANS } from "@contracts/commercial-pricing";

// docs/marketing-blog/*.md 是营销博客的初稿,会被 apps/api/scripts/import-marketing-posts.ts
// 原样导入成文章。文章一旦发布就是对外承诺,所以这里守两件事:
//
// ① 稿子里写的价格必须真的存在。2026-09-16 一天之内改了两次价(¥699 → 四档 ¥19.9/39.9/99.9),
//    稿子是纯文本,不会跟着编译报错 —— 没有这条测试,过期价格会一路发到线上。
// ② 不许出现客户案例或效果承诺。公司是新的,没有客户;编一个出来是可被追责的不实陈述。
//    参见项目约束:生成内容只能用已有事实。

const DOCS_DIR = path.resolve(__dirname, "..", "..", "..", "..", "..", "docs", "marketing-blog");
const PARTNERS_PAGE = path.resolve(__dirname, "..", "..", "app", "partners", "page.tsx");

function drafts(): { file: string; text: string }[] {
  return fs
    .readdirSync(DOCS_DIR)
    .filter((f) => f.endsWith(".md"))
    .map((f) => ({ file: f, text: fs.readFileSync(path.join(DOCS_DIR, f), "utf8") }));
}

/** 从稿子/页面里抓出所有人民币金额,归一成数字(去掉千分位,保留小数)。 */
function rmbAmounts(text: string): number[] {
  return Array.from(text.matchAll(/¥\s?([\d,]+(?:\.\d+)?)/g)).map((m) => Number(m[1].replace(/,/g, "")));
}

describe("营销博客初稿", () => {
  it("有稿子可校验", () => {
    expect(drafts().length).toBeGreaterThan(0);
  });

  it("稿子里的每个价格都能在真值里找到", () => {
    // 客户套餐与 AI 资源包来自 contracts;渠道价目前只写在 /partners 页面里,
    // 所以直接读那个文件做交叉校验 —— 改了渠道价而没改稿子,这里会红。
    const partnersSource = fs.readFileSync(PARTNERS_PAGE, "utf8");
    const allowed = new Set<number>([
      ...SITE_PLANS.map((p) => p.refPriceRmbMonthly).filter((n): n is number => n !== null),
      ...MANUAL_CREDIT_PACKAGES.map((p) => p.refPriceRmb),
      ...rmbAmounts(partnersSource),
    ]);

    for (const { file, text } of drafts()) {
      for (const amount of rmbAmounts(text)) {
        expect(allowed, `${file} 里的 ¥${amount} 在定价真值里不存在`).toContain(amount);
      }
    }
  });

  it("不出现客户案例、名单或效果承诺", () => {
    // 只匹配"声称有客户/有效果"的**肯定式**说法。稿子里大量出现的是相反的话——
    // "我们没有客户案例""AI 不会替你编造客户案例""它不会写「服务过某某品牌」"——
    // 这些恰恰是我们要保留的。所以扫描前先做两件事:
    //   ① 去掉引号里的举例(「服务过某某品牌」是被否定的示例,不是主张);
    //   ② 按句拆开,跳过带否定词的句子。
    // 代价是"含否定词的真·承诺"会漏掉,对一条防呆测试来说可以接受。
    const claimSentences = (text: string) =>
      text
        .replace(/[「『"'][^」』"']*[」』"']/g, "")
        .split(/[。!?!?\n]/)
        .filter((s) => !/[不没未无]/.test(s));
    const forbidden: [RegExp, string][] = [
      [/我们的客户(说|反馈|表示)/, "引用客户说法"],
      [/服务过[^\s,。]*(品牌|公司|工厂)/, "声称服务过某某"],
      [/(帮助|协助)[^\s,。]{0,12}(实现|达成|提升了)/, "声称带来了效果"],
      [/(询盘|流量|排名)(提升|增长|上升)了?\s*\d/, "承诺可量化效果"],
      [/保证(排名|收录|询盘|见效)/, "效果保证"],
      [/\d+\s*天内?(上首页|见效|出效果)/, "时间效果承诺"],
    ];
    for (const { file, text } of drafts()) {
      for (const sentence of claimSentences(text)) {
        for (const [pattern, label] of forbidden) {
          expect(pattern.test(sentence), `${file} 疑似${label}:${sentence.trim()}`).toBe(false);
        }
      }
    }
  });

  it("每篇都有导入脚本需要的 frontmatter", () => {
    for (const { file, text } of drafts()) {
      expect(text.startsWith("---\n"), `${file} 缺 frontmatter`).toBe(true);
      const block = text.slice(4, text.indexOf("\n---", 4));
      for (const key of ["title", "slug", "excerpt"]) {
        expect(block, `${file} 缺 ${key}`).toContain(`${key}:`);
      }
    }
  });

  it("slug 不重复(导入脚本按 slug 幂等,重名会被静默跳过)", () => {
    const slugs = drafts().map(({ text }) => /slug:\s*(\S+)/.exec(text)?.[1]);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
