import type { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { resolvePublicTenantSlug } from "@/lib/api/public-tenant";

// custom 页的「无 JS 独立渲染路径」。返回一份**独立 HTML 文档**(不进 Next /site React 树、
// 无框架脚本),并挂严格 CSP —— 满足 Commander「script-src 'none'」前置,作为消毒器之上的
// 纵深防御(即便消毒库出现绕过,CSP 也阻断脚本执行)。中间件把 custom 页的 /site/pages/[slug]
// rewrite 到本路径(URL 不变);也可被直接访问(非 custom → 404)。
//
// 内容安全三层:① API 已双消毒 customHtml/customCss(写入 + 读出);② 本文档 script-src 'none';
// ③ title 转义防 </title> 逃逸、customCss 无 </ 防 <style> 逃逸。

const CSP = [
  "default-src 'none'",
  "script-src 'none'", // 无任何脚本(纵深防御核心)
  "style-src 'unsafe-inline'", // 仅内联(已消毒的 customCss)
  "img-src * data:",
  "font-src * data:",
  "media-src *",
  "form-action 'self'", // 表单只提交本站
  "base-uri 'none'",
  "frame-ancestors 'self'",
].join("; ");

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await ctx.params;
  const tenantSlug = resolvePublicTenantSlug(req.headers.get("host"));

  let page;
  try {
    page = await api.getPublicPage(slug, tenantSlug);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  // 仅服务 custom + 有内容的页;其余(blocks/markdown)不归本路径。
  if (!page || page.renderMode !== "custom" || !page.customHtml) {
    return new Response("Not found", { status: 404 });
  }

  const doc =
    "<!doctype html><html lang=\"zh\"><head><meta charset=\"utf-8\">" +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<title>${escapeHtml(page.title)}</title>` +
    `<style>${page.customCss ?? ""}</style></head>` +
    `<body>${page.customHtml}</body></html>`;

  return new Response(doc, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": CSP,
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  });
}
