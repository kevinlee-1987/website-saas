// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PublicPostListItem } from "@/lib/api";

const getPublicPosts = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    api: {
      getPublicPosts: (...args: unknown[]) => getPublicPosts(...args),
    },
  };
});

import BlogPage from "./page";

async function serverDocument(): Promise<Document> {
  const element = await BlogPage({ searchParams: Promise.resolve({}) });
  return new DOMParser().parseFromString(renderToStaticMarkup(element), "text/html");
}

function makePost(slug: string, title: string): PublicPostListItem {
  return {
    id: `id-${slug}`,
    title,
    slug,
    excerpt: `${title} 的摘要`,
    status: "PUBLISHED",
    categoryIds: [],
    tagIds: [],
    publishedAt: "2026-09-01T00:00:00.000Z",
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  getPublicPosts.mockReset();
});

describe("marketing blog list", () => {
  it("renders the coming-soon state without calling the API when no tenant is configured", async () => {
    vi.stubEnv("MARKETING_TENANT_SLUG", "");
    const document = await serverDocument();
    expect(document.body.textContent).toContain("博客即将上线");
    expect(getPublicPosts).not.toHaveBeenCalled();
    expect(document.querySelectorAll("a[href^='/blog/']")).toHaveLength(0);
  });

  it("renders one card per post linking to /blog/<slug> and scopes the query to the env tenant", async () => {
    vi.stubEnv("MARKETING_TENANT_SLUG", "platform-blog");
    getPublicPosts.mockResolvedValue({
      items: [makePost("why-own-website", "为什么要有自己的网站"), makePost("after-launch", "上线之后")],
      total: 2,
      page: 1,
      pageSize: 12,
    });
    const document = await serverDocument();
    expect(getPublicPosts).toHaveBeenCalledWith(
      expect.objectContaining({ tenantSlug: "platform-blog", page: 1 }),
    );
    const cards = Array.from(document.querySelectorAll("a[href^='/blog/']"));
    expect(cards.map((a) => a.getAttribute("href"))).toEqual([
      "/blog/why-own-website",
      "/blog/after-launch",
    ]);
    expect(document.body.textContent).toContain("为什么要有自己的网站");
    expect(document.body.textContent).not.toContain("博客即将上线");
  });

  it("falls back to the empty state when the API throws", async () => {
    vi.stubEnv("MARKETING_TENANT_SLUG", "platform-blog");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    getPublicPosts.mockRejectedValue(new Error("boom"));
    const document = await serverDocument();
    expect(document.body.textContent).toContain("博客即将上线");
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
