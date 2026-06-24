"use client";

import { useState } from "react";
import { Button, Field, Input, Select, Textarea } from "@site-builder/ui";
import type { BlockDef, BlockFieldDef, BlockNode } from "@/lib/api";
import { api } from "@/lib/api";
import { MediaPickerInput } from "./MediaPickerInput";
import { RichTextArea } from "@/components/admin/RichTextArea";

// 选中块的属性表单:完全按该 type 的 BlockDef.fields 自动生成。
// 字段值写回 block.props[key]。list 字段值是对象数组(每项 {子字段key: value})。
export function BlockPropsForm({
  block,
  def,
  onChange,
}: {
  block: BlockNode;
  def: BlockDef;
  onChange: (props: Record<string, unknown>) => void;
}) {
  function setField(key: string, value: unknown) {
    onChange({ ...block.props, [key]: value });
  }

  return (
    <div className="space-y-4">
      {def.fields.map((f) => (
        <Field key={f.key} label={f.label} hint={hintFor(f)}>
          <FieldInput
            field={f}
            value={block.props[f.key]}
            onChange={(v) => setField(f.key, v)}
            blockType={def.type}
          />
        </Field>
      ))}
    </div>
  );
}

function hintFor(f: BlockFieldDef): string | undefined {
  if (f.type === "list") return f.max ? `最多 ${f.max} 项` : undefined;
  if (f.type === "url") return "站内 /路径 或 http(s) 链接";
  if (f.maxLength) return `最多 ${f.maxLength} 字`;
  return undefined;
}

function FieldInput({
  field,
  value,
  onChange,
  blockType,
}: {
  field: BlockFieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
  blockType?: string;
}) {
  // 文本类字段统一挂 ✦AI 草稿态助手(text/textarea/markdown)。
  const ai = (
    <AiTextAssist
      fieldLabel={field.label}
      blockType={blockType}
      current={asStr(value)}
      maxLen={field.maxLength}
      onApply={(t) => onChange(t)}
    />
  );
  switch (field.type) {
    case "markdown":
      // 富文本(Markdown):工具条 + textarea。
      return (
        <div>
          <RichTextArea
            rows={8}
            maxLength={field.maxLength}
            value={asStr(value)}
            onChange={(v) => onChange(v)}
          />
          {ai}
        </div>
      );
    case "textarea":
      return (
        <div>
          <Textarea
            rows={3}
            maxLength={field.maxLength}
            value={asStr(value)}
            onChange={(e) => onChange(e.target.value)}
          />
          {ai}
        </div>
      );
    case "image":
      return <MediaPickerInput value={asStr(value)} onChange={onChange} />;
    case "number":
      return (
        <Input
          type="number"
          min={1}
          max={field.max}
          value={value === undefined || value === null ? "" : String(value)}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
        />
      );
    case "select":
      return (
        <Select value={asStr(value)} onChange={(e) => onChange(e.target.value)}>
          {(field.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      );
    case "list":
      return <ListInput field={field} value={value} onChange={onChange} blockType={blockType} />;
    case "text":
      // 文本字段:输入框 + ✦AI 助手。
      return (
        <div>
          <Input maxLength={field.maxLength} value={asStr(value)} onChange={(e) => onChange(e.target.value)} />
          {ai}
        </div>
      );
    case "url":
    default:
      // url 等非文案字段不挂 ✦AI。
      return (
        <Input maxLength={field.maxLength} value={asStr(value)} onChange={(e) => onChange(e.target.value)} />
      );
  }
}

// 字段级 ✦AI 草稿态助手:一键生成该字段草稿(零参数,用 字段名+区块类型+当前值 当语境),
// 草稿出来后 采用 / 重试 / 丢弃。文案不直接覆盖,需用户确认。
function AiTextAssist({
  fieldLabel,
  blockType,
  current,
  maxLen,
  onApply,
}: {
  fieldLabel: string;
  blockType?: string;
  current: string;
  maxLen?: number;
  onApply: (text: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function gen() {
    setLoading(true);
    setErr(null);
    try {
      const res = await api.aiComposeField({ fieldLabel, blockType, current, maxLen });
      setDraft(res.text);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "AI 生成失败,请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-1">
      {draft === null ? (
        <button
          type="button"
          onClick={gen}
          disabled={loading}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-text-soft transition-colors hover:text-brand disabled:opacity-50"
        >
          ✦ {loading ? "AI 生成中…" : current.trim() ? "AI 润色" : "AI 写一段"}
        </button>
      ) : (
        <div className="rounded-lg border border-brand/30 bg-brand/5 p-2">
          <p className="whitespace-pre-wrap text-xs text-text">{draft || "(空)"}</p>
          <div className="mt-2 flex gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onApply(draft);
                setDraft(null);
              }}
            >
              采用
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={gen}>
              {loading ? "…" : "重试"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)}>
              丢弃
            </Button>
          </div>
        </div>
      )}
      {err && <p className="mt-1 text-[11px] text-red-500">{err}</p>}
    </div>
  );
}

function ListInput({
  field,
  value,
  onChange,
  blockType,
}: {
  field: BlockFieldDef;
  value: unknown;
  onChange: (v: unknown) => void;
  blockType?: string;
}) {
  const items = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
  const itemFields = field.itemFields ?? [];
  const atMax = field.max != null && items.length >= field.max;

  function update(i: number, key: string, v: unknown) {
    const next = items.map((it, idx) => (idx === i ? { ...it, [key]: v } : it));
    onChange(next);
  }
  function add() {
    onChange([...items, {}]);
  }
  function remove(i: number) {
    onChange(items.filter((_, idx) => idx !== i));
  }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }

  return (
    <div className="space-y-3">
      {items.map((it, i) => (
        <div key={i} className="rounded-xl border border-border bg-surface-2 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-text-soft">第 {i + 1} 项</span>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded px-1 text-text-soft disabled:opacity-30 hover:text-text">
                ↑
              </button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} className="rounded px-1 text-text-soft disabled:opacity-30 hover:text-text">
                ↓
              </button>
              <button type="button" onClick={() => remove(i)} className="rounded px-1 text-red-500 hover:text-red-400">
                删除
              </button>
            </div>
          </div>
          <div className="space-y-2">
            {itemFields.map((sub) => (
              <Field key={sub.key} label={sub.label}>
                <FieldInput
                  field={sub}
                  value={it[sub.key]}
                  onChange={(v) => update(i, sub.key, v)}
                  blockType={blockType}
                />
              </Field>
            ))}
          </div>
        </div>
      ))}
      <Button type="button" variant="secondary" size="sm" onClick={add} disabled={atMax}>
        + 添加一项{atMax ? "(已达上限)" : ""}
      </Button>
    </div>
  );
}

function asStr(v: unknown): string {
  return typeof v === "string" ? v : "";
}
