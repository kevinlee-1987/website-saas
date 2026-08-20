import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import {
  api,
  NotFoundError,
  resolvePublicTenantSlug,
  mediaSrc,
  mediaSrcSet,
} from "@/lib/api";
import type { PublicPortfolioDetail } from "@/lib/api";
import { Markdown } from "@/components/site/Markdown";
import { JsonLd } from "@/components/site/JsonLd";
import { siteCanonical } from "@/lib/site/list-meta";

export const dynamic = "force-dynamic";

async function fetchItem(slug: string, lang?: string): Promise<PublicPortfolioDetail | null> {
  const host = (await headers()).get("host");
  const tenantSlug = resolvePublicTenantSlug(host);
  try {
    return await api.getPublicPortfolioItem(slug, tenantSlug, lang);
  } catch (e) {
    // 模块未启用 → 404;不存在/未发布 → 404。都当成"这个页面没有"。
    if (e instanceof NotFoundError) return null;
    return null;
  }
}

function langOf(sp: Record<string, string | string[] | undefined> | undefined): string | undefined {
  const v = sp?.lang;
  return typeof v === "string" && v ? v : undefined;
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { slug } = await params;
  const item = await fetchItem(slug, langOf(await (searchParams ?? Promise.resolve(undefined))));
  if (!item) return { title: "案例不存在" };
  return {
    title: item.seo?.metaTitle ?? item.title,
    description: item.seo?.metaDesc ?? item.summary,
    robots: item.seo?.noIndex ? { index: false, follow: false } : undefined,
    alternates: {
      canonical: item.seo?.canonicalUrl ?? (await siteCanonical(`/site/portfolio/${slug}`)),
    },
    openGraph: item.coverImage ? { images: [mediaSrc(item.coverImage)] } : undefined,
  };
}

export default async function PortfolioDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const item = await fetchItem(slug, langOf(await (searchParams ?? Promise.resolve(undefined))));
  if (!item) notFound();

  // 结构化数据:案例本质是"创作/项目",用 CreativeWork 比 Article 更贴切。
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: item.title,
    description: item.summary,
    dateCreated: item.year ? String(item.year) : undefined,
    locationCreated: item.location ? { "@type": "Place", name: item.location } : undefined,
    image: item.coverImage ? mediaSrc(item.coverImage) : undefined,
  };

  const facts: Array<[string, string | undefined]> = [
    ["客户", item.client],
    ["行业", item.industry],
    ["地区", item.location],
    ["年份", item.year ? String(item.year) : undefined],
    ["规模", item.scale],
  ];

  return (
    <article className="mx-auto max-w-3xl py-4">
      <JsonLd data={jsonLd} />

      <nav className="text-sm text-text-soft">
        <Link href="/site/portfolio" className="hover:text-text">
          案例与业绩
        </Link>
        <span className="mx-1.5">/</span>
        <span className="text-text">{item.title}</span>
      </nav>

      <h1 className="mt-3 text-3xl font-bold tracking-tight text-text">{item.title}</h1>
      {item.summary && <p className="mt-2 text-lg text-text-soft">{item.summary}</p>}

      {item.coverImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mediaSrc(item.coverImage)}
          srcSet={mediaSrcSet(item.coverImageSrcset)}
          sizes="(max-width: 768px) 100vw, 768px"
          alt={item.title}
          className="mt-6 aspect-[16/9] w-full rounded-2xl border border-border object-cover"
        />
      )}

      {facts.some(([, v]) => !!v) && (
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 rounded-2xl border border-border p-5 sm:grid-cols-3">
          {facts
            .filter(([, v]) => !!v)
            .map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-text-soft">{k}</dt>
                <dd className="mt-0.5 font-medium text-text">{v}</dd>
              </div>
            ))}
        </dl>
      )}

      {item.content && (
        <div className="mt-8">
          <Markdown content={item.content} />
        </div>
      )}

      {item.images && item.images.length > 0 && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {item.images.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${src}-${i}`}
              src={mediaSrc(src)}
              alt={`${item.title} 图 ${i + 1}`}
              loading="lazy"
              className="w-full rounded-xl border border-border object-cover"
            />
          ))}
        </div>
      )}
    </article>
  );
}
