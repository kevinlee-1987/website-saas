import type { Metadata } from "next";
import type { SeoMetaDto } from "@/lib/api";

// Build Next Metadata from a tenant-authored SeoMetaDto. Falls back to sensible
// defaults from the page's own title/description when SEO fields are absent.
export function metadataFromSeo(
  seo: SeoMetaDto | undefined,
  fallback: { title: string; description?: string },
): Metadata {
  const title = seo?.metaTitle?.trim() || fallback.title;
  const description = seo?.metaDesc?.trim() || fallback.description;

  const meta: Metadata = {
    title,
    description,
    openGraph: {
      title,
      description,
      images: seo?.ogImage ? [{ url: seo.ogImage }] : undefined,
    },
  };

  if (seo?.canonicalUrl) meta.alternates = { canonical: seo.canonicalUrl };
  if (seo?.noIndex) meta.robots = { index: false, follow: false };

  return meta;
}
