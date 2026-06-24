"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@site-builder/ui";
import { api, getPublicTenantSlug } from "@/lib/api";
import type { ProductDto, PublicPostListItem, SiteRuntimeConfig } from "@/lib/api";
import { Spinner } from "@/components/admin/PageHeader";
import { ProductCard } from "@/components/site/ProductCard";
import { PostCard } from "@/components/site/PostCard";
import { Reveal } from "@/components/site/Reveal";
import { SiteCTA } from "@/components/site/SiteCTA";
import { useT } from "@/components/site/SiteLangProvider";

// Storefront home (client): themed hero (from runtime-config) + featured PUBLISHED
// products + latest posts. SEO <title>/<meta> 由父级 server page.tsx 的 generateMetadata
// 注入首屏 HTML;本组件只消费公开读端点并 hydration 后渲染内容。
export function HomeClient() {
  const t = useT();
  const [cfg, setCfg] = useState<SiteRuntimeConfig | null>(null);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [posts, setPosts] = useState<PublicPostListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.getRuntimeConfig(getPublicTenantSlug()).catch(() => null),
      api.getPublicProducts({ pageSize: 6 }).catch(() => ({ items: [] as ProductDto[], total: 0, page: 1, pageSize: 6 })),
      api.getPublicPosts({ pageSize: 3 }).catch(() => ({ items: [] as PublicPostListItem[], total: 0, page: 1, pageSize: 3 })),
    ])
      .then(([c, p, b]) => {
        setCfg(c);
        setProducts(p.items);
        setPosts(b.items);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner />;

  const siteName = cfg?.site.name ?? "Demo Co.";
  const category = cfg?.template.category ?? "b2b";

  return (
    <div className="space-y-20 sm:space-y-28">
      {/* hero — brand mesh squircle, eyebrow, display heading, button-in-button */}
      <section
        className="site-mesh relative overflow-hidden px-6 py-20 sm:px-12 sm:py-28"
        style={{ borderRadius: "var(--site-r-lg)", boxShadow: "var(--site-shadow)", outline: "1px solid var(--site-ring)", outlineOffset: "-1px" }}
      >
        <Reveal>
          <span
            className="inline-block rounded-full px-3 py-1 text-[10px] font-medium uppercase tracking-[0.2em]"
            style={{ background: "rgb(var(--brand) / 0.12)", color: "rgb(var(--brand))" }}
          >
            {String(category).toUpperCase()}
          </span>
        </Reveal>
        <Reveal delay={80}>
          <h1 className="mt-5 max-w-3xl text-4xl font-extrabold leading-[1.06] text-text sm:text-6xl">
            {t("home.heroTitle", { name: siteName })}
          </h1>
        </Reveal>
        <Reveal delay={150}>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-text-soft">
            {t("home.heroSubtitle")}
          </p>
        </Reveal>
        <Reveal delay={220}>
          <div className="mt-9 flex flex-wrap gap-3">
            <SiteCTA href="/site/products" label={t("home.browseProducts")} />
            <SiteCTA href="/site/blog" label={t("home.readBlog")} tone="ghost" />
          </div>
        </Reveal>
      </section>

      {/* featured products */}
      <section>
        <SectionHeader title={t("home.featured")} href="/site/products" linkText={t("home.viewAll")} />
        {products.length === 0 ? (
          <Card inset className="mt-4 text-sm text-text-soft">
            {t("home.emptyProducts")}
          </Card>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p, i) => (
              <Reveal key={p.id} delay={(i % 3) * 70}>
                <ProductCard product={p} />
              </Reveal>
            ))}
          </div>
        )}
      </section>

      {/* latest posts */}
      <section>
        <SectionHeader title={t("home.latestPosts")} href="/site/blog" linkText={t("home.allPosts")} />
        {posts.length === 0 ? (
          <Card inset className="mt-4 text-sm text-text-soft">
            {t("home.emptyPosts")}
          </Card>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {posts.map((p, i) => (
              <Reveal key={p.id} delay={(i % 3) * 70}>
                <PostCard post={p} />
              </Reveal>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function SectionHeader({ title, href, linkText }: { title: string; href: string; linkText: string }) {
  return (
    <div className="flex items-end justify-between">
      <h2 className="text-2xl font-bold tracking-tight text-text sm:text-3xl">{title}</h2>
      <Link href={href} className="text-sm font-medium text-brand transition hover:brightness-110">
        {linkText}
      </Link>
    </div>
  );
}
