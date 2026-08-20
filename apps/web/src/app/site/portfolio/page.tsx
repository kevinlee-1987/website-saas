import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { api, resolvePublicTenantSlug, mediaSrc, mediaSrcSet } from "@/lib/api";
import type { PublicPortfolioListItem, PortfolioIndustryStat } from "@/lib/api";
import { siteMetaContext } from "@/lib/site/list-meta";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams?: Promise<{ lang?: string | string[] }>;
}): Promise<Metadata> {
  const { name, canonicalBase } = await siteMetaContext(searchParams);
  return {
    title: `案例 · ${name}`,
    description: `${name} 交付过的项目与工程业绩`,
    alternates: { canonical: `${canonicalBase}/site/portfolio` },
  };
}

// Server component:案例列表首屏直出(SEO 需要案例正文之外的结构化信息可被抓取)。
// 站点未启用 portfolio 模块时 API 返回 404 → 这里渲染空态而不是崩掉整页。
export default async function PortfolioListPage({
  searchParams,
}: {
  searchParams?: Promise<{ industry?: string; lang?: string; page?: string }>;
}) {
  const sp = (await searchParams) ?? {};
  const host = (await headers()).get("host");
  const tenantSlug = resolvePublicTenantSlug(host);

  let items: PublicPortfolioListItem[] = [];
  let industries: PortfolioIndustryStat[] = [];
  let total = 0;
  let available = true;

  try {
    const [list, inds] = await Promise.all([
      api.getPublicPortfolio(tenantSlug, {
        industry: sp.industry,
        lang: sp.lang,
        page: Number.parseInt(sp.page ?? "", 10) || 1,
        pageSize: 24,
      }),
      api.getPublicPortfolioIndustries(tenantSlug),
    ]);
    items = list.items;
    total = list.total;
    industries = inds;
  } catch {
    available = false;
  }

  return (
    <div className="mx-auto max-w-6xl py-4">
        <header className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-text">案例与业绩</h1>
          <p className="mt-2 text-text-soft">
            {available && total > 0
              ? `已交付 ${total} 个项目`
              : "我们交付过的项目"}
          </p>
        </header>

        {industries.length > 0 && (
          <nav className="mb-8 flex flex-wrap gap-2" aria-label="按行业筛选">
            <Link
              href="/site/portfolio"
              className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                !sp.industry
                  ? "border-brand bg-brand/10 text-brand"
                  : "border-border text-text-soft hover:text-text"
              }`}
            >
              全部
            </Link>
            {industries.map((i) => (
              <Link
                key={i.industry}
                href={`/site/portfolio?industry=${encodeURIComponent(i.industry)}`}
                className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                  sp.industry === i.industry
                    ? "border-brand bg-brand/10 text-brand"
                    : "border-border text-text-soft hover:text-text"
                }`}
              >
                {i.industry}({i.count})
              </Link>
            ))}
          </nav>
        )}

        {items.length === 0 ? (
          <p className="rounded-2xl border border-border p-12 text-center text-text-soft">
            暂无案例。
          </p>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <Link
                key={item.id}
                href={`/site/portfolio/${item.slug}`}
                className="group block h-full"
              >
                <article className="site-card site-lift flex h-full flex-col overflow-hidden">
                  {item.coverImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={mediaSrc(item.coverImage)}
                      srcSet={mediaSrcSet(item.coverImageSrcset)}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      alt={item.title}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
                    />
                  ) : (
                    <div className="site-mesh grid aspect-[4/3] place-items-center bg-canvas">
                      <span className="text-3xl font-bold text-brand">
                        {item.title.slice(0, 1)}
                      </span>
                    </div>
                  )}
                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <h2 className="line-clamp-2 font-semibold text-text transition-colors group-hover:text-brand">
                      {item.title}
                    </h2>
                    {item.summary && (
                      <p className="line-clamp-2 text-sm text-text-soft">{item.summary}</p>
                    )}
                    <dl className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-2 text-xs text-text-soft">
                      {item.industry && <dd>{item.industry}</dd>}
                      {item.location && <dd>· {item.location}</dd>}
                      {item.year && <dd>· {item.year}</dd>}
                      {item.scale && <dd>· {item.scale}</dd>}
                    </dl>
                  </div>
                </article>
              </Link>
            ))}
          </div>
        )}
    </div>
  );
}
