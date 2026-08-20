import { USE_MOCK } from "./config";
import { mockClient } from "./mock";
import { realClient } from "./real";
import type { ApiClient } from "./client.types";

// THE single switch. Everything in the UI imports `api` from here.
// To go live: set NEXT_PUBLIC_USE_MOCK=0 in apps/web/.env.local and restart dev.
export const api: ApiClient = USE_MOCK ? mockClient : realClient;

export { USE_MOCK, API_BASE, mediaSrc, mediaSrcSet } from "./config";
export { NotFoundError, InsufficientCreditsError, UnauthorizedError } from "./real";
export {
  getPublicTenantSlug,
  publicTenantHeaders,
  resolvePublicTenantSlug,
} from "./public-tenant";
// SSE 流式 AI 消费(逐 token):客服聊天 + 后台内容生成。非流式 api.* 仍作兜底。
export { streamAiChat, streamAiContent } from "./stream";
export type { StreamHandlers, StreamDoneMeta } from "./stream";
// 买家门户(第三身份)会话工具: 门户页/Provider 读写独立 customer token。
export {
  getCustomerToken,
  getCustomer,
  setCustomerSession,
  clearCustomerSession,
} from "./session";
export type { ApiClient, PublicListQuery } from "./client.types";
export * from "./types";
