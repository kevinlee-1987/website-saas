// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SignupWizard, planPriceLabel } from "./SignupWizard";
import { SITE_PLANS, planMonthlyPriceUsdCents } from "@contracts/commercial-pricing";

const mock = vi.hoisted(() => ({ createSignupApplication: vi.fn() }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  api: mock,
}));

const nav = vi.hoisted(() => ({ search: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => nav.search,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  nav.search = new URLSearchParams();
  mock.createSignupApplication.mockResolvedValue({ id: "app_1", status: "RECEIVED" });
});

function fillStepOne() {
  fireEvent.change(screen.getByLabelText(/公司名/), { target: { value: "东莞精工五金" } });
  fireEvent.change(screen.getByLabelText(/行业/), { target: { value: "hardware" } });
  fireEvent.click(screen.getByRole("button", { name: "下一步" }));
}

function fillStepTwo() {
  fireEvent.change(screen.getByLabelText(/姓名/), { target: { value: "陈工" } });
  fireEvent.change(screen.getByLabelText(/邮箱/), { target: { value: "chen@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "下一步" }));
}

describe("SignupWizard", () => {
  it("renders the first step with company name and industry select, plus a hidden honeypot", () => {
    const { container } = render(<SignupWizard />);
    expect(screen.getByLabelText(/公司名/)).toBeTruthy();
    const industry = screen.getByLabelText(/行业/) as HTMLSelectElement;
    expect(industry.tagName).toBe("SELECT");
    expect(Array.from(industry.options).some((o) => o.value === "other")).toBe(true);

    const honeypot = container.querySelector('input[name="website"]') as HTMLInputElement;
    expect(honeypot).toBeTruthy();
    expect(honeypot.classList.contains("hidden")).toBe(true);
    expect(honeypot.tabIndex).toBe(-1);
    expect(honeypot.getAttribute("aria-hidden")).toBe("true");
  });

  it("blocks moving on when required fields are empty", () => {
    render(<SignupWizard />);
    fireEvent.click(screen.getByRole("button", { name: "下一步" }));
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    expect(screen.getByLabelText(/公司名/)).toBeTruthy();
  });

  it("walks through three steps and shows the receipt", async () => {
    nav.search = new URLSearchParams("ref=partner-a&plan=free");
    render(<SignupWizard />);
    fillStepOne();
    fillStepTwo();

    expect(screen.getByRole("radiogroup", { name: "套餐意向" })).toBeTruthy();
    const free = screen.getByRole("radio", { name: /体验/ }) as HTMLInputElement;
    expect(free.checked).toBe(true);
    expect(screen.getByRole("radio", { name: /先咨询/ })).toBeTruthy();

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "提交申请" }));

    expect(await screen.findByText("申请已收到")).toBeTruthy();
    expect(screen.getByText("app_1")).toBeTruthy();
    expect(mock.createSignupApplication).toHaveBeenCalledTimes(1);
    expect(mock.createSignupApplication).toHaveBeenCalledWith(
      expect.objectContaining({
        companyName: "东莞精工五金",
        industry: "hardware",
        contactName: "陈工",
        email: "chen@example.com",
        planIntent: "free",
        ref: "partner-a",
        website: "",
      }),
    );
  });

  it("refuses to submit until the terms checkbox is ticked", async () => {
    render(<SignupWizard />);
    fillStepOne();
    fillStepTwo();
    fireEvent.click(screen.getByRole("button", { name: "提交申请" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("服务条款");
    expect(mock.createSignupApplication).not.toHaveBeenCalled();
  });

  it("keeps the form and allows retry when the submit fails", async () => {
    mock.createSignupApplication.mockRejectedValueOnce(new Error("服务暂不可用"));
    render(<SignupWizard />);
    fillStepOne();
    fillStepTwo();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "提交申请" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("服务暂不可用");
    fireEvent.click(screen.getByRole("button", { name: "重新提交" }));
    await waitFor(() => expect(mock.createSignupApplication).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("申请已收到")).toBeTruthy();
  });

  it("only shows prices that come from SITE_PLANS", () => {
    render(<SignupWizard />);
    fillStepOne();
    fillStepTwo();
    const allowed = new Set(
      SITE_PLANS.map((p) => planMonthlyPriceUsdCents(p.key))
        .filter((c): c is number => c != null && c > 0)
        .map((c) => String(c / 100)),
    );
    const text = document.body.textContent ?? "";
    for (const m of text.matchAll(/\$\s*(\d+)/g)) expect(allowed.has(m[1])).toBe(true);
    expect(text).not.toContain("¥");
    expect(planPriceLabel("enterprise")).toBe("面议");
    expect(planPriceLabel("free")).toBe("免费");
  });
});
