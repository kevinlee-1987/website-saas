"use client";

import { useRef, useState } from "react";
import { Button, Input } from "@site-builder/ui";
import { api, mediaSrc } from "@/lib/api";
import type { ProductDocument } from "@/lib/api";

// 文档/规格书上传输入:选 PDF → 走媒体后端(api.uploadMedia,multipart,后端放行 application/pdf)
// → 加入 documents: {name,url}[]。name 默认取文件名,可改;列表项可改名/删除。
// 复用 LocalUploadButton 的上传思路,但 accept="application/pdf"。后端未放行时上传报错,UI 提示。
const MAX_BYTES = 20 * 1024 * 1024; // 20MB,文档比图片略宽

export function DocumentUploadInput({
  value,
  onChange,
}: {
  value: ProductDocument[];
  onChange: (docs: ProductDocument[]) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (fileRef.current) fileRef.current.value = ""; // 允许重复选同一文件
    if (!file) return;
    setError(null);
    if (file.type !== "application/pdf") {
      setError("仅支持 PDF 文档");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`文档不能超过 ${(MAX_BYTES / 1024 / 1024).toFixed(0)}MB`);
      return;
    }
    setUploading(true);
    try {
      const asset = await api.uploadMedia(file, file.name);
      // 文件名去掉 .pdf 扩展名作默认显示名。
      const name = file.name.replace(/\.pdf$/i, "");
      onChange([...value, { name, url: asset.url }]);
    } catch (err) {
      setError((err as Error).message || "上传失败（后端可能尚未放行 PDF）");
    } finally {
      setUploading(false);
    }
  }

  function patch(i: number, p: Partial<ProductDocument>) {
    onChange(value.map((d, j) => (j === i ? { ...d, ...p } : d)));
  }
  function remove(i: number) {
    onChange(value.filter((_, j) => j !== i));
  }

  return (
    <div className="space-y-2">
      {value.map((doc, i) => (
        <div key={i} className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-center">
          <Input
            placeholder="文档名称，如 产品规格书"
            value={doc.name}
            onChange={(e) => patch(i, { name: e.target.value })}
          />
          <a
            href={mediaSrc(doc.url)}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate text-xs text-brand hover:underline"
          >
            预览
          </a>
          <Button variant="ghost" size="sm" onClick={() => remove(i)}>
            删除
          </Button>
        </div>
      ))}
      <div>
        <input
          ref={fileRef}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={onPick}
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={uploading}
          onClick={() => fileRef.current?.click()}
        >
          上传 PDF 文档
        </Button>
        {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
      </div>
    </div>
  );
}
