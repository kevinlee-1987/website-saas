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
//
// 限流:这条路径是**服务端代理**,API 那边 @Throttle 是按 req.ip 计桶的 —— 不把访客 IP
// 转发过去的话,API 看到的永远是 web 服务器自己的 IP,于是全平台所有租户的无 JS 提交
// 共用同一个 20 次/分钟的桶:一个人刷满,其他所有访客的询盘都被 429,而页面只会说
// "提交失败,请检查必填项"。浏览器 JS 路径直连 API 不受影响,所以这是本路径独有的坑。
//
// ⚠️ 这条转发只有在 API 侧设了 TRUST_PROXY 时才生效(Express 不信任代理就不看 XFF,
// req.ip 仍是 web 服务器的 IP)。本机实测过两种配置:
//   TRUST_PROXY=1 → 访客 A 打满 20 次后,访客 B 第一次提交仍然成功(桶按人分开);
//   不设         → A 打满之后 B 直接被拒(和修复前一模一样)。
// 也就是说 TRUST_PROXY 漏配时本修复完全无效且**不会有任何报错**,只是询盘继续悄悄丢。

// 取访客真实 IP:web 自己也在反代/CDN 之后,取 XFF 最左一跳(最接近客户端的那个);
// 都没有则不转发(宁可退回旧行为,也不编一个 IP 出来污染限流桶)。
function clientIpOf(req: NextRequest): string | undefined {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || undefined;
}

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
    await api.submitForm(slug, { data }, tenantSlug, clientIpOf(req));
    dest.searchParams.set("sb_sent", slug);
  } catch {
    dest.searchParams.set("sb_err", slug);
  }
  return NextResponse.redirect(dest, 303);
}
