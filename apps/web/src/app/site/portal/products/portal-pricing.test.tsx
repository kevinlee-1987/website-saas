// @vitest-environment jsdom
//
// 买家门户阶梯价集成测试。
//
// 为什么值得测:这一页显示的单价是买家**下单前看到的价格**。命中的阶梯选错、
// 或者数量低于 MOQ 没有提示,都会直接变成商务纠纷,而且前端算错时后端不会报错
// (后端只在下单时按自己的口径重算,买家却已经按屏幕上的数字做了决策)。
// 阶梯选择逻辑写在页面组件内部,只能通过渲染 + 交互来覆盖。
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PortalProductPriceDto } from "@/lib/api";

const portalProducts = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    api: {
      portalProducts: () => portalProducts(),
      createPortalQuote: vi.fn(),
    },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

import PortalProductsPage from "./page";

// 一个变体:基础价 10,分组价 9,MOQ 50,两档阶梯(≥100 → 8.5,≥500 → 7)。
function makeProducts(): PortalProductPriceDto[] {
  return [
    {
      productId: "p1",
      title: "不锈钢法兰",
      variants: [
        {
          variantId: "v1",
          sku: "FL-304",
          attrs: { 材质: "304" },
          basePrice: "10.00",
          groupPrice: "9.00",
          moq: 50,
          tiers: [
            { minQty: 100, price: "8.50" },
            { minQty: 500, price: "7.00" },
          ],
        },
      ],
    },
  ] as unknown as PortalProductPriceDto[];
}

beforeEach(() => {
  portalProducts.mockReset();
  portalProducts.mockResolvedValue(makeProducts());
});

async function renderPage() {
  render(<PortalProductsPage />);
  await waitFor(() => expect(screen.getByText("FL-304")).toBeInTheDocument());
}

// 单价行形如「单价 8.50（命中 ≥100） · 小计 850.00」。
// 小计数字在页面别处(汇总)也会出现,所以锁定这一行整体文本再断言,避免撞到多个元素。
function priceLineText(): string {
  const el = screen
    .getAllByText((_content, node) => {
      const text = node?.textContent ?? "";
      return (
        node?.tagName === "SPAN" &&
        text.startsWith("单价") &&
        text.includes("小计") &&
        // 只要最内层那个包含完整句子的 span
        Array.from(node?.children ?? []).every((c) => !(c.textContent ?? "").startsWith("单价"))
      );
    })
    .pop();
  return el?.textContent ?? "";
}

describe("门户阶梯价：命中哪一档", () => {
  it("列出全部阶梯，按 minQty 升序", async () => {
    await renderPage();
    expect(screen.getByText("≥100 → 8.50")).toBeInTheDocument();
    expect(screen.getByText("≥500 → 7.00")).toBeInTheDocument();
  });

  it("数量在最低阶梯以下 → 用基础价，并标注(基础价)", async () => {
    const user = userEvent.setup();
    await renderPage();

    const qtyInput = screen.getByPlaceholderText("数量（≥50）");
    await user.type(qtyInput, "60");

    // 60 < 100(最低阶梯)→ 回落基础价 10.00,小计 600.00
    const line = priceLineText();
    expect(line).toContain("10.00");
    expect(line).toContain("（基础价）");
    expect(line).toContain("600.00");
  });

  it("数量刚好等于阶梯下限 → 命中该档(边界是含等于)", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.type(screen.getByPlaceholderText("数量（≥50）"), "100");

    const line = priceLineText();
    expect(line).toContain("8.50");
    expect(line).toContain("命中 ≥100");
    expect(line).toContain("850.00");
  });

  it("数量跨过更高一档 → 取更优的那档，而不是第一个匹配的", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.type(screen.getByPlaceholderText("数量（≥50）"), "600");

    const line = priceLineText();
    expect(line).toContain("7.00");
    // 600 同时满足 ≥100 与 ≥500,必须取更优的 ≥500 档,而不是第一个匹配到的
    expect(line).toContain("命中 ≥500");
    expect(line).toContain("4200.00");
  });
});

describe("门户阶梯价:MOQ 提示", () => {
  it("数量低于 MOQ 时给出提示(下单会被后端拒，得先在页面上拦住)", async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.type(screen.getByPlaceholderText("数量（≥50）"), "10");

    // 「未达起订量 N」是买家能不能下单的直接依据,文案值得锁。
    expect(screen.getByText("未达起订量 50")).toBeInTheDocument();
  });

  it("数量达到 MOQ 后不再提示低于起订量", async () => {
    const user = userEvent.setup();
    await renderPage();

    const input = screen.getByPlaceholderText("数量（≥50）");
    await user.type(input, "50");

    expect(screen.queryByText(/未达起订量/)).toBeNull();
  });
});

describe("门户阶梯价：无阶梯时", () => {
  it("没有配阶梯的变体直接用基础价，不渲染阶梯标签", async () => {
    portalProducts.mockResolvedValue([
      {
        productId: "p2",
        title: "无阶梯件",
        variants: [
          {
            variantId: "v2",
            sku: "NO-TIER",
            attrs: {},
            basePrice: "12.00",
            groupPrice: "12.00",
            moq: 1,
            tiers: [],
          },
        ],
      },
    ] as unknown as PortalProductPriceDto[]);

    const user = userEvent.setup();
    render(<PortalProductsPage />);
    await waitFor(() => expect(screen.getByText("NO-TIER")).toBeInTheDocument());

    expect(screen.queryByText(/≥\d+ →/)).toBeNull();

    await user.type(screen.getByPlaceholderText("数量（≥1）"), "5");
    const line = priceLineText();
    expect(line).toContain("（基础价）");
    expect(line).toContain("60.00");
  });
});
