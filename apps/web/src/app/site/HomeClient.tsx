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
import { Rise } from "@/components/site/Rise";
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
  // 首屏事实条用的是**全站总数**,不是首页这几条的长度 —— 列表接口本来就返回 total,
  // 用 items.length 会永远显示 6 和 3,把"在售 128 款"缩水成一个没有意义的数字。
  const [totals, setTotals] = useState<{ products: number; posts: number }>({ products: 0, posts: 0 });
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
        setTotals({ products: p.total ?? p.items.length, posts: b.total ?? b.items.length });
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner />;

  const siteName = cfg?.site.name ?? "Demo Co.";

  // 首屏事实条。只放**库里查得到的数**,并且为 0 的项不渲染 ——
  // 新站开张第一天写着"在售产品 0"比什么都不写更劝退。
  const stats = [
    { n: totals.products, label: t("home.statProducts") },
    { n: totals.posts, label: t("home.statPosts") },
  ].filter((s) => s.n > 0);

  return (
    <div className="space-y-20 sm:space-y-28">
      {/* 首屏。
          改前是一张浮在页面里的圆角卡片,首行还挂着模板分类枚举("B2B")当 eyebrow ——
          那个字段是给我们自己分类用的,对采购方没有任何意义。
          改成通栏 band:视觉上接住上方的浮动 pill 头部,也是国际制造商站的通行结构。 */}
      <section
        className="site-mesh relative -mx-4 overflow-hidden border-b border-[var(--site-ring)] px-4"
      >
        <div className="mx-auto max-w-6xl py-20 sm:py-28">
          <Rise>
            <h1 className="max-w-[16ch] text-4xl font-extrabold leading-[1.04] tracking-tight text-text sm:text-6xl">
              {t("home.heroTitle", { name: siteName })}
            </h1>
          </Rise>
          <Rise delay={90}>
            <p className="mt-6 max-w-[52ch] text-lg leading-relaxed text-text-soft">
              {t("home.heroSubtitle")}
            </p>
          </Rise>
          <Rise delay={170}>
            {/* 第二个按钮原来是"阅读博客"。对一个刚落地的采购经理,博客不是首屏级动作 ——
                他要么看货,要么问价。博客仍在导航里,不必占首屏。 */}
            <div className="mt-9 flex flex-wrap gap-3">
              <SiteCTA href="/site/products" label={t("home.browseProducts")} />
              <SiteCTA href="/site/contact" label={t("nav.quote")} tone="ghost" />
            </div>
          </Rise>
          {stats.length > 0 && (
            <Rise delay={240}>
              <dl className="mt-14 flex flex-wrap gap-x-12 gap-y-6 border-t border-[var(--site-ring)] pt-8">
                {stats.map((s) => (
                  <div key={s.label}>
                    <dt className="text-xs uppercase tracking-[0.14em] text-text-soft">{s.label}</dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums text-text">{s.n}</dd>
                  </div>
                ))}
              </dl>
            </Rise>
          )}
        </div>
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
