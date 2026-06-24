"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Card, Button } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { PublicPostListItem } from "@/lib/api";
import { Spinner, EmptyState } from "@/components/admin/PageHeader";
import { PostCard } from "@/components/site/PostCard";
import { useSiteLang, useT } from "@/components/site/SiteLangProvider";

const PAGE_SIZE = 9;

function BlogBrowser() {
  const router = useRouter();
  const params = useSearchParams();
  const { apiLang } = useSiteLang();
  const t = useT();
  const page = Math.max(1, Number(params.get("page")) || 1);

  const [items, setItems] = useState<PublicPostListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api
      .getPublicPosts({ page, pageSize: PAGE_SIZE, lang: apiLang })
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [page, apiLang]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function goto(pg: number) {
    router.push(pg > 1 ? `/site/blog?page=${pg}` : "/site/blog");
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-text">{t("blog.title")}</h1>
        <p className="text-sm text-text-soft">{t("blog.subtitle")}</p>
      </div>

      {loading ? (
        <Spinner />
      ) : error ? (
        <Card inset className="text-sm text-red-400">
          {t("common.loadError", { error })}
        </Card>
      ) : items.length === 0 ? (
        <EmptyState title={t("blog.emptyTitle")} hint={t("blog.emptyNone")} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => goto(page - 1)}>
                {t("common.prev")}
              </Button>
              <span className="text-sm text-text-soft">
                {t("common.pageOf", { page: String(page), total: String(totalPages) })}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => goto(page + 1)}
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

export function BlogClient() {
  return (
    <Suspense fallback={<Spinner />}>
      <BlogBrowser />
    </Suspense>
  );
}
