import { api } from "@/lib/api";
import type { ProductGridProps, ProductDto } from "@/lib/api";
import { ProductCard } from "@/components/site/ProductCard";
import { Reveal } from "@/components/site/Reveal";

// 产品网格(server component):按 categorySlug/limit 拉已发布产品。
// 变体:grid(默认网格)/ carousel(横滑条)/ featured(首个大卡 + 网格)。
export async function BlockProductGrid({
  props,
  variant = "grid",
  tenantSlug,
  lang,
}: {
  props: ProductGridProps;
  variant?: string;
  tenantSlug?: string;
  lang?: string;
}) {
  const limit = props.limit ?? 8;
  let items: ProductDto[] = [];
  try {
    const res = await api.getPublicProducts({
      tenantSlug,
      lang,
      category: props.categorySlug || undefined,
      pageSize: limit,
      page: 1,
    });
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
        <p className="text-sm text-text-soft">暂无产品。</p>
      </section>
    );
  }

  if (variant === "carousel") {
    return (
      <section className="py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4">{heading}</div>
        <div className="flex snap-x gap-5 overflow-x-auto px-4 pb-2" style={{ scrollbarWidth: "none" }}>
          {items.map((p) => (
            <div key={p.id} className="w-64 shrink-0 snap-start">
              <ProductCard product={p} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (variant === "featured") {
    return (
      <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
        {heading}
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((p, i) => (
            <Reveal key={p.id} delay={(i % 4) * 60} className={i === 0 ? "col-span-2 row-span-2" : ""}>
              <ProductCard product={p} />
            </Reveal>
          ))}
        </div>
      </section>
    );
  }

  // grid(默认)
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
      {heading}
      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
        {items.map((p, i) => (
          <Reveal key={p.id} delay={(i % 4) * 60}>
            <ProductCard product={p} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}
