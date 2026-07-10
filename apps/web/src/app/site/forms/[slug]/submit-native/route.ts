import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { api } from "@/lib/api";
import { resolvePublicTenantSlug } from "@/lib/api/public-tenant";

// custom 页(无 JS)里原生 <form> 的提交落点。解析 form-encoded → 调现有 submitForm(JSON)→
// POST-redirect-GET 回跳到来源页(?sb_sent / ?sb_err),让无 JS 用户也能提交并看到结果。
// 同源(与 custom 页同域)→ 满足 CSP form-action 'self';租户由 host 解析(与页面一致)。
//
// 安全:_next 仅允许站内相对路径(防开放重定向);data 交给 form.service 按字段定义强校验清洗;
// _* 控制字段不入 data;提交端点本就是公开匿名(限流防刷)。

function safeNext(next: string): string {
  // 仅允许 /site/ 开头的站内相对路径(排除 //host 协议相对的开放重定向)。
  if (/^\/site\//.test(next) && !next.startsWith("//")) return next;
  return "/site";
}

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ slug: string }> },
): Promise<Response> {
  const { slug } = await ctx.params;
  const tenantSlug = resolvePublicTenantSlug(req.headers.get("host"));

  // 原生表单为 application/x-www-form-urlencoded;用 URLSearchParams 解析(可靠、无 formData 怪癖)。
  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return NextResponse.redirect(new URL("/site", req.url), 303);
  }
  const params = new URLSearchParams(raw);

  const next = safeNext(params.get("_next") ?? "/site");
  const data: Record<string, string> = {};
  for (const [k, v] of params.entries()) {
    if (k.startsWith("_")) continue; // _next 等控制字段不入 data
    data[k] = v;
  }

  const dest = new URL(next, req.url);
  try {
    await api.submitForm(slug, { data }, tenantSlug);
    dest.searchParams.set("sb_sent", slug);
  } catch {
    dest.searchParams.set("sb_err", slug);
  }
  return NextResponse.redirect(dest, 303);
}
