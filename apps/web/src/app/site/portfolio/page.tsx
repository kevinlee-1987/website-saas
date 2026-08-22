import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { api, resolvePublicTenantSlug, mediaSrc, mediaSrcSet } from "@/lib/api";
import type { PublicPortfolioListItem, PortfolioIndustryStat } from "@/lib/api";
import { siteMetaContext } from "@/lib/site/list-meta";
import { st } from "@/lib/site/i18n";
import { SiteImage } from "@/components/site/SiteImage";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;

export async function generateMetadata({
  searchParams,
}: {
  searchParams?: Promise<{ lang?: string | string[] }>;
}): Promise<Metadata> {
  const { lang, name, canonicalBase } = await siteMetaContext(searchParams);
  return {
    title: `${st(lang, "portfolio.title")} · ${name}`,
    description: `${name} — ${st(lang, "portfolio.lead")}`,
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
  // 这页整页原来是写死的中文。做外贸的站点,英文买家点进"案例"看到一屏中文,
  // 前面几页攒下的信任在这里全丢了 —— 案例恰恰是他最认真读的那一页。
  const { lang } = await siteMetaContext(
    searchParams as Promise<{ lang?: string | string[] }> | undefined,
  );

  const page = Math.max(1, Number.parseInt(sp.page ?? "", 10) || 1);

  let items: PublicPortfolioListItem[] = [];
  let industries: PortfolioIndustryStat[] = [];
  let total = 0;

  try {
    const [list, inds] = await Promise.all([
      api.getPublicPortfolio(tenantSlug, {
        industry: sp.industry,
        lang: sp.lang,
        page,
        pageSize: PAGE_SIZE,
      }),
      api.getPublicPortfolioIndustries(tenantSlug),
    ]);
    items = list.items;
    total = list.total;
    industries = inds;
  } catch {
    // portfolio 模块没开 / 接口异常:走空态,不要把整页打挂。
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // 翻页链接要**保留当前的行业筛选**,否则点下一页会悄悄跳回全部,
  // 用户以为自己还在看某个行业,其实早就串了。
  const pageHref = (n: number) => {
    const qs = new URLSearchParams();
    if (sp.industry) qs.set("industry", sp.industry);
    if (sp.lang) qs.set("lang", sp.lang);
    if (n > 1) qs.set("page", String(n));
    const q = qs.toString();
    return q ? `/site/portfolio?${q}` : "/site/portfolio";
  };

  const chipCls = (active: boolean) =>
    `rounded-full border px-3 py-1 text-sm transition-colors ${
      active
        ? "border-brand bg-brand/10 text-brand"
        : "border-border text-text-soft hover:border-brand/50 hover:text-text"
    }`;

  return (
    <div className="mx-auto max-w-6xl py-4">
      <header className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-text sm:text-4xl">
          {st(lang, "portfolio.title")}
        </h1>
        <p className="mt-2 text-text-soft">
          {total > 0
            ? st(lang, "portfolio.leadCount", { n: String(total) })
            : st(lang, "portfolio.lead")}
        </p>
      </header>

      {industries.length > 0 && (
        <nav className="mb-8 flex flex-wrap gap-2" aria-label={st(lang, "portfolio.filterLabel")}>
          <Link
            href={pageHref(1)}
            className={chipCls(!sp.industry)}
            aria-current={!sp.industry ? "page" : undefined}
          >
            {st(lang, "portfolio.filterAll")}
          </Link>
          {industries.map((i) => (
            <Link
              key={i.industry}
              href={`/site/portfolio?industry=${encodeURIComponent(i.industry)}`}
              className={chipCls(sp.industry === i.industry)}
              aria-current={sp.industry === i.industry ? "page" : undefined}
            >
              {i.industry}
              <span className="ml-1.5 tabular-nums opacity-60">{i.count}</span>
            </Link>
          ))}
        </nav>
      )}

      {items.length === 0 ? (
        // 空态原来是一行"暂无案例。"扔在一个空框里。案例页多半是买家点进来的第二三页,
        // 撞上这种句号结尾的通知就等于走到头了 —— 给一句人话,再给一条往下走的路。
        <div className="rounded-[var(--site-r-lg)] border border-border bg-surface px-8 py-16 text-center">
          <p className="text-base font-medium text-text">{st(lang, "portfolio.empty")}</p>
          <p className="mx-auto mt-2 max-w-[42ch] text-sm leading-relaxed text-text-soft">
            {st(lang, "portfolio.emptyHint")}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/site/products"
              className="rounded-full border border-border px-5 py-2.5 text-sm font-medium text-text transition-colors hover:border-brand hover:text-brand"
            >
              {st(lang, "nav.products")}
            </Link>
            <Link
              href="/site/contact"
              className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-brand-fg transition-transform hover:brightness-110 active:scale-[0.98]"
            >
              {st(lang, "nav.quote")}
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const placeholder = (
              <div className="site-mesh grid aspect-[4/3] place-items-center bg-canvas">
                <span className="text-3xl font-bold text-brand">{item.title.slice(0, 1)}</span>
              </div>
            );
            // 行业 / 地点 / 年份 / 规模 —— 采购方判断"你做过类似的活吗"就看这四项。
            // 原来包在一个只有 <dd> 没有 <dt> 的 <dl> 里(无效标记),分隔符还写进了内容。
            const meta = [item.industry, item.location, item.year, item.scale].filter(Boolean);
            return (
              <Link
                key={item.id}
                href={`/site/portfolio/${item.slug}`}
                className="group block h-full"
              >
                <article className="site-card site-lift flex h-full flex-col overflow-hidden">
                  {item.coverImage ? (
                    <SiteImage
                      src={mediaSrc(item.coverImage)}
                      srcSet={mediaSrcSet(item.coverImageSrcset)}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      alt={item.title}
                      fallback={placeholder}
                      className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
                    />
                  ) : (
                    placeholder
                  )}
                  <div className="flex flex-1 flex-col p-4">
                    <h2 className="line-clamp-2 font-semibold leading-snug text-text transition-colors group-hover:text-brand">
                      {item.title}
                    </h2>
                    {item.summary && (
                      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-text-soft">
                        {item.summary}
                      </p>
                    )}
                    {meta.length > 0 && (
                      <p className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[var(--site-ring)] pt-3 text-xs text-text-soft">
                        {meta.map((m, i) => (
                          <span key={i} className="flex items-center gap-2">
                            {i > 0 && <span aria-hidden>{st(lang, "portfolio.metaSep")}</span>}
                            <span>{m}</span>
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                </article>
              </Link>
            );
          })}
        </div>
      )}

      {/* 翻页。此前只有 pageSize=24 而没有任何翻页控件 —— 第 25 个案例开始,
          除非手改 URL 否则永远看不到。 */}
      {totalPages > 1 && (
        <nav className="mt-10 flex items-center justify-center gap-3 text-sm">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className={chipCls(false)}>
              {st(lang, "common.prev")}
            </Link>
          ) : (
            <span className={`${chipCls(false)} pointer-events-none opacity-40`}>
              {st(lang, "common.prev")}
            </span>
          )}
          <span className="tabular-nums text-text-soft">
            {st(lang, "common.pageOf", { page: String(page), total: String(totalPages) })}
          </span>
          {page < totalPages ? (
            <Link href={pageHref(page + 1)} className={chipCls(false)}>
              {st(lang, "common.next")}
            </Link>
          ) : (
            <span className={`${chipCls(false)} pointer-events-none opacity-40`}>
              {st(lang, "common.next")}
            </span>
          )}
        </nav>
      )}
    </div>
  );
}
