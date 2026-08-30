import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config.mjs";

type HeaderRule = {
  source: string;
  headers: Array<{ key: string; value: string }>;
};

function asMap(rule: HeaderRule): Map<string, string> {
  return new Map(rule.headers.map((header) => [header.key, header.value]));
}

describe("web security response headers", () => {
  it("applies the browser security baseline to every route", async () => {
    const rules = (await nextConfig.headers?.()) as HeaderRule[];
    const global = rules.find((rule) => rule.source === "/:path*");
    expect(global).toBeTruthy();
    const headers = asMap(global!);
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headers.get("Permissions-Policy")).toContain("camera=()");
    expect(headers.get("Strict-Transport-Security")).toContain("max-age=");
  });

  it("denies iframe embedding for authenticated application surfaces only", async () => {
    const rules = (await nextConfig.headers?.()) as HeaderRule[];
    for (const source of ["/login", "/admin/:path*", "/platform/:path*", "/reseller/:path*"]) {
      const rule = rules.find((candidate) => candidate.source === source);
      expect(rule, source).toBeTruthy();
      const headers = asMap(rule!);
      expect(headers.get("X-Frame-Options")).toBe("DENY");
      expect(headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    }
    const publicSiteRule = rules.find((rule) => rule.source.startsWith("/site"));
    expect(publicSiteRule && asMap(publicSiteRule).has("X-Frame-Options")).toBeFalsy();
  });
});
