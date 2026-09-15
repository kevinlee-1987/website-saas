"use client";

import { useEffect, useState } from "react";
import { Button } from "@site-builder/ui";
import type { BlockNode, BlockType } from "@/lib/api";
import { BLOCK_REGISTRY, api } from "@/lib/api";
import { BlockPreview } from "./BlockPreview";
import { BlockPropsForm } from "./BlockPropsForm";
import { newBlock } from "./defaults";
import { BLOCK_CATEGORIES, BlockIcon } from "./block-catalog";
import { VariantThumb } from "./VariantThumb";

const LABEL: Record<string, string> = Object.fromEntries(
  BLOCK_REGISTRY.map((d) => [d.type, d.label]),
);

// 已接入「变体渲染」的区块(其变体切换才真正改版式)。随 Phase 1 各批推进逐步加入。
const VARIANT_ENABLED = new Set<string>([
  "features", "cta", "faq", "testimonials", "gallery",
  "imageText", "pricing", "team", "logoWall", "hero",
  "productGrid", "blogList", "stats", "steps", "banner",
]);

// 可视化区块编辑器(Elementor 风格,左右两栏):
//   左 = 区块库(按分类的图标块,可搜索);选中某区块时切换为该区块的设置面板(带返回)。
//   右 = 实时画布:点块即选中,悬浮工具条可上移/下移/复制/删除,所见即所得。
// blocks 受控,变更通过 onChange 上抛页面/文章/产品编辑器统一保存。
export function BlockEditor({
  blocks,
  onChange,
}: {
  blocks: BlockNode[];
  onChange: (blocks: BlockNode[]) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(blocks[0]?.id ?? null);
  const [mode, setMode] = useState<"insert" | "settings">(
    blocks.length ? "settings" : "insert",
  );
  const [deleted, setDeleted] = useState<{ block: BlockNode; index: number } | null>(null);
  const [q, setQ] = useState("");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  // 一键换风格(草稿态):弹层 / 加载 / 候选 blocks / 错误。
  const [styleOpen, setStyleOpen] = useState(false);
  const [restyling, setRestyling] = useState(false);
  const [restyleDraft, setRestyleDraft] = useState<BlockNode[] | null>(null);
  const [restyleErr, setRestyleErr] = useState<string | null>(null);

  const selected = blocks.find((b) => b.id === selectedId) ?? null;
  const selectedDef = selected
    ? BLOCK_REGISTRY.find((d) => d.type === selected.type) ?? null
    : null;

  // 选中项丢失(被删)时回到区块库,避免设置面板悬空。
  useEffect(() => {
    if (mode === "settings" && !selected) setMode("insert");
  }, [mode, selected]);

  function add(type: BlockType) {
    const b = newBlock(type);
    onChange([...blocks, b]);
    setSelectedId(b.id);
    setMode("settings");
  }
  function select(id: string) {
    setSelectedId(id);
    setMode("settings");
  }
  function remove(id: string) {
    const index = blocks.findIndex((b) => b.id === id);
    if (index < 0) return;
    setDeleted({ block: structuredClone(blocks[index]), index });
    const next = blocks.filter((b) => b.id !== id);
    onChange(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id ?? null);
      setMode(next.length ? "settings" : "insert");
    }
  }
  function duplicate(id: string) {
    const i = blocks.findIndex((b) => b.id === id);
    if (i < 0) return;
    const copy: BlockNode = { ...structuredClone(blocks[i]), id: crypto.randomUUID() };
    onChange([...blocks.slice(0, i + 1), copy, ...blocks.slice(i + 1)]);
    setSelectedId(copy.id);
    setMode("settings");
  }
  function move(id: string, dir: -1 | 1) {
    const i = blocks.findIndex((b) => b.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }
  function updateProps(id: string, props: Record<string, unknown>) {
    onChange(blocks.map((b) => (b.id === id ? { ...b, props } : b)));
  }
  function setVariant(id: string, variant: string) {
    onChange(blocks.map((b) => (b.id === id ? { ...b, variant } : b)));
  }
  // 一键换风格:把当前 blocks + 风格意图发后端,返草稿(只重排+换变体,文案不动),预览后采用/丢弃。
  const STYLE_PRESETS = ["专业蓝", "科技深色", "暖色亲和", "大胆现代", "极简留白"];
  async function runRestyle(style: string) {
    setStyleOpen(false);
    setRestyleErr(null);
    setRestyling(true);
    try {
      const res = await api.aiRestyle({ blocks, style });
      setRestyleDraft(res.blocks);
    } catch (e) {
      setRestyleErr(e instanceof Error ? e.message : "换风格失败,请稍后重试");
    } finally {
      setRestyling(false);
    }
  }
  function acceptRestyle() {
    if (restyleDraft) {
      onChange(restyleDraft);
      setSelectedId(restyleDraft[0]?.id ?? null);
    }
    setRestyleDraft(null);
  }
  function discardRestyle() {
    setRestyleDraft(null);
  }

  // 拖拽排序:把 fromId 移到 toId 之前。
  function reorder(fromId: string, toId: string) {
    const from = blocks.findIndex((b) => b.id === fromId);
    if (from < 0) return;
    const next = [...blocks];
    const [moved] = next.splice(from, 1);
    const to = next.findIndex((b) => b.id === toId);
    if (to < 0) return;
    next.splice(to, 0, moved);
    onChange(next);
  }

  const query = q.trim().toLowerCase();

  return (
    <div className="grid gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* 左:区块库 / 设置面板 */}
      <div className="self-start overflow-hidden rounded-xl border border-border bg-surface-2 lg:sticky lg:top-4">
        {mode === "settings" && selected && selectedDef ? (
          <div>
            <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
              <button
                type="button"
                onClick={() => setMode("insert")}
                className="inline-flex items-center gap-1 text-xs font-medium text-text-soft transition hover:text-text"
              >
                ← 区块库
              </button>
              <span className="truncate text-xs font-semibold text-text">{selectedDef.label}</span>
            </div>
            <div className="max-h-[72vh] overflow-y-auto p-3">
              {/* 版式变体:看缩略图/标签选一个,零参数(仅对已接入变体渲染的区块显示) */}
              {VARIANT_ENABLED.has(selected.type) && selectedDef.variants.length > 1 && (
                <div className="mb-4">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-soft">
                    版式变体
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {selectedDef.variants.map((v) => {
                      const active = (selected.variant ?? selectedDef.variants[0].id) === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          title={v.label}
                          onClick={() => setVariant(selected.id, v.id)}
                          className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 transition-colors ${
                            active
                              ? "border-brand bg-brand/10 text-brand"
                              : "border-border bg-surface text-text-soft hover:border-brand/50 hover:text-text"
                          }`}
                        >
                          <span
                            className={`flex h-8 w-full items-center justify-center rounded ${
                              active ? "bg-brand/10" : "bg-surface-2"
                            }`}
                          >
                            <VariantThumb type={selected.type} variantId={v.id} />
                          </span>
                          <span className="w-full truncate text-center text-[10px] leading-tight">
                            {v.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <BlockPropsForm
                block={selected}
                def={selectedDef}
                onChange={(props) => updateProps(selected.id, props)}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-4 w-full text-red-500 hover:text-red-400"
                onClick={() => remove(selected.id)}
              >
                删除此区块
              </Button>
            </div>
          </div>
        ) : (
          <div>
            <div className="border-b border-border p-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="搜索区块…"
                className="h-9 w-full rounded-lg border border-border bg-surface px-3 text-sm text-text outline-none transition-colors focus:border-brand"
              />
            </div>
            <div className="max-h-[72vh] space-y-5 overflow-y-auto p-3">
              {BLOCK_CATEGORIES.map((cat) => {
                const types = cat.types.filter(
                  (t) =>
                    !query ||
                    (LABEL[t] ?? "").toLowerCase().includes(query) ||
                    t.toLowerCase().includes(query),
                );
                if (types.length === 0) return null;
                return (
                  <div key={cat.key}>
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-soft">
                      {cat.label}
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {types.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => add(t)}
                          title={LABEL[t]}
                          className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-lg border border-border bg-surface p-2 text-text-soft transition hover:border-brand hover:text-brand hover:shadow-card"
                        >
                          <BlockIcon type={t} />
                          <span className="text-center text-[10px] leading-tight text-text">
                            {LABEL[t]}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 右:实时画布(顶部 PC / 手机 预览切换 + 一键换风格,滚动时吸顶常驻) */}
      <div className="space-y-2">
        <div className="sticky top-0 z-20 flex items-center justify-between gap-2 rounded-lg bg-surface-2/85 px-1.5 py-1 backdrop-blur">
          {/* 左:一键换风格(只重排版式+换变体,文案不动;草稿态采用/丢弃) */}
          <div className="relative">
            <button
              type="button"
              disabled={blocks.length === 0 || restyling || !!restyleDraft}
              onClick={() => setStyleOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-text-soft transition-colors hover:text-brand disabled:cursor-not-allowed disabled:opacity-50"
            >
              ✦ {restyling ? "换风格中…" : "换风格"}
            </button>
            {styleOpen && (
              <div className="absolute left-0 top-full z-30 mt-1 w-44 rounded-xl border border-border bg-surface p-2 shadow-card">
                <p className="px-1 pb-1 text-[11px] text-text-soft">挑一种气质(文案不变)</p>
                {STYLE_PRESETS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => runRestyle(s)}
                    className="block w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-text transition-colors hover:bg-surface-2 hover:text-brand"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
          {deleted && <Button size="sm" variant="ghost" onClick={() => {
            if (!blocks.some((b) => b.id === deleted.block.id)) {
              const next = [...blocks];
              next.splice(Math.min(deleted.index, next.length), 0, deleted.block);
              onChange(next); setSelectedId(deleted.block.id); setMode("settings");
            }
            setDeleted(null);
          }}>撤销删除区块</Button>}
          {/* 右:设备预览切换 */}
          <div className="flex items-center gap-1">
            <DeviceBtn active={device === "desktop"} onClick={() => setDevice("desktop")}>
              电脑
            </DeviceBtn>
            <DeviceBtn active={device === "mobile"} onClick={() => setDevice("mobile")}>
              手机
            </DeviceBtn>
          </div>
        </div>

        {restyleErr && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-500">
            {restyleErr}
          </div>
        )}

        {/* 换风格草稿条:预览候选版式,采用或丢弃(只动版式,文案图片不变) */}
        {restyleDraft && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-brand/30 bg-brand/10 px-3 py-2 text-xs">
            <span className="text-text">AI 换风格预览 —— 只动了版式与顺序,文案/图片未改</span>
            <span className="flex shrink-0 gap-2">
              <Button type="button" size="sm" onClick={acceptRestyle}>
                采用
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={discardRestyle}>
                丢弃
              </Button>
            </span>
          </div>
        )}

        <div className="min-h-[440px] overflow-auto rounded-xl border border-border bg-canvas">
          {blocks.length === 0 ? (
            <div className="grid h-full min-h-[440px] place-items-center p-10 text-center text-sm text-text-soft">
              从左侧区块库点选区块,即可添加到这里实时编辑。
            </div>
          ) : (
            <div
              className={
                device === "mobile" ? "mx-auto w-[390px] max-w-full border-x border-border" : ""
              }
            >
              {restyleDraft ? (
                // 草稿预览:只读渲染候选版式(不可选中/编辑,等用户采用/丢弃)。
                <BlockPreview
                  blocks={restyleDraft}
                  selectedId={null}
                  onSelect={() => {}}
                />
              ) : (
                <BlockPreview
                  blocks={blocks}
                  selectedId={selectedId}
                  onSelect={select}
                  onMove={move}
                  onDuplicate={duplicate}
                  onRemove={remove}
                  onReorder={reorder}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DeviceBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
        active ? "bg-brand text-brand-fg" : "bg-surface-2 text-text-soft hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}
