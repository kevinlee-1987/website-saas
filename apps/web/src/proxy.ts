import { NextResponse, type NextRequest } from "next/server";
import {
  publicTenantHeaders,
  resolvePublicTenantSlug,
} from "@/lib/api/public-tenant";

// custom 页面仍使用 /site/pages/[slug] 的公开 URL，但会被重写到带严格 CSP
// 的独立 HTML 渲染路由。普通 blocks/markdown 页面继续由 page.tsx 渲染。
export const config = { matcher: "/site/pages/:slug" };

export async function proxy(req: NextRequest): Promise<NextResponse> {
  const match = req.nextUrl.pathname.match(/^\/site\/pages\/([^/]+)$/);
  if (!match) return NextResponse.next();

  const slug = match[1];
  const apiBase = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";
  const tenantSlug = resolvePublicTenantSlug(req.headers.get("host"));

  try {
    // 这是公开页面请求前的判定，因此必须有超时。判定失败时降级到
    // page.tsx；内容仍可访问，只是不使用独立文档的严格 CSP。
    const response = await fetch(
      `${apiBase}/site/pages/${encodeURIComponent(slug)}/mode`,
      {
        headers: publicTenantHeaders(tenantSlug),
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      },
    );

    if (response.ok) {
      const data = (await response.json()) as { renderMode?: string };
      if (data.renderMode === "custom") {
        const url = req.nextUrl.clone();
        url.pathname = `/site/render/${slug}`;
        return NextResponse.rewrite(url);
      }
    }
  } catch {
    // API 超时或判定失败时保持公开页面可用。
  }

  return NextResponse.next();
}
