import { NextResponse, type NextRequest } from "next/server";
import {
  publicTenantHeaders,
  resolvePublicTenantSlug,
} from "@/lib/api/public-tenant";

// custom 页路由分流:/site/pages/[slug] 若为 custom 渲染模式 → rewrite 到无 JS 独立渲染
// 路径 /site/render/[slug](URL 不变,由 route handler 返回带严格 CSP 的独立文档)。非 custom
// (blocks/markdown)照走 page.tsx。判定失败 → 走 page.tsx(仍消毒渲染 + 渲染插槽,
// 只是没有独立文档的严格 CSP,不阻断访问)。
export const config = { matcher: "/site/pages/:slug" };

export async function middleware(req: NextRequest): Promise<NextResponse> {
  const m = req.nextUrl.pathname.match(/^\/site\/pages\/([^/]+)$/);
  if (!m) return NextResponse.next();
  const slug = m[1];

  const apiBase = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3001";
  const tenantSlug = resolvePublicTenantSlug(req.headers.get("host"));
  try {
    // 必须带超时:这一跳挡在每一个店铺页请求前面,API 挂住就会把所有前台页面一起拖死
    // (而不是降级到 page.tsx)。1.5s 拿不到判定就按非 custom 走,内容不会因此缺失 ——
    // page.tsx 现在同样渲染插槽,两条路径的差别只剩 CSP。
    const res = await fetch(
      `${apiBase}/site/pages/${encodeURIComponent(slug)}/mode`,
      {
        headers: publicTenantHeaders(tenantSlug),
        cache: "no-store",
        signal: AbortSignal.timeout(1500),
      },
    );
    if (res.ok) {
      const data = (await res.json()) as { renderMode?: string };
      if (data.renderMode === "custom") {
        const url = req.nextUrl.clone();
        url.pathname = `/site/render/${slug}`;
        return NextResponse.rewrite(url);
      }
    }
  } catch {
    /* 判定失败:降级走 page.tsx(sanitized 渲染,无 CSP),不阻断访问 */
  }
  return NextResponse.next();
}
