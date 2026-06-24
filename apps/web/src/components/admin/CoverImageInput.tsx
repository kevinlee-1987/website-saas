"use client";

import { useEffect, useState } from "react";
import { Button, Input } from "@site-builder/ui";
import { api, mediaSrc } from "@/lib/api";
import type { MediaAssetDto } from "@/lib/api";
import { LocalUploadButton } from "@/components/admin/LocalUploadButton";

// 单图输入(封面/特色图):本地上传 + URL 直填 + 媒体库选择。值统一存为 MediaAsset.url。
// 与 MediaPickerInput 类似,但带「清除」与略大的预览(封面语义)。媒体库懒加载。
export function CoverImageInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (url: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [media, setMedia] = useState<MediaAssetDto[] | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || media !== null) return;
    setLoading(true);
    api
      .getMedia()
      .then(setMedia)
      .catch(() => setMedia([]))
      .finally(() => setLoading(false));
  }, [open, media]);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://… 或 /uploads/…"
        />
        <LocalUploadButton
          label="本地上传"
          onUploaded={(asset) => {
            onChange(asset.url);
            setMedia((m) => (m ? [asset, ...m] : m));
          }}
        />
        <Button type="button" variant="secondary" size="md" className="shrink-0" onClick={() => setOpen((o) => !o)}>
          媒体库
        </Button>
        {value && (
          <Button type="button" variant="ghost" size="md" className="shrink-0" onClick={() => onChange("")}>
            清除
          </Button>
        )}
      </div>
      {value && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mediaSrc(value)}
          alt="cover preview"
          className="aspect-[16/9] w-full max-w-sm rounded-xl border border-border object-cover"
        />
      )}
      {open && (
        <div className="rounded-xl border border-border bg-surface-2 p-3">
          {loading ? (
            <p className="text-xs text-text-soft">加载中…</p>
          ) : media && media.length > 0 ? (
            <div className="grid grid-cols-4 gap-2">
              {media.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onChange(m.url);
                    setOpen(false);
                  }}
                  className="overflow-hidden rounded-lg border border-border hover:border-brand"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={mediaSrc(m.url)} alt={m.alt ?? ""} className="h-16 w-full object-cover" />
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-soft">媒体库为空，可在「媒体」页上传，或直接用上方「本地上传」。</p>
          )}
        </div>
      )}
    </div>
  );
}
