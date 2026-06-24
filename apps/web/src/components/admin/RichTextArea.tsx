"use client";

import { useEffect, useRef } from "react";
import { Textarea } from "@site-builder/ui";

// 富文本编辑器(基于 Markdown):工具条 + textarea。
// 选中文字后点工具条按钮即在光标处插入/包裹 Markdown 语法;内容仍是 markdown,
// 前台用 react-markdown 渲染(与现有管线一致,零新依赖、XSS 安全)。
type Edit = { text: string; selStart: number; selEnd: number };

export function RichTextArea({
  value,
  onChange,
  rows = 8,
  maxLength,
  placeholder,
  disabled = false,
}: {
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const pending = useRef<{ start: number; end: number } | null>(null);

  // 工具条改写内容后,值经 onChange 回流再渲染;渲染后恢复选区/光标。
  useEffect(() => {
    if (pending.current && ref.current) {
      const { start, end } = pending.current;
      ref.current.focus();
      ref.current.setSelectionRange(start, end);
      pending.current = null;
    }
  });

  function apply(fn: (v: string, s: number, e: number) => Edit) {
    const el = ref.current;
    if (!el) return;
    const { text, selStart, selEnd } = fn(value, el.selectionStart, el.selectionEnd);
    pending.current = { start: selStart, end: selEnd };
    onChange(text);
  }

  // 行内包裹(加粗/斜体/代码):有选区则包裹,无选区插入占位。
  function wrap(marker: string, ph: string) {
    apply((v, s, e) => {
      const sel = v.slice(s, e) || ph;
      const text = v.slice(0, s) + marker + sel + marker + v.slice(e);
      const selStart = s + marker.length;
      return { text, selStart, selEnd: selStart + sel.length };
    });
  }

  // 行首前缀(标题/列表/引用):对选区涉及的整行加前缀(先剥旧前缀,避免叠加)。
  function linePrefix(prefix: string | ((i: number) => string)) {
    apply((v, s, e) => {
      const lineStart = v.lastIndexOf("\n", s - 1) + 1;
      let lineEnd = v.indexOf("\n", e);
      if (lineEnd === -1) lineEnd = v.length;
      const block = v.slice(lineStart, lineEnd);
      const newBlock = block
        .split("\n")
        .map((ln, i) => {
          const p = typeof prefix === "function" ? prefix(i) : prefix;
          const stripped = ln.replace(/^(#{1,6}\s|[-*]\s|\d+\.\s|>\s)/, "");
          return p + stripped;
        })
        .join("\n");
      const text = v.slice(0, lineStart) + newBlock + v.slice(lineEnd);
      return { text, selStart: lineStart, selEnd: lineStart + newBlock.length };
    });
  }

  function link() {
    apply((v, s, e) => {
      const sel = v.slice(s, e) || "链接文字";
      const insert = `[${sel}](https://)`;
      const text = v.slice(0, s) + insert + v.slice(e);
      const urlPos = s + sel.length + 3; // 落在 () 内的 https://
      return { text, selStart: urlPos, selEnd: urlPos + 8 };
    });
  }

  return (
    <div
      className={
        "overflow-hidden rounded-xl border border-border bg-surface-2 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/40" +
        (disabled ? " pointer-events-none opacity-60" : "")
      }
    >
      <div className="flex flex-wrap items-center gap-0.5 border-b border-border px-1.5 py-1">
        <Tb onClick={() => linePrefix("## ")} title="标题">H2</Tb>
        <Tb onClick={() => linePrefix("### ")} title="小标题">H3</Tb>
        <Sep />
        <Tb onClick={() => wrap("**", "加粗文字")} title="加粗">
          <span className="font-bold">B</span>
        </Tb>
        <Tb onClick={() => wrap("*", "斜体文字")} title="斜体">
          <span className="italic">I</span>
        </Tb>
        <Tb onClick={() => wrap("`", "code")} title="行内代码">
          <span className="font-mono">{"<>"}</span>
        </Tb>
        <Sep />
        <Tb onClick={() => linePrefix("- ")} title="无序列表">• 列表</Tb>
        <Tb onClick={() => linePrefix((i) => `${i + 1}. `)} title="有序列表">1. 列表</Tb>
        <Tb onClick={() => linePrefix("> ")} title="引用">引用</Tb>
        <Tb onClick={link} title="插入链接">链接</Tb>
      </div>
      <Textarea
        ref={ref}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-none border-0 bg-transparent text-sm focus:ring-0"
      />
    </div>
  );
}

// onMouseDown preventDefault:点工具条不夺走 textarea 选区。
function Tb({
  onClick,
  title,
  children,
}: {
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="rounded px-2 py-1 text-xs font-medium text-text-soft transition-colors hover:bg-surface hover:text-text"
    >
      {children}
    </button>
  );
}

function Sep() {
  return <span className="mx-1 h-4 w-px bg-border" aria-hidden />;
}
