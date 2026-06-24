"use client";

import { useEffect, useState } from "react";
import { Button, Input } from "@site-builder/ui";
import { api, mediaSrc } from "@/lib/api";
import type { MediaAssetDto } from "@/lib/api";
import { LocalUploadButton } from "@/components/admin/LocalUploadButton";

// 图片字段输入:URL 直填 + 从媒体库挑选。值统一存为 MediaAsset.url(相对 /uploads 或绝对 URL),
// 渲染端用 mediaSrc() 处理。媒体库懒加载(首次展开才拉)。
export function MediaPickerInput({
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
        <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://… 或 /uploads/…" />
        <LocalUploadButton
          label="本地上传"
          onUploaded={(asset) => {
            onChange(asset.url); // 上传后即选中
            setMedia((m) => (m ? [asset, ...m] : m)); // 已展开的媒体库即时同步
          }}
        />
        <Button type="button" variant="secondary" size="md" className="shrink-0" onClick={() => setOpen((o) => !o)}>
          媒体库
        </Button>
      </div>
      {value && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mediaSrc(value)} alt="preview" className="h-20 rounded-lg border border-border object-cover" />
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
            <p className="text-xs text-text-soft">媒体库为空，可在「媒体」页上传后再来选择。</p>
          )}
        </div>
      )}
    </div>
  );
}
