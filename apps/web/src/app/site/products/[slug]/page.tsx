import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { Badge } from "@site-builder/ui";
import {
  api,
  NotFoundError,
  resolvePublicTenantSlug,
  mediaSrc,
  mediaSrcSet,
} from "@/lib/api";
import type { PublicProductDetail } from "@/lib/api";
import { priceFrom, formatPrice } from "@/lib/site/format";
import { metadataFromSeo } from "@/lib/site/seo";
import { JsonLd } from "@/components/site/JsonLd";
import { QuoteForm } from "@/components/site/QuoteForm";
import { BlockRenderer } from "@/components/site/blocks/BlockRenderer";
import { ProductGallery } from "@/components/site/ProductGallery";
import { resolveLayout } from "@/lib/theme/layout";
import { st } from "@/lib/site/i18n";
import { langParam, siteCanonical, type LangSearchParams } from "@/lib/site/list-meta";

// 把变体属性拼成可读规格名(无属性时退回 SKU)
function variantLabel(v: { sku: string; attrs: Record<string, string> }): string {
  const parts = Object.entries(v.attrs).map(([k, val]) => `${k}: ${val}`);
  return parts.length > 0 ? parts.join(" / ") : v.sku;
}

// Server component: fetch server-side so SEO metadata + JSON-LD are emitted in
// the initial HTML. The tenant is resolved from the request host (subdomain) or
// the local default; the public client sends X-Tenant-Slug, never a token.
// lang 来自 ?lang= 查询串(前台切换器同步过来),命中译文时后端覆盖标题/描述。
async function fetchProduct(slug: string, lang?: string): Promise<PublicProductDetail | null> {
  const host = (await headers()).get("host");
  const tenantSlug = resolvePublicTenantSlug(host);
  try {
    return await api.getPublicProduct(slug, tenantSlug, lang);
  } catch (e) {
    if (e instanceof NotFoundError) return null;
    throw e;
  }
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<LangSearchParams>;
}): Promise<Metadata> {
  const { slug } = await params;
  const resolvedSearchParams = await searchParams;
  const product = await fetchProduct(slug, langParam(resolvedSearchParams));
  if (!product) return { title: "产品未找到" };
  return metadataFromSeo(product.seo, {
    title: product.title,
    description: product.description,
    canonicalUrl: await siteCanonical(`/site/products/${slug}`),
  });
}

