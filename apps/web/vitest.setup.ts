// 组件测试的公共装置。
// 纯函数单测跑在 node 环境、用不到这些;但 setupFiles 对所有测试生效,
// 因此这里只做「在任何环境下都无害」的事:装 matcher、按需补 jsdom 缺的浏览器 API。
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// 每个用例后卸载已挂载的组件,避免上一个用例的 DOM 泄漏到下一个(查询会撞到多份)。
afterEach(() => {
  cleanup();
});

// jsdom 没有 IntersectionObserver。SiteShell 用它做吸顶阴影(纯视觉),
// 这里给一个不触发回调的空实现 —— 测试关心的是导航与门控,不是阴影。
if (typeof globalThis.IntersectionObserver === "undefined") {
  class NoopIntersectionObserver implements IntersectionObserver {
    readonly root = null;
    readonly rootMargin = "";
    readonly thresholds: ReadonlyArray<number> = [];
    disconnect(): void {}
    observe(): void {}
    unobserve(): void {}
    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }
  globalThis.IntersectionObserver =
    NoopIntersectionObserver as unknown as typeof IntersectionObserver;
}

// jsdom 也没有 matchMedia(暗色模式切换会读它)。
if (typeof globalThis.matchMedia === "undefined") {
  globalThis.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof globalThis.matchMedia;
}
