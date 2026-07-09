"use client";

import { cn } from "@site-builder/ui";

// 按功能的消耗分布:每功能一行 label + 品牌色横条 + 数值。
// 单一色相(长度编码量级),避免给 9 种 AI 功能配分类色板;文案永远直接标注,不靠颜色传义。
export interface UsageMeterItem {
  key: string;
  label: string;
  value: number;
  detail?: string; // 右侧附注,如 "12 次"
}

export function UsageMeter({ items, className }: { items: UsageMeterItem[]; className?: string }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  const total = items.reduce((s, i) => s + i.value, 0);
  return (
    <div className={cn("space-y-2", className)}>
      {items.map((it) => {
        const pct = total > 0 ? Math.round((it.value / total) * 100) : 0;
        return (
          <div key={it.key} className="grid grid-cols-[7rem_1fr_auto] items-center gap-3 text-sm">
            <span className="truncate text-text">{it.label}</span>
            <span className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
              <span
                className="block h-full rounded-full bg-brand"
                style={{ width: `${Math.max((it.value / max) * 100, 2)}%` }}
              />
            </span>
            <span className="whitespace-nowrap text-xs text-text-soft">
              <span className="font-mono text-text">{it.value}</span> credits · {pct}%
              {it.detail ? ` · ${it.detail}` : ""}
            </span>
          </div>
        );
      })}
    </div>
  );
}
