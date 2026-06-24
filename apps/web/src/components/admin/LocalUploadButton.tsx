"use client";

import { useRef, useState } from "react";
import { Button } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { MediaAssetDto } from "@/lib/api";

// 可复用「本地上传」按钮:选图片 → 走媒体后端(api.uploadMedia,multipart)→ 回调返回新资产 url。
// 自带上传中态、前端类型/大小校验、错误提示。上传成功的图同时进入媒体库,后续可复用。
// 用在:① MediaPickerInput(区块 image 字段)② ProductImagesInput ③ 文章封面图。
const MAX_BYTES = 10 * 1024 * 1024; // 10MB,前端先挡,避免无谓上传

export function LocalUploadButton({
  onUploaded,
  label = "本地上传",
  size = "md",
  variant = "secondary",
  className,
}: {
  onUploaded: (asset: MediaAssetDto) => void;
  label?: string;
  size?: "sm" | "md";
  variant?: "primary" | "secondary" | "ghost" | "danger";
  className?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (fileRef.current) fileRef.current.value = ""; // 允许重复选同一文件
    if (!file) return;
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("仅支持图片文件");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`图片不能超过 ${(MAX_BYTES / 1024 / 1024).toFixed(0)}MB`);
      return;
    }
    setUploading(true);
    try {
      const asset = await api.uploadMedia(file, file.name);
      onUploaded(asset);
    } catch (err) {
      setError((err as Error).message || "上传失败");
    } finally {
      setUploading(false);
    }
  }

  // relative + inline-flex: 按钮自身参与外层 flex 行对齐;错误提示绝对定位到按钮下方,
  // 不撑高所在行(避免与同行 Input/其它按钮错位)。
  return (
    <div className={`relative inline-flex shrink-0 ${className ?? ""}`}>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPick} />
      <Button
        type="button"
        variant={variant}
        size={size}
        loading={uploading}
        className="whitespace-nowrap"
        onClick={() => fileRef.current?.click()}
      >
        {label}
      </Button>
      {error && (
        <p className="absolute left-0 top-full mt-1 whitespace-nowrap text-xs text-red-500">
          {error}
        </p>
      )}
    </div>
  );
}
