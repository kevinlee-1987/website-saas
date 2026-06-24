"use client";

import { useAiPricing, rateFor } from "@/lib/ai-pricing";
import type { AiFeature } from "@/lib/api";

// 轻量费率提示: 在 AI 动作按钮旁显示「≈N credits」。数据走 useAiPricing 缓存,
// 整页只打一次 GET /admin/ai/pricing。加载中或取数失败时静默不渲染(不阻断功能)。
export function AiRateHint({
  feature,
  className,
}: {
  feature: AiFeature;
  className?: string;
}) {
  const pricing = useAiPricing();
  const rate = rateFor(pricing, feature);
  if (!rate) return null;
  const unit = rate.mode === "image" ? " / 张" : " / 次";
  return (
    <span
      className={
        "inline-flex items-center gap-1 rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-[11px] text-text-soft " +
        (className ?? "")
      }
      title={
        rate.mode === "image"
          ? "按张计价的估算单价"
          : "典型用量估算，实际按 token 计费"
      }
    >
      <span className="font-semibold text-brand">≈{rate.estCreditsPerCall}</span>
      <span>credits{unit}</span>
    </span>
  );
}
