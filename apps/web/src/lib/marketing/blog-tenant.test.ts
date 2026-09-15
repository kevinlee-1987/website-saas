import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getMarketingAppBase,
  getMarketingTenantSlug,
  isMarketingTenantRequest,
} from "./blog-tenant";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getMarketingTenantSlug", () => {
  it("returns null when env is unset or blank", () => {
    vi.stubEnv("MARKETING_TENANT_SLUG", "");
    expect(getMarketingTenantSlug()).toBeNull();
    vi.stubEnv("MARKETING_TENANT_SLUG", "   ");
    expect(getMarketingTenantSlug()).toBeNull();
  });

  it("returns the trimmed slug", () => {
    vi.stubEnv("MARKETING_TENANT_SLUG", " platform-blog ");
    expect(getMarketingTenantSlug()).toBe("platform-blog");
  });
});

describe("isMarketingTenantRequest", () => {
  it("is false for every host when the slug is unset", () => {
    vi.stubEnv("MARKETING_TENANT_SLUG", "");
    vi.stubEnv("MARKETING_TENANT_HOST", "blog.example.com");
    vi.stubEnv("NEXT_PUBLIC_SITE_TENANT_SLUG", "platform-blog");
    expect(isMarketingTenantRequest("blog.example.com")).toBe(false);
    expect(isMarketingTenantRequest("localhost:3200")).toBe(false);
    expect(isMarketingTenantRequest(null)).toBe(false);
  });

  it("matches the configured host case-insensitively and ignoring the port", () => {
    vi.stubEnv("MARKETING_TENANT_SLUG", "platform-blog");
    vi.stubEnv("MARKETING_TENANT_HOST", "Blog.Example.com");
    vi.stubEnv("NEXT_PUBLIC_SITE_TENANT_SLUG", "");
    expect(isMarketingTenantRequest("blog.example.com:443")).toBe(true);
    expect(isMarketingTenantRequest("BLOG.EXAMPLE.COM")).toBe(true);
    expect(isMarketingTenantRequest("shop.example.com")).toBe(false);
    expect(isMarketingTenantRequest("localhost:3200")).toBe(false);
  });

  it("treats local hosts as the marketing tenant only when the local slug matches", () => {
    vi.stubEnv("MARKETING_TENANT_SLUG", "platform-blog");
    vi.stubEnv("MARKETING_TENANT_HOST", "");
    vi.stubEnv("NEXT_PUBLIC_SITE_TENANT_SLUG", "platform-blog");
    expect(isMarketingTenantRequest("localhost:3200")).toBe(true);
    expect(isMarketingTenantRequest(null)).toBe(true);
    expect(isMarketingTenantRequest("acme.example.com")).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_SITE_TENANT_SLUG", "demo");
    expect(isMarketingTenantRequest("localhost:3200")).toBe(false);
  });
});

describe("getMarketingAppBase", () => {
  it("prefers the explicit app base and strips trailing slashes", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_BASE", "https://example.com/");
    vi.stubEnv("MARKETING_TENANT_HOST", "blog.other.com");
    expect(getMarketingAppBase()).toBe("https://example.com");
  });

  it("derives the parent domain from the marketing host", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_BASE", "");
    vi.stubEnv("APP_PUBLIC_BASE", "");
    vi.stubEnv("MARKETING_TENANT_HOST", "blog.example.com");
    expect(getMarketingAppBase()).toBe("https://example.com");
  });

  it("returns null when nothing usable is configured", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_BASE", "");
    vi.stubEnv("APP_PUBLIC_BASE", "");
    vi.stubEnv("MARKETING_TENANT_HOST", "");
    expect(getMarketingAppBase()).toBeNull();
    vi.stubEnv("MARKETING_TENANT_HOST", "example.com");
    expect(getMarketingAppBase()).toBeNull();
  });
});
