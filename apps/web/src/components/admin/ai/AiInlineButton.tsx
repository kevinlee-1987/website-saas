"use client";

import * as React from "react";
import { Button, cn } from "@site-builder/ui";
import { AiRateHint } from "@/components/admin/AiRateHint";
import type { AiFeature } from "@/lib/api";

// AI 入口统一状态机(spec 9/4.4):idle → 生成中(可停止) → [草稿 → 采用/重试/丢弃]。
// 此前该状态机散落在 BlockPropsForm.AiTextAssist、posts/products 的生成按钮等 4+ 处,
// 这里收编为两件套:
//   AiInlineButton — 触发/生成中/停止,带 ✦ 识别符与费率提示;appearance:
//     "button"(工具条,secondary Button) / "link"(字段级小字链接)
//   AiDraftCard   — 草稿态容器(虚线品牌边界,明确"未采用"),采用/重试/丢弃三动作

export interface AiInlineButtonProps {
  label: string;
  busyLabel?: string;
  feature?: AiFeature; // 传入则在按钮旁显示 ≈N credits 费率提示
  busy: boolean;
  disabled?: boolean;
  onTrigger: () => void;
  onStop?: () => void; // 流式场景传入,busy 时显示「停止」
  appearance?: "button" | "link";
  className?: string;
}

export function AiInlineButton({
  label,
  busyLabel = "AI 生成中…",
  feature,
  busy,
  disabled,
  onTrigger,
  onStop,
  appearance = "button",
  className,
}: AiInlineButtonProps) {
  if (appearance === "link") {
    return (
      <span className={cn("inline-flex items-center gap-1.5", className)}>
        <button
          type="button"
          onClick={onTrigger}
          disabled={busy || disabled}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-text-soft transition-colors hover:text-brand disabled:opacity-50"
        >
          ✦ {busy ? busyLabel : label}
        </button>
        {busy && onStop && (
          <button
            type="button"
            onClick={onStop}
            className="text-[11px] text-text-soft underline-offset-2 hover:text-text hover:underline"
          >
            停止
          </button>
        )}
        {feature && <AiRateHint feature={feature} />}
      </span>
    );
  }
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <Button type="button" variant="secondary" size="sm" loading={busy} disabled={disabled} onClick={onTrigger}>
        ✦ {busy ? busyLabel : label}
      </Button>
      {busy && onStop && (
        <Button type="button" variant="ghost" size="sm" onClick={onStop}>
          停止
        </Button>
      )}
      {feature && <AiRateHint feature={feature} />}
    </span>
  );
}

export interface AiDraftCardProps {
  busy?: boolean; // 重试中
  onAdopt: () => void;
  onRetry?: () => void;
  onDiscard: () => void;
  children: React.ReactNode; // 草稿内容预览
  className?: string;
}

export function AiDraftCard({ busy, onAdopt, onRetry, onDiscard, children, className }: AiDraftCardProps) {
  return (
    <div className={cn("rounded-lg border border-dashed border-brand/40 bg-brand/5 p-2", className)}>
      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-brand">✦ AI 草稿 · 未采用</p>
      {children}
      <div className="mt-2 flex gap-2">
        <Button type="button" size="sm" onClick={onAdopt}>
          采用
        </Button>
        {onRetry && (
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onRetry}>
            {busy ? "…" : "重试"}
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={onDiscard}>
          丢弃
        </Button>
      </div>
    </div>
  );
}
