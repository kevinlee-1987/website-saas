// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSiteGenerationTask } from "./useSiteGenerationTask";
vi.mock("@/lib/api", () => ({ API_BASE: "http://test.invalid" }));
vi.mock("@/lib/api/session", () => ({ getToken: () => "test-token", getTenantSlug: () => "test-tenant" }));
beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());
describe("durable generation client", () => {
  it("reuses the saved idempotency key after a lost POST response", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ ok: true, json: async () => ({ id: "task1", step: "brief", status: "SUCCEEDED", result: { brief: "ready" } }) });
    vi.stubGlobal("fetch", fetcher);
    const done = vi.fn();
    const first = renderHook(() => useSiteGenerationTask("account-a:tenant-a", done));
    act(() => first.result.current.start("brief", { businessDesc: "test" }));
    await waitFor(() => expect(first.result.current.error).toContain("offline"));
    const saved = JSON.parse(localStorage.getItem("account-a:tenant-a")!);
    first.unmount();
    const second = renderHook(() => useSiteGenerationTask("account-a:tenant-a", done));
    await waitFor(() => expect(done).toHaveBeenCalledOnce());
    expect(fetcher.mock.calls[0][1].headers["Idempotency-Key"]).toBe(saved.key);
    expect(fetcher.mock.calls[1][1].headers["Idempotency-Key"]).toBe(saved.key);
    expect(localStorage.getItem("account-a:tenant-a")).toBeNull();
    second.unmount();
  });
  it("does not resume another account's task and ignores repeated submit", async () => {
    localStorage.setItem("other-account", JSON.stringify({ key: "old", step: "apply", body: {} }));
    const fetcher = vi.fn().mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetcher);
    const { result, unmount } = renderHook(() => useSiteGenerationTask("current-account", vi.fn()));
    expect(fetcher).not.toHaveBeenCalled();
    act(() => { result.current.start("brief", {}); result.current.start("brief", {}); });
    await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    unmount();
  });
});
