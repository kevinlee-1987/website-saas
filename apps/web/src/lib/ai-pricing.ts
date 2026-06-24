"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { AiPricingDto, AiFeature, AiFeatureRate } from "@/lib/api";

// 进程内单例缓存 + in-flight 去重: 多个费率提示同时挂载只打一次 GET /admin/ai/pricing。
// 充值审批后余额会变, 但费率(estCreditsPerCall)基本不变, 所以这里只缓存费率表;
// 余额另由 AiCreditsBadge / ai-credits 事件总线负责刷新。
let cache: AiPricingDto | null = null;
let inflight: Promise<AiPricingDto> | null = null;

export async function fetchAiPricing(): Promise<AiPricingDto> {
  if (cache) return cache;
  if (!inflight) {
    inflight = api
      .getAiPricing()
      .then((p) => {
        cache = p;
        return p;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

// 清掉缓存(例如平台改了 creditsPer1kTokens 后想强制重取)。当前无调用方, 留作扩展。
export function clearAiPricingCache(): void {
  cache = null;
}

// 读费率表(缓存优先)。返回 null = 尚未加载完。失败静默(费率提示是锦上添花, 不应阻断功能)。
export function useAiPricing(): AiPricingDto | null {
  const [pricing, setPricing] = useState<AiPricingDto | null>(cache);
  useEffect(() => {
    if (pricing) return;
    let alive = true;
    fetchAiPricing()
      .then((p) => {
        if (alive) setPricing(p);
      })
      .catch(() => {
        /* 静默: 提示缺失不影响功能 */
      });
    return () => {
      alive = false;
    };
  }, [pricing]);
  return pricing;
}

export function rateFor(
  pricing: AiPricingDto | null,
  feature: AiFeature,
): AiFeatureRate | undefined {
  return pricing?.features.find((f) => f.feature === feature);
}
