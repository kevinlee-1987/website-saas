"use client";

import Link from "next/link";
import type { PublicPostListItem } from "@/lib/api";
import { mediaSrc, mediaSrcSet } from "@/lib/api";
import { formatDate } from "@/lib/site/format";
import { SiteImage } from "@/components/site/SiteImage";
import { useT } from "@/components/site/SiteLangProvider";

export function PostCard({ post }: { post: PublicPostListItem }) {
  const t = useT();
  return (
    <Link href={`/site/blog/${post.slug}`} className="group block">
      <div className="site-card site-lift h-full overflow-hidden">
        {post.coverImage && (
          // 封面挂了就整块不要,别在卡片顶上留一行 alt 原文当标题(见 SiteImage)。
          <SiteImage
            src={mediaSrc(post.coverImage)}
            srcSet={mediaSrcSet(post.coverImageSrcset)}
            sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
            alt={post.title}
            fallback={null}
            className="aspect-[16/9] w-full object-cover"
          />
        )}
        <div className="p-6">
        {(post.author || post.publishedAt) && (
          <p className="text-xs text-text-soft">
            {[post.author, post.publishedAt ? formatDate(post.publishedAt) : null]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
        <h3 className="mt-1 line-clamp-2 text-lg font-semibold text-text transition-colors group-hover:text-brand">
          {post.title}
        </h3>
        {post.excerpt && (
          <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-text-soft">{post.excerpt}</p>
        )}
        <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand">
          {t("post.readMore")}
          <span className="transition-transform duration-300 [transition-timing-function:var(--site-ease)] group-hover:translate-x-0.5">→</span>
        </span>
        </div>
      </div>
    </Link>
  );
}
