"use client";
import { Button } from "@site-builder/ui";

export function AiContentDraft({ value, busy, onAccept, onDiscard, onUndo }: {
  value: string | null; busy: boolean; onAccept: () => void; onDiscard: () => void; onUndo?: () => void;
}) {
  return <>
    {value !== null && <section className="my-3 space-y-2 rounded-lg border border-brand/30 p-3" aria-label="AI 正文草稿">
      <p className="text-sm" role="status">{busy ? "正在生成候选正文，原文已保留…" : "候选正文尚未采用，请检查后再替换原文。"}</p>
      <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-sm">{value}</pre>
      <div className="flex gap-2"><Button size="sm" disabled={busy || !value.trim()} onClick={onAccept}>采用正文</Button><Button size="sm" variant="ghost" disabled={busy} onClick={onDiscard}>丢弃候选</Button></div>
    </section>}
    {onUndo && <Button size="sm" variant="ghost" onClick={onUndo}>撤销采用 AI 正文</Button>}
  </>;
}
