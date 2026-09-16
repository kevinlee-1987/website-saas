// @vitest-environment jsdom
//
// 区块渲染集成测试。
//
// 为什么值得测:区块的 props 来自**租户在后台随便填的 JSON**,再经服务端消毒后落库。
// 渲染层必须做到两件事:
//   1) 脏/缺字段不能把整页前台炸掉(访客看到的是白屏,不是"少一个区块");
//   2) 危险链接(javascript: 等)不能落到 href 上。
// 这两条都不是纯函数能覆盖的,得真渲染。
//
// BlockRenderer 的 BlockSwitch 是 async 服务端组件(productGrid/blogList 要取数),
// React 18 下 RTL 测不了;因此这里测**它实际渲染出去的静态区块组件**与
// **把脏 props 挡在门外的强制转换层**,二者合起来就是静态区块的完整渲染路径。
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  FeaturesBlock,
  FaqBlock,
  PricingBlock,
  LogoWallBlock,
  StatsBlock,
  HeroBlock,
} from "./sections";
import {
  asHero,
  asFeatures,
  asFaq,
  asLogoWall,
  asPricing,
  asStats,
  safeHref,
} from "./types";

describe("区块强制转换层：脏输入不进渲染", () => {
  it("缺字段的 hero 也能得到可渲染的形状", () => {
    const p = asHero({});
    expect(typeof p.heading).toBe("string");
    render(<HeroBlock {...p} variant="centered" />);
    // 不抛错即达标:空 hero 不该炸页面
    expect(document.body).toBeTruthy();
  });

  it("列表型字段收到非数组时退化为空列表，而不是抛错", () => {
    expect(asFeatures({ items: "not-an-array" }).items).toEqual([]);
    expect(asFaq({ items: { a: 1 } }).items).toEqual([]);
    expect(asLogoWall({ logos: null }).logos).toEqual([]);
  });

  it("logoWall 丢掉没有图片的行(半填的条目不该渲染成破图)", () => {
    const p = asLogoWall({
      logos: [{ image: "/a.png", name: "A" }, { name: "只有名字" }, { image: "/b.png" }],
    });
    expect(p.logos).toHaveLength(2);
  });

  it("safeHref 只放行 http(s) 与站内绝对路径", () => {
    expect(safeHref("https://example.com")).toBe("https://example.com");
    expect(safeHref("/site/products")).toBe("/site/products");
    // 危险协议一律丢弃(渲染层最后一道)
    expect(safeHref("javascript:alert(1)")).toBeUndefined();
    expect(safeHref("data:text/html;base64,PHNjcmlwdD4=")).toBeUndefined();
    expect(safeHref("vbscript:msgbox(1)")).toBeUndefined();
    expect(safeHref("  javascript:alert(1)")).toBeUndefined();
    expect(safeHref(undefined)).toBeUndefined();
  });
});

describe("静态区块渲染", () => {
  it("features 渲染标题与每一项", () => {
    render(
      <FeaturesBlock
        {...asFeatures({
          heading: "为什么选我们",
          items: [
            { title: "交期短", desc: "15 天出货" },
            { title: "低起订", desc: "MOQ 100" },
          ],
        })}
        variant="grid"
        card="soft"
      />,
    );
    expect(screen.getByText("为什么选我们")).toBeInTheDocument();
    expect(screen.getByText("交期短")).toBeInTheDocument();
    expect(screen.getByText("MOQ 100")).toBeInTheDocument();
  });

  it("faq 渲染每个问答", () => {
    render(
      <FaqBlock
        {...asFaq({
          heading: "常见问题",
          items: [{ q: "可以打样吗", a: "可以,3 天出样" }],
        })}
        variant="accordion"
        card="soft"
      />,
    );
    expect(screen.getByText("常见问题")).toBeInTheDocument();
    expect(screen.getByText("可以打样吗")).toBeInTheDocument();
  });

  it("pricing 渲染每个套餐", () => {
    render(
      <PricingBlock
        {...asPricing({
          heading: "价格",
          // 契约里是 plans,且 features 是「每行一条」的 textarea 字符串,不是数组。
          plans: [
            { name: "入门", price: "¥299", features: "A\nB" },
            { name: "专业", price: "¥899", features: "C" },
          ],
        })}
        variant="columns-3"
        card="soft"
      />,
    );
    expect(screen.getByText("入门")).toBeInTheDocument();
    expect(screen.getByText("¥899")).toBeInTheDocument();
  });

  it("stats 渲染每个数字", () => {
    render(
      <StatsBlock
        {...asStats({ items: [{ value: "20", label: "年经验" }, { value: "50+", label: "出口国家" }] })}
        variant="row"
        card="soft"
      />,
    );
    expect(screen.getByText("20")).toBeInTheDocument();
    expect(screen.getByText("出口国家")).toBeInTheDocument();
  });
});

describe("logoWall 的 heading(契约同源化修复的回归)", () => {
  // 曾经的缺陷:契约有 heading、API 侧注册表没有,消毒器按白名单把它丢了 ——
  // 后台能填、前台永远看不到。这里锁住"填了就渲染"。
  it("传了 heading 就渲染出来", () => {
    render(
      <LogoWallBlock
        {...asLogoWall({ heading: "合作伙伴", logos: [{ image: "/logo.png", name: "A" }] })}
        variant="grid"
      />,
    );
    expect(screen.getByText("合作伙伴")).toBeInTheDocument();
  });

  it("没有 logo 时整块不渲染(空块不占版面)", () => {
    const { container } = render(
      <LogoWallBlock {...asLogoWall({ heading: "合作伙伴", logos: [] })} variant="grid" />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("logo 的外链经 safeHref 过滤，危险协议不落到 href", () => {
    render(
      <LogoWallBlock
        {...asLogoWall({
          logos: [
            { image: "/a.png", name: "正常", url: "https://example.com" },
            { image: "/b.png", name: "危险", url: "javascript:alert(1)" },
          ],
        })}
        variant="grid"
      />,
    );
    // 正常外链渲染成 <a>
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "https://example.com");
    // 危险的那张图仍然显示,但没有被包成链接
    expect(screen.getByAltText("危险").closest("a")).toBeNull();
  });
});
