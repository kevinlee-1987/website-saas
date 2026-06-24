// SSE (text/event-stream) consumption for the two streaming AI endpoints:
//   POST /site/ai-chat/stream      (public; X-Tenant-Slug only, no Authorization)
//   POST /admin/ai/content/stream  (EDITOR+; Bearer + X-Tenant-Slug)
//
// Both stream逐 token `data: {"delta":"..."}`, end with `event: done` +
// `data: {creditsConsumed, cancelled?, moderated?}`, and surface failures as
// `event: error` + `data: {message}`. We parse the raw byte stream via
// fetch + response.body.getReader() — EventSource can't POST a body or set
// headers — and split frames on the SSE blank-line separator (\n\n).
//
// Auth headers mirror real.ts: chat uses getPublicTenantSlug() with NO
// Authorization; content uses the租户 Bearer token + X-Tenant-Slug. AbortSignal
// is threaded straight into fetch so the「停止」button can cut the stream while
// keeping whatever has already been appended.

import { API_BASE } from "./config";
import { getToken, getTenantSlug } from "./session";
import { getPublicTenantSlug } from "./public-tenant";
import type { AiChatDto, AiGenerateContentDto } from "./types";

// done meta: creditsConsumed is always present; cancelled/moderated only on the
// content stream. Callers use creditsConsumed to refresh the balance badge.
export interface StreamDoneMeta {
  creditsConsumed?: number;
  cancelled?: boolean;
  moderated?: boolean;
}

export interface StreamHandlers {
  onDelta: (text: string) => void;
  onDone: (meta: StreamDoneMeta) => void;
  onError: (message: string) => void;
}

// Parse one SSE frame ("event: x\n" + one-or-more "data: ..." lines) and
// dispatch to handlers. `event: done` / `event: error` carry a JSON data line;
// a plain data frame (no event) is a delta chunk.
function dispatchFrame(frame: string, handlers: StreamHandlers): void {
  let eventName: string | undefined;
  const dataLines: string[] = [];
  for (const rawLine of frame.split("\n")) {
    const line = rawLine.replace(/\r$/, "");
    if (line.startsWith("event:")) {
      eventName = line.slice(6).trim();
    } else if (line.startsWith("data:")) {
      // SSE strips a single leading space after the colon.
      dataLines.push(line.slice(5).replace(/^ /, ""));
    }
    // ignore comments (":...") / id: / retry: — backend never emits them
  }
  if (dataLines.length === 0 && !eventName) return;
  const dataStr = dataLines.join("\n");

  if (eventName === "done") {
    let meta: StreamDoneMeta = {};
    try {
      meta = dataStr ? (JSON.parse(dataStr) as StreamDoneMeta) : {};
    } catch {
      /* tolerate a bodyless done */
    }
    handlers.onDone(meta);
    return;
  }
  if (eventName === "error") {
    let message = "AI 服务暂不可用";
    try {
      const parsed = JSON.parse(dataStr) as { message?: string };
      if (parsed?.message) message = parsed.message;
    } catch {
      if (dataStr) message = dataStr;
    }
    handlers.onError(message);
    return;
  }
  // default: a delta chunk { delta: "..." }
  if (!dataStr) return;
  try {
    const parsed = JSON.parse(dataStr) as { delta?: string };
    if (parsed?.delta) handlers.onDelta(parsed.delta);
  } catch {
    /* skip a malformed frame rather than abort the whole stream */
  }
}

// Core: POST to an SSE endpoint and pump frames to handlers until the stream
// ends (done/error/EOF) or the signal aborts. Resolves when the stream is fully
// consumed; never throws for abort (the caller keeps partial content).
async function consumeSse(
  path: string,
  body: unknown,
  headers: Record<string, string>,
  handlers: StreamHandlers,
  signal: AbortSignal,
): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal,
      cache: "no-store",
    });
  } catch (e) {
    // Network failure or abort during the initial request.
    if (signal.aborted) return;
    throw e instanceof Error ? e : new Error("网络错误");
  }

  // Pre-flight HTTP errors (e.g. content/stream 402 额度不足) arrive before the
  // stream opens — surface the backend message via onError, then stop.
  if (!res.ok) {
    let message = `请求失败 (${res.status})`;
    try {
      const data = await res.json();
      message = data?.message ?? data?.error ?? message;
    } catch {
      /* keep default */
    }
    handlers.onError(message);
    return;
  }

  if (!res.body) {
    handlers.onError("浏览器不支持流式响应");
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      // Frames are separated by a blank line. Keep the trailing partial frame.
      let sep: number;
      while ((sep = buffer.indexOf("\n\n")) !== -1) {
        const frame = buffer.slice(0, sep);
        buffer = buffer.slice(sep + 2);
        if (frame.trim()) dispatchFrame(frame, handlers);
      }
    }
    // Flush any trailing frame that lacked a final blank line.
    const tail = (buffer + decoder.decode()).trim();
    if (tail) dispatchFrame(tail, handlers);
  } catch (e) {
    // Abort while reading is expected (停止 button) — swallow it.
    if (signal.aborted) return;
    throw e instanceof Error ? e : new Error("读取流失败");
  } finally {
    try {
      await reader.cancel();
    } catch {
      /* already closed */
    }
  }
}

// 公开访客客服流式: 无 Authorization, 仅 X-Tenant-Slug (mirror api.aiChat)。
export function streamAiChat(
  dto: AiChatDto,
  handlers: StreamHandlers,
  signal: AbortSignal,
  tenantSlug?: string,
): Promise<void> {
  return consumeSse(
    "/site/ai-chat/stream",
    dto,
    { "X-Tenant-Slug": tenantSlug ?? getPublicTenantSlug() },
    handlers,
    signal,
  );
}

// 后台内容生成流式: Bearer 租户 token + X-Tenant-Slug (mirror api.aiContent)。
export function streamAiContent(
  dto: AiGenerateContentDto,
  handlers: StreamHandlers,
  signal: AbortSignal,
): Promise<void> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const slug = getTenantSlug();
  if (slug) headers["X-Tenant-Slug"] = slug;
  return consumeSse("/admin/ai/content/stream", dto, headers, handlers, signal);
}
