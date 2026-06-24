import type { BadgeTone } from "@site-builder/ui";

// 门户报价 status 是自由字符串(后端 QuoteStatus),这里把已知值映射成中文 + 色调,
// 未知值回退中性。集中一处,所有门户 chip 跟随。
const LABEL: Record<string, string> = {
  PENDING: "待报价",
  QUOTED: "已报价",
  ACCEPTED: "已接受",
  REJECTED: "已拒绝",
};

const TONE: Record<string, BadgeTone> = {
  PENDING: "warning",
  QUOTED: "info",
  ACCEPTED: "success",
  REJECTED: "danger",
};

export function portalQuoteLabel(status: string): string {
  return LABEL[status] ?? status;
}

export function portalQuoteTone(status: string): BadgeTone {
  return TONE[status] ?? "neutral";
}
