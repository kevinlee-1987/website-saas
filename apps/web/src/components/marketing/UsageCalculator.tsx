"use client";

import { useState } from "react";

// AI 用量计算器（营销页交互件）。
// 仅做「估算展示」：给定 credits 预算，按每功能的估算单价反推可用次数。
// 单价对齐后端口径量级（credits 公式 = token × 档位倍率；生图固定 credits），
// 数字标注为「估算」，真实费率以平台配置为准。落地前可按 apps/api 实际公式校准。
const OPS = [
  { key: "site", label: "整站生成", unit: "次", per: 250, hint: "对话澄清 + 结构化生成一套站点" },
  { key: "translate", label: "页面翻译", unit: "页", per: 12, hint: "多语言版本批量填充" },
  { key: "image", label: "AI 生图", unit: "张", per: 20, hint: "Banner / 配图生成" },
] as const;

const PRESETS = [2000, 5000, 20000, 50000];

export function UsageCalculator() {
  const [credits, setCredits] = useState(5000);

  return (
    <div className="site-card p-6 sm:p-8">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-sm font-medium text-text-soft">预算（credits）</span>
        <span className="text-2xl font-bold tabular-nums text-text">
          {credits.toLocaleString()}
        </span>
      </div>

      <input
        type="range"
        min={1000}
        max={100000}
        step={1000}
        value={credits}
        onChange={(e) => setCredits(Number(e.target.value))}
        aria-label="AI 预算 credits"
        className="mt-4 w-full accent-brand"
        style={{ accentColor: "rgb(var(--brand))" }}
      />

      <div className="mt-3 flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setCredits(p)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              credits === p
                ? "bg-brand text-brand-fg"
                : "bg-surface-2 text-text-soft hover:text-text"
            }`}
          >
            {p.toLocaleString()}
          </button>
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {OPS.map((op) => {
          const count = Math.floor(credits / op.per);
          return (
            <div
              key={op.key}
              className="rounded-xl p-4"
              style={{ background: "rgb(var(--brand) / 0.06)", outline: "1px solid var(--site-ring-brand)", outlineOffset: "-1px" }}
            >
              <div className="text-sm text-text-soft">{op.label}</div>
              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-3xl font-extrabold tabular-nums text-text">
                  ≈ {count.toLocaleString()}
                </span>
                <span className="text-sm text-text-soft">{op.unit}</span>
              </div>
              <div className="mt-2 text-xs text-text-soft/80">{op.hint}</div>
            </div>
          );
        })}
      </div>

      <p className="mt-5 text-xs text-text-soft">
        * 估算值，便于直观感受。实际费率按 token 与功能档位计量、以平台配置为准；失败或明显错误结果不计费。
      </p>
    </div>
  );
}