export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<LangSearchParams>;
}) {
  const { slug } = await params;
  const resolvedSearchParams = await searchParams;
  const product = await fetchProduct(slug, langParam(resolvedSearchParams));
  if (!product) notFound();

  const from = priceFrom(product);
  // 图廊数据:产品图与变体图都在 server 端预解析为绝对地址,避免跨端口/换域名破图。
  const galleryImages = (product.images ?? []).map((img) => mediaSrc(img));
  // 节点 7.3:同下标的响应式 srcset(派生图未就绪/外链图为空)。
  const gallerySrcsets = (product.images ?? []).map((_, i) =>
    mediaSrcSet(product.imageSrcset?.[i]),
  );
  const galleryVariants = product.variants
    .filter((v) => v.image)
    .map((v) => ({ sku: v.sku, label: variantLabel(v), src: mediaSrc(v.image!) }));
  // 有富详情区块时渲染区块(优先于 description);需站点结构变体。
  const hasBlocks = Array.isArray(product.blocks) && product.blocks.length > 0;
  const tenantSlug = resolvePublicTenantSlug((await headers()).get("host"));
  // 始终取一次 runtime-config:既供区块布局,也用于解析外壳语言(?lang= > 站点默认语言)。
  const cfg = await api.getRuntimeConfig(tenantSlug).catch(() => null);
  const lang = langParam(resolvedSearchParams) ?? cfg?.site.defaultLocale ?? "zh";
  const layout = resolveLayout(cfg?.theme.tokens);
  const jsonLd =
    (product.seo?.jsonLd as Record<string, unknown> | undefined) ?? {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.title,
      description: product.description,
      ...(from != null ? { offers: { "@type": "Offer", price: from, priceCurrency: "USD" } } : {}),
    };

  return (
    <div className="space-y-8">
      <JsonLd data={jsonLd} />

      <nav className="text-sm text-text-soft">
        <Link href="/site/products" className="hover:text-text">{st(lang, "product.breadcrumb")}</Link>
        <span className="mx-1.5">/</span>
        <span className="text-text">{product.title}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-[1fr_1.2fr]">
        {/* visual:产品图廊 + SKU 变体切图(点变体图即切主图) */}
        <ProductGallery
          title={product.title}
          productImages={galleryImages}
          productImageSrcsets={gallerySrcsets}
          variants={galleryVariants}
        />

        {/* facts */}
        <div className="space-y-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-text">{product.title}</h1>
            {product.description && (
              <p className="mt-2 leading-relaxed text-text-soft">{product.description}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {product.moq != null && <Badge tone="info">{st(lang, "product.moq")} {product.moq}</Badge>}
            {product.leadTime && <Badge tone="neutral">{st(lang, "product.leadTime")} {product.leadTime}</Badge>}
            {from != null && <Badge tone="brand">{st(lang, "product.priceFrom")} {formatPrice(from)}</Badge>}
          </div>

          {/* variants */}
          {product.variants.length > 0 && (
            <div className="overflow-hidden rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead className="bg-surface-2 text-text-soft">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">{st(lang, "product.colImage")}</th>
                    <th className="px-3 py-2 text-left font-medium">SKU</th>
                    <th className="px-3 py-2 text-left font-medium">{st(lang, "product.colAttrs")}</th>
                    <th className="px-3 py-2 text-right font-medium">{st(lang, "product.colPrice")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {product.variants.map((v, i) => (
                    <tr key={v.id ?? i}>
                      <td className="px-3 py-2">
                        {v.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={mediaSrc(v.image)}
                            alt={v.sku}
                            className="h-8 w-8 rounded-md border border-border object-cover"
                          />
                        ) : (
                          <span className="text-text-soft">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-text">{v.sku}</td>
                      <td className="px-3 py-2 text-text-soft">
                        {Object.entries(v.attrs)
                          .map(([k, val]) => `${k}: ${val}`)
                          .join("，") || "—"}
                      </td>
                      <td className="px-3 py-2 text-right text-text">
                        {Number.isNaN(Number(v.basePrice)) ? v.basePrice : formatPrice(Number(v.basePrice))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 规格参数表(两列:参数名 / 参数值) */}
          {product.specs && product.specs.length > 0 && (
            <div>
              <h2 className="mb-2 text-sm font-semibold tracking-tight text-text">{st(lang, "product.specs")}</h2>
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-border">
                    {product.specs.map((s, i) => (
                      <tr key={i}>
                        <th className="w-1/3 bg-surface-2 px-3 py-2 text-left font-medium text-text-soft">
                          {s.label}
                        </th>
                        <td className="px-3 py-2 text-text">{s.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 文档 / 规格书下载列表 */}
          {product.documents && product.documents.length > 0 && (
            <div>
              <h2 className="mb-2 text-sm font-semibold tracking-tight text-text">{st(lang, "product.documents")}</h2>
              <ul className="space-y-1.5">
                {product.documents.map((d, i) => (
                  <li key={i}>
                    <a
                      href={mediaSrc(d.url)}
                      download
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-brand hover:underline"
                    >
                      <span aria-hidden>↓</span>
                      {d.name || d.url}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* 富详情区块(优先于 description);无区块则上方 description 已作回退 */}
      {hasBlocks && (
        <div className="-mx-4">
          <BlockRenderer blocks={product.blocks!} tenantSlug={tenantSlug} lang={langParam(resolvedSearchParams)} layout={layout} />
        </div>
      )}

      {/* inquiry */}
      <section className="rounded-2xl border border-border bg-surface p-6">
        <h2 className="text-lg font-semibold tracking-tight text-text">{st(lang, "product.inquiry")}</h2>
        <p className="mt-1 text-sm text-text-soft">
          {st(lang, "product.inquiryHint")}
        </p>
        <div className="mt-5">
          <QuoteForm productId={product.id} defaultMoq={product.moq} />
        </div>
      </section>
    </div>
  );
}
