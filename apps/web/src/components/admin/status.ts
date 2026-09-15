import type { BadgeTone } from "@site-builder/ui";
import type {
  PublishStatus,
  QuoteStatus,
  OrderStatus,
  LeadStage,
  LeadSource,
  LeadActivityType,
} from "@/lib/api";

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
  DRAFT: ["PUBLISHED", "SCHEDULED", "ARCHIVED"],
  SCHEDULED: ["PUBLISHED", "DRAFT", "ARCHIVED"],
  PUBLISHED: ["PUBLISHED", "ARCHIVED", "DRAFT"],
  ARCHIVED: ["DRAFT"],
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

// ---- CRM 线索(节点 7.2)----
export const LEAD_STAGE_LABEL: Record<LeadStage, string> = {
  NEW: "新线索",
  CONTACTED: "已联系",
  QUALIFIED: "已确认意向",
  QUOTED: "已报价",
  WON: "赢单",
  LOST: "丢单",
};

export const LEAD_STAGE_TONE: Record<LeadStage, BadgeTone> = {
  NEW: "neutral",
  CONTACTED: "info",
  QUALIFIED: "brand",
  QUOTED: "warning",
  WON: "success",
  LOST: "danger",
};

export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  FORM: "表单询盘",
  QUOTE: "询价单",
  MANUAL: "手工录入",
};

export const LEAD_ACTIVITY_LABEL: Record<LeadActivityType, string> = {
  CREATED: "建单",
  NOTE: "备注",
  STAGE_CHANGE: "阶段变更",
  OWNER_CHANGE: "负责人变更",
};
