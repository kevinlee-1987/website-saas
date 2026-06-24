"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Card, Button } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { ProductDto, CategoryDto } from "@/lib/api";
import { Spinner, EmptyState } from "@/components/admin/PageHeader";
import { ProductCard } from "@/components/site/ProductCard";
import { useSiteLang, useT } from "@/components/site/SiteLangProvider";

const PAGE_SIZE = 12;

function ProductsBrowser() {
  const router = useRouter();
  const params = useSearchParams();
  const { apiLang } = useSiteLang();
  const t = useT();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const category = params.get("category") ?? "";

  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [items, setItems] = useState<ProductDto[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getPublicCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api
      .getPublicProducts({ page, pageSize: PAGE_SIZE, category: category || undefined, lang: apiLang })
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [page, category, apiLang]);

  function navigate(next: { page?: number; category?: string }) {
    const sp = new URLSearchParams();
    const cat = next.category ?? category;
    const pg = next.page ?? 1;
    if (cat) sp.set("category", cat);
    if (pg > 1) sp.set("page", String(pg));
    const qs = sp.toString();
    router.push(qs ? `/site/products?${qs}` : "/site/products");
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-text">{t("products.title")}</h1>
        <p className="text-sm text-text-soft">{t("products.subtitle")}</p>
      </div>

      {/* category filter */}
      <div className="flex flex-wrap gap-2">
        <FilterChip active={!category} onClick={() => navigate({ category: "", page: 1 })}>
          {t("common.all")}
        </FilterChip>
        {categories.map((c) => (
          <FilterChip
            key={c.id}
            active={category === c.slug}
            onClick={() => navigate({ category: c.slug, page: 1 })}
          >
            {c.name}
          </FilterChip>
        ))}
      </div>

      {loading ? (
        <Spinner />
      ) : error ? (
        <Card inset className="text-sm text-red-400">
          {t("common.loadError", { error })}
        </Card>
      ) : items.length === 0 ? (
        <EmptyState
          title={t("products.emptyTitle")}
          hint={category ? t("products.emptyFiltered") : t("products.emptyNone")}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => navigate({ page: page - 1 })}
              >
                {t("common.prev")}
              </Button>
              <span className="text-sm text-text-soft">
                {t("common.pageOf", { page: String(page), total: String(totalPages) })}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => navigate({ page: page + 1 })}
              >
                {t("common.next")}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        "rounded-full border px-3.5 py-1.5 text-sm transition-colors " +
        (active
          ? "border-brand bg-brand/15 text-brand"
          : "border-border bg-surface-2 text-text-soft hover:text-text")
      }
    >
      {children}
    </button>
  );
}

export function ProductsClient() {
  // useSearchParams requires a Suspense boundary for static rendering.
  return (
    <Suspense fallback={<Spinner />}>
      <ProductsBrowser />
    </Suspense>
  );
}
