import Link from 'next/link';
import { mediaSrc, mediaSrcSet } from '@/lib/api';
import type { PublicPostListItem } from '@/lib/api';
import { formatDate } from '@/lib/site/format';

// 营销站的文章卡(纯服务端)。租户站的 PostCard 依赖 SiteLangProvider(client hook),
// 这里不复用:营销博客只有中文、没有语言切换器。
export function MarketingPostCard({ post }: { post: PublicPostListItem }) {
  const date = formatDate(post.publishedAt);
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface-2 transition-colors hover:border-brand/40"
    >
      {post.coverImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mediaSrc(post.coverImage)}
          srcSet={mediaSrcSet(post.coverImageSrcset)}
          sizes="(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 90vw"
          alt={post.title}
          loading="lazy"
          className="aspect-[16/9] w-full border-b border-border object-cover"
        />
      ) : null}
      <div className="flex flex-1 flex-col p-6">
        {date ? <p className="text-xs text-text-soft">{date}</p> : null}
        <h2 className="mt-2 text-lg font-semibold leading-snug text-text group-hover:text-brand">
          {post.title}
        </h2>
        {post.excerpt ? (
          <p className="mt-3 line-clamp-3 text-sm leading-7 text-text-soft">{post.excerpt}</p>
        ) : null}
        <span className="mt-auto pt-5 text-sm text-text-soft">阅读全文 ↗</span>
      </div>
    </Link>
  );
}
