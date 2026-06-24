import type { BadgeTone } from "@site-builder/ui";
import type { PublishStatus, QuoteStatus, OrderStatus } from "@/lib/api";

// ---- publish status (products + posts share the same state machine) ----
export const PUBLISH_LABEL: Record<PublishStatus, string> = {
  DRAFT: "草稿",
  SCHEDULED: "定时",
  PUBLISHED: "已发布",
  ARCHIVED: "已下架",
};

export const PUBLISH_TONE: Record<PublishStatus, BadgeTone> = {
  DRAFT: "neutral",
  SCHEDULED: "info",
  PUBLISHED: "success",
  ARCHIVED: "warning",
};

// Legal forward/back transitions. PUBLISHED can't jump straight to SCHEDULED.
export const PUBLISH_TRANSITIONS: Record<PublishStatus, PublishStatus[]> = {
  DRAFT: ["PUBLISHED", "SCHEDULED"],
  SCHEDULED: ["PUBLISHED", "DRAFT"],
  PUBLISHED: ["ARCHIVED"],
  ARCHIVED: ["DRAFT", "PUBLISHED"],
};

// ---- quote lifecycle ----
export const QUOTE_LABEL: Record<QuoteStatus, string> = {
  PENDING: "待报价",
  QUOTED: "已报价",
  ACCEPTED: "已接受",
  REJECTED: "已拒绝",
};

export const QUOTE_TONE: Record<QuoteStatus, BadgeTone> = {
  PENDING: "warning",
  QUOTED: "info",
  ACCEPTED: "success",
  REJECTED: "danger",
};

// ---- order lifecycle ----
export const ORDER_FLOW: OrderStatus[] = [
  "DRAFT",
  "SUBMITTED",
  "CONFIRMED",
  "SHIPPED",
  "COMPLETED",
];

export const ORDER_LABEL: Record<OrderStatus, string> = {
  DRAFT: "草稿",
  SUBMITTED: "已提交",
  CONFIRMED: "已确认",
  SHIPPED: "已发货",
  COMPLETED: "已完成",
};

export const ORDER_TONE: Record<OrderStatus, BadgeTone> = {
  DRAFT: "neutral",
  SUBMITTED: "info",
  CONFIRMED: "brand",
  SHIPPED: "warning",
  COMPLETED: "success",
};

// Orders only move forward one step at a time.
export function nextOrderStatus(s: OrderStatus): OrderStatus | null {
  const i = ORDER_FLOW.indexOf(s);
  return i >= 0 && i < ORDER_FLOW.length - 1 ? ORDER_FLOW[i + 1] : null;
}
