// @vitest-environment jsdom
//
// SiteShell 集成测试:前台外壳的两件事最容易在改版中被无声破坏 ——
//   1) 窄屏汉堡菜单能不能开合(桌面导航 md:flex 隐藏,窄屏只剩它);
//   2) 行业模块门控有没有真的把入口藏起来(后端 404 是兜底,但用户看到死链就是 bug)。
// 这两件事都不是纯函数,只有渲染出来点一下才知道。
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ModuleId, SiteRuntimeConfig } from "@/lib/api";

// SiteLangProvider 依赖 next/navigation 与网络取 runtime-config;
// 这里直接替换成受控实现,把测试聚焦在 SiteShell 自己的渲染与门控逻辑上。
const mockCtx: {
  cfg: SiteRuntimeConfig | null;
  lang: string;
  locales: string[];
  setLang: (l: string) => void;
} = {
  cfg: null,
  lang: "zh",
  locales: ["zh"],
  setLang: vi.fn(),
};

vi.mock("@/components/site/SiteLangProvider", () => ({
  useSiteLang: () => mockCtx,
  // 直接回显 key,断言时不依赖文案表(文案改了不该让结构测试变红)。
  useT: () => (key: string) => key,
  SiteLangProvider: ({ children }: { children: React.ReactNode }) => children,
}));

// 客服挂件会发起网络与轮询,与本测试无关。
vi.mock("@/components/site/ChatWidget", () => ({
  ChatWidget: () => null,
}));

import { SiteShell } from "./SiteShell";
import { ColorModeProvider } from "@/lib/theme/ColorModeProvider";

// 真实应用在根布局提供 ColorModeProvider(ModeToggle 依赖它)。
// 用真 Provider 而不是 mock:少一层假设,顺带覆盖到外壳与配色上下文的接线。
function renderShell(children: React.ReactNode = "内容") {
  return render(
    <ColorModeProvider>
      <SiteShell>{children}</SiteShell>
    </ColorModeProvider>,
  );
}

function makeCfg(modules?: ModuleId[]): SiteRuntimeConfig {
  return {
    site: {
      id: "s1",
      name: "测试站",
      templateId: "t1",
      defaultLocale: "zh",
      locales: ["zh"],
      headerNav: [],
      footerNav: [],
      ...(modules ? { modules } : {}),
    },
    template: { key: "b2b-classic", category: "b2b" },
    theme: { tokens: {}, assets: {} },
  } as unknown as SiteRuntimeConfig;
}

beforeEach(() => {
  mockCtx.cfg = makeCfg();
  mockCtx.lang = "zh";
  mockCtx.locales = ["zh"];
});

describe("SiteShell 窄屏导航", () => {
  it("汉堡按钮初始是收起的,点击后展开、再点收起", async () => {
    const user = userEvent.setup();
    renderShell();

    const toggle = screen.getByRole("button", { name: "nav.menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("展开后面板里能看到主导航入口", async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(screen.getByRole("button", { name: "nav.menu" }));

    // 展开后产品/博客各出现两次(桌面 nav + 窄屏面板),说明面板确实渲染了导航。
    expect(screen.getAllByRole("link", { name: "nav.products" }).length).toBeGreaterThan(1);
  });
});

describe("SiteShell 模块门控", () => {
  it("模块缺省(未回填)时全开,产品与博客入口都在", () => {
    mockCtx.cfg = makeCfg(); // 不带 modules
    renderShell();

    expect(screen.getAllByRole("link", { name: "nav.products" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: "nav.blog" }).length).toBeGreaterThan(0);
  });

  it("只开 blog 时,产品入口不渲染(不给用户看到死链)", () => {
    mockCtx.cfg = makeCfg(["blog", "pages", "forms"]);
    renderShell();

    expect(screen.queryByRole("link", { name: "nav.products" })).toBeNull();
    expect(screen.getAllByRole("link", { name: "nav.blog" }).length).toBeGreaterThan(0);
  });

  it("空数组 = 显式全关,两个入口都不渲染", () => {
    mockCtx.cfg = makeCfg([]);
    renderShell();

    expect(screen.queryByRole("link", { name: "nav.products" })).toBeNull();
    expect(screen.queryByRole("link", { name: "nav.blog" })).toBeNull();
  });
});

describe("SiteShell 语言切换器", () => {
  it("只有一种语言时不渲染切换器(避免无意义的下拉)", () => {
    mockCtx.locales = ["zh"];
    renderShell();
    expect(screen.queryByRole("combobox", { name: "lang.select" })).toBeNull();
  });

  it("多语言时渲染切换器,选择即回调 setLang", async () => {
    const user = userEvent.setup();
    mockCtx.locales = ["zh", "en"];
    renderShell();

    const select = screen.getByRole("combobox", { name: "lang.select" });
    expect(within(select).getAllByRole("option")).toHaveLength(2);

    await user.selectOptions(select, "en");
    expect(mockCtx.setLang).toHaveBeenCalledWith("en");
  });
});

describe("SiteShell 基本渲染", () => {
  it("渲染站点名与子内容", () => {
    renderShell("页面正文");
    expect(screen.getAllByText("测试站").length).toBeGreaterThan(0);
    expect(screen.getByText("页面正文")).toBeInTheDocument();
  });
});
