"use client";

import { useState } from "react";

// 会自己收场的图片。
//
// 前台的图基本都是租户自己传的或外链的:链接失效、图床被墙、对象存储权限改了 ——
// 都会让 <img> 退化成"一个破图标 + 一行 alt 原文"。产品栅格里那行文字会以
// 完全不同的字号字色出现在卡片正中,像页面出了故障。
//
// 所以这里在 onError 时**整个换掉 <img>**,渲染调用方给的占位内容(通常是首字母色块),
// 而不是让浏览器去展示 alt。alt 仍然写在 img 上,读屏和 SEO 不受影响。
export function SiteImage({
  src,
  srcSet,
  sizes,
  alt,
  className,
  loading = "lazy",
  fallback,
}: {
  src: string;
  srcSet?: string;
  sizes?: string;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
  fallback: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      srcSet={srcSet}
      sizes={sizes}
      alt={alt}
      loading={loading}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
