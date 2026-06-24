"use client";

import { InsufficientCreditsError } from "@/lib/api";

// Friendly message shown anywhere an AI action hits 402.
export const AI_INSUFFICIENT_MSG = "AI 额度不足，请联系平台充值";

// Prominent warning shown on the usage 看板 / Topbar pill when lowCredits=true.
export const AI_LOW_CREDITS_MSG = "额度偏低，请联系平台充值";

// Frontend fallback threshold for the Topbar pill when the backend `lowCredits`
// field is unavailable (e.g. balance fetched via /admin/ai/balance only). The
// usage 看板 always prefers the backend `lowCredits` flag from usage-summary.
export const AI_LOW_CREDITS_THRESHOLD = 20;

// Human labels for AiFeature codes. Shared by the Topbar usage list, the tenant
// usage 看板 and the platform report so feature names stay consistent.
export const AI_FEATURE_LABEL: Record<string, string> = {
  content: "内容生成",
  seo: "SEO 生成",
  topic: "文章选题",
  product_opt: "产品优化",
  translate: "多语言翻译",
  site_gen: "整站生成",
  image: "AI 生图",
  chat: "访客聊天",
  agent: "AI 助手",
};

export function aiFeatureLabel(feature: string): string {
  return AI_FEATURE_LABEL[feature] ?? feature;
}

// Map a caught error from any AI call to a user-facing toast message:
// 402 -> the friendly "联系平台充值" line; everything else -> backend message.
export function aiErrorMessage(e: unknown): string {
  if (e instanceof InsufficientCreditsError) return AI_INSUFFICIENT_MSG;
  return e instanceof Error ? e.message : "AI 请求失败";
}

// Tiny pub/sub so the Topbar credit badge refetches its balance right after any
// AI action spends credits, without threading callbacks through every page.
const EVT = "sb:ai-credits-changed";

export function notifyAiCreditsChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(EVT));
}

export function onAiCreditsChanged(handler: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVT, handler);
  return () => window.removeEventListener(EVT, handler);
}
