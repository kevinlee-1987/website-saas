"use client";

import { useEffect, useState } from "react";
import { Button, Input } from "@site-builder/ui";
import { api, mediaSrc } from "@/lib/api";
import type { MediaAssetDto } from "@/lib/api";
import { LocalUploadButton } from "@/components/admin/LocalUploadButton";

// 多图输入:从媒体库挑选 + URL 直填,可加多张/删除/排序。值统一存为 URL 数组,
// 首张为主图。渲染端用 mediaSrc() 处理相对/绝对 URL。媒体库懒加载(首次展开才拉)。
export function ProductImagesInput({
  value,
  onChange,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [media, setMedia] = useState<MediaAssetDto[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (!open || media !== null) return;
    setLoading(true);
    api
      .getMedia()
      .then(setMedia)
      .catch(() => setMedia([]))
      .finally(() => setLoading(false));
  }, [open, media]);

  function add(u: string) {
    const next = u.trim();
    if (!next || value.includes(next)) return;
    onChange([...value, next]);
  }

  function remove(i: number) {
    onChange(value.filter((_, j) => j !== i));
  }

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= value.length) return;
    const next = [...value];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  }

  return (
    <div className="space-y-3">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {value.map((u, i) => (
            <div
              key={`${u}-${i}`}
              className="relative w-24 overflow-hidden rounded-xl border border-border bg-surface-2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaSrc(u)} alt="" className="h-24 w-24 object-cover" />
              {i === 0 && (
                <span className="absolute left-1 top-1 rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-medium text-white">
                  主图
                </span>
              )}
              <div className="flex items-center justify-between gap-1 px-1 py-1">
                <div className="flex gap-0.5">
                  <button
                    type="button"
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                    className="rounded px-1 text-xs text-text-soft hover:text-text disabled:opacity-30"
                    aria-label="左移"
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    disabled={i === value.length - 1}
                    onClick={() => move(i, 1)}
                    className="rounded px-1 text-xs text-text-soft hover:text-text disabled:opacity-30"
                    aria-label="右移"
                  >
                    →
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => remove(i)}
                  className="rounded px-1 text-xs text-red-500 hover:text-red-600"
                  aria-label="删除"
                >
                  删除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://… 或 /uploads/… 后回车添加"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(url);
              setUrl("");
            }
          }}
        />
        <Button
          type="button"
          variant="secondary"
          size="md"
          className="shrink-0"
          onClick={() => {
            add(url);
            setUrl("");
          }}
        >
          添加 URL
        </Button>
        <LocalUploadButton
          label="本地上传"
          onUploaded={(asset) => {
            add(asset.url); // 上传后加入图片数组(去重在 add 内)
            setMedia((m) => (m ? [asset, ...m] : m)); // 已展开的媒体库即时同步
          }}
        />
        <Button type="button" variant="secondary" size="md" className="shrink-0" onClick={() => setOpen((o) => !o)}>
          媒体库
        </Button>
      </div>

      {open && (
        <div className="rounded-xl border border-border bg-surface-2 p-3">
          {loading ? (
            <p className="text-xs text-text-soft">加载中…</p>
          ) : media && media.length > 0 ? (
            <div className="grid grid-cols-4 gap-2">
              {media.map((m) => {
                const picked = value.includes(m.url);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => (picked ? onChange(value.filter((u) => u !== m.url)) : add(m.url))}
                    className={
                      "relative overflow-hidden rounded-lg border hover:border-brand " +
                      (picked ? "border-brand ring-2 ring-brand" : "border-border")
                    }
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={mediaSrc(m.url)} alt={m.alt ?? ""} className="h-16 w-full object-cover" />
                    {picked && (
                      <span className="absolute right-1 top-1 rounded bg-brand px-1 text-[10px] text-white">
                        ✓
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-text-soft">媒体库为空，可在「媒体」页上传后再来选择。</p>
          )}
        </div>
      )}
    </div>
  );
}
