import type { NextRequest } from "next/server";
import { api } from "@/lib/api";
import { resolvePublicTenantSlug } from "@/lib/api/public-tenant";
import { renderCustomSlots } from "@/lib/site/custom-slots";

// 动态插槽的默认样式(operator 可在 customCss 覆盖;放 customCss 之前)。纯静态,无 JS。
const SLOT_CSS =
  ".sb-slot{max-width:1100px;margin:0 auto;padding:48px 20px}" +
  ".sb-slot-heading{font-size:1.6rem;font-weight:700;margin:0 0 24px}" +
  ".sb-product-grid-items,.sb-blog-list-items{display:grid;gap:20px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}" +
  ".sb-product-card,.sb-post-card{display:block;text-decoration:none;color:inherit;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;background:#fff}" +
  ".sb-product-img,.sb-post-img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}" +
  ".sb-product-title,.sb-post-title{padding:12px 12px 4px;font-weight:600}" +
  ".sb-product-price{padding:0 12px 12px;color:#2A4FDD;font-weight:700}" +
  ".sb-post-excerpt{padding:0 12px 12px;margin:0;font-size:.9rem;color:#6b7280}" +
  ".sb-form-el{max-width:520px;display:grid;gap:14px}" +
  ".sb-form-field{display:grid;gap:6px}.sb-form-label{font-size:.9rem;font-weight:600}" +
  ".sb-form-field input,.sb-form-field textarea,.sb-form-field select{padding:10px 12px;border:1px solid #d1d5db;border-radius:8px;font:inherit}" +
  ".sb-form-submit{padding:10px 18px;background:#2A4FDD;color:#fff;border:0;border-radius:8px;font-weight:600;cursor:pointer;justify-self:start}" +
  ".sb-form-ok{padding:12px 16px;background:#ecfdf5;border:1px solid #10b981;border-radius:8px;color:#065f46}" +
  ".sb-form-err{padding:12px 16px;background:#fef2f2;border:1px solid #ef4444;border-radius:8px;color:#991b1b;margin-bottom:12px}";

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

  // lang 要透传：其余公开路由都按 ?lang= 取译文，只有这条不传的话，访客切到英文后
  // 拿到的是英文外壳 + 中文标题 + 中文产品卡。
  const lang = req.nextUrl.searchParams.get("lang") ?? undefined;
  let page;
  try {
    page = await api.getPublicPage(slug, tenantSlug, lang);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  // 仅服务 custom + 有内容的页；其余(blocks/markdown)不归本路径。
  if (!page || page.renderMode !== "custom" || !page.customHtml) {
    return new Response("Not found", { status: 404 });
  }

  // 动态插槽：custom body 内 <div data-sb-block="..."></div> → 静态区块 HTML(无 JS)。
  // 传入回跳路径(表单)与提交结果态(?sb_sent/?sb_err)。
  const sp = req.nextUrl.searchParams;
  const body = await renderCustomSlots(page.customHtml, {
    tenantSlug,
    pagePath: `/site/pages/${slug}`,
    lang,
    sent: sp.get("sb_sent") ?? undefined,
    err: sp.get("sb_err") ?? undefined,
  });

  const cfg = await api.getRuntimeConfig(tenantSlug).catch(() => null);
  const primary = cfg?.site.primaryDomain?.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const requestHost = req.headers.get("host") ?? "localhost:3200";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(requestHost);
  const origin = primary
    ? `https://${primary}`
    : `${local ? "http" : "https"}://${requestHost}`;
  const canonical = `${origin}/site/pages/${encodeURIComponent(slug)}`;

  const doc =
    "<!doctype html><html lang=\"zh\"><head><meta charset=\"utf-8\">" +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<title>${escapeHtml(page.title)}</title>` +
    `<link rel="canonical" href="${escapeHtml(canonical)}">` +
    `<style>${SLOT_CSS}${page.customCss ?? ""}</style></head>` +
    `<body>${body}</body></html>`;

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
