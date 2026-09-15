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
    // 判定失败不能绕过 custom 文档的 CSP 隔离。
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
      if (data.renderMode === "blocks") return NextResponse.next();
    }
    if (response.status === 404) return new NextResponse("页面不存在", { status: 404 });
  } catch {
    // 无法确定内容类型时关闭访问，而不是进入限制更弱的渲染器。
  }

  return new NextResponse("页面暂时无法加载，请稍后重试。", {
    status: 503,
    headers: { "Cache-Control": "no-store", "Retry-After": "5", "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'" },
  });
}
