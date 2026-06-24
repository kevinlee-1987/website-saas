import Link from "next/link";
import { api, mediaSrc } from "@/lib/api";
import type { BlogListProps, PublicPostListItem } from "@/lib/api";
import { PostCard } from "@/components/site/PostCard";
import { Reveal } from "@/components/site/Reveal";
import { formatDate } from "@/lib/site/format";

// 文章列表(server component)。变体:cards(卡片网格)/ list(横排清单)/ magazine(首篇大图)。
export async function BlockBlogList({
  props,
  variant = "cards",
  tenantSlug,
  lang,
}: {
  props: BlogListProps;
  variant?: string;
  tenantSlug?: string;
  lang?: string;
}) {
  const limit = props.limit ?? 6;
  let items: PublicPostListItem[] = [];
  try {
    const res = await api.getPublicPosts({ tenantSlug, lang, pageSize: limit, page: 1 });
    items = res.items.slice(0, limit);
  } catch {
    items = [];
  }

  const heading = props.heading && (
    <Reveal>
      <h2 className="mb-10 text-3xl font-bold tracking-tight text-text">{props.heading}</h2>
    </Reveal>
  );

  if (items.length === 0) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
        {heading}
        <p className="text-sm text-text-soft">暂无文章。</p>
      </section>
    );
  }

  if (variant === "list") {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:py-24">
        {heading}
        <div className="divide-y divide-border">
          {items.map((p) => (
            <Link key={p.id} href={`/site/blog/${p.slug}`} className="group flex gap-4 py-5">
              {p.coverImage && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaSrc(p.coverImage)} alt="" className="h-20 w-28 shrink-0 rounded-lg object-cover" loading="lazy" />
              )}
              <div className="min-w-0">
                <h3 className="font-semibold text-text transition-colors group-hover:text-brand">{p.title}</h3>
                {p.excerpt && <p className="mt-1 line-clamp-2 text-sm text-text-soft">{p.excerpt}</p>}
                {p.publishedAt && <p className="mt-1 text-xs text-text-soft">{formatDate(p.publishedAt)}</p>}
              </div>
            </Link>
          ))}
        </div>
      </section>
    );
  }

  if (variant === "magazine") {
    const [lead, ...rest] = items;
    return (
      <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
        {heading}
        <Reveal>
          <Link href={`/site/blog/${lead.slug}`} className="group grid items-center gap-6 md:grid-cols-2">
            <div className="overflow-hidden rounded-2xl border border-border">
              {lead.coverImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaSrc(lead.coverImage)} alt="" className="aspect-[16/10] w-full object-cover" loading="lazy" />
              ) : (
                <div className="aspect-[16/10] w-full bg-brand/8" />
              )}
            </div>
            <div>
              <h3 className="text-2xl font-bold text-text transition-colors group-hover:text-brand sm:text-3xl">{lead.title}</h3>
              {lead.excerpt && <p className="mt-3 leading-relaxed text-text-soft">{lead.excerpt}</p>}
            </div>
          </Link>
        </Reveal>
        {rest.length > 0 && (
          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {rest.map((p, i) => (
              <Reveal key={p.id} delay={(i % 3) * 60}>
                <PostCard post={p} />
              </Reveal>
            ))}
          </div>
        )}
      </section>
    );
  }

  // cards(默认)
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
      {heading}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((p, i) => (
          <Reveal key={p.id} delay={(i % 3) * 60}>
            <PostCard post={p} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}
