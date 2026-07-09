"use client";

import * as React from "react";
import { cn } from "../lib/cn";

// 受控 Tab 切换,统一后台两种既有形态:
//   pill      — 描边胶囊按钮组(列表页状态筛选:全部/草稿/已发布/回收站)
//   segmented — 底座内嵌分段控件(站点&主题页的配置分区)
// 只负责切换 UI,内容区由调用方按 value 自行渲染(保持与现有页面一致的用法)。

export interface TabItem<T extends string = string> {
  value: T;
  label: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps<T extends string = string> {
  items: ReadonlyArray<TabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  variant?: "pill" | "segmented";
  className?: string;
}

export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  variant = "pill",
  className,
}: TabsProps<T>) {
  const segmented = variant === "segmented";
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex flex-wrap gap-1",
        segmented && "rounded-xl border border-border bg-surface-2 p-1",
        !segmented && "gap-2",
        className,
      )}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={item.disabled}
            onClick={() => onChange(item.value)}
            className={cn(
              "text-sm transition-colors disabled:pointer-events-none disabled:opacity-50",
              segmented
                ? cn(
                    "rounded-lg px-4 py-1.5 font-medium",
                    active ? "bg-surface text-text shadow-sm" : "text-text-soft hover:text-text",
                  )
                : cn(
                    "rounded-lg border px-3 py-1.5",
                    active
                      ? "border-brand bg-brand/10 font-medium text-brand"
                      : "border-border bg-surface text-text-soft hover:text-text",
                  ),
            )}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
