"use client";

import { useEffect, useState } from "react";
import { Card, Button, Badge } from "@site-builder/ui";
import { api } from "@/lib/api";
import { API_BASE } from "@/lib/api/config";
import type { PostDto, ProductDto } from "@/lib/api";
import { RoleGate } from "@/components/admin/RoleGate";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";
import { PageHeader, Spinner } from "@/components/admin/PageHeader";
import { SeoPanel } from "@/components/admin/SeoPanel";

type Target =
  | { kind: "post"; item: PostDto }
  | { kind: "product"; item: ProductDto };

export default function SeoPage() {
  const { toast, flash } = useToast();
  const [posts, setPosts] = useState<PostDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Target | null>(null);

  useEffect(() => {
    Promise.all([api.getPosts(), api.getProducts()])
      .then(([p, pr]) => {
        setPosts(p);
        setProducts(pr);
      })
      .catch((e) => flash((e as Error).message, "err"))
      .finally(() => setLoading(false));
  }, [flash]);

  const sitemapUrl = `${API_BASE}/site/sitemap.xml`;
  const robotsUrl = `${API_BASE}/site/robots.txt`;

  return (
    <RoleGate minRoles={["OWNER", "ADMIN", "EDITOR"]}>
      <div className="mx-auto max-w-6xl space-y-6">
        <Toast toast={toast} />
        <PageHeader
          title="搜索引擎优化"
          subtitle="为文章或产品设置标题、描述与分享图，帮助它们在百度、Google 等搜索结果里更好地展示。"
        />

        {/* site-level products */}
        <Card inset className="space-y-3">
          <h3 className="text-base font-semibold text-text">网站地图 / robots</h3>
          <p className="text-sm text-text-soft">系统会根据已发布的内容自动生成，告诉搜索引擎哪些页面可以收录。</p>
          <div className="flex flex-wrap gap-3">
            <a href={sitemapUrl} target="_blank" rel="noreferrer">
              <Button variant="secondary" size="sm">
                查看 sitemap.xml ↗
              </Button>
            </a>
            <a href={robotsUrl} target="_blank" rel="noreferrer">
              <Button variant="secondary" size="sm">
                查看 robots.txt ↗
              </Button>
            </a>
          </div>
        </Card>

        {loading ? (
          <Spinner />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
            {/* picker */}
            <div className="space-y-4">
              <Card inset className="space-y-2">
                <h4 className="text-sm font-semibold text-text">文章</h4>
                {posts.map((p) => (
                  <PickRow
                    key={p.id}
                    label={p.title}
                    hasSeo={!!p.seoMetaId}
                    active={selected?.kind === "post" && selected.item.id === p.id}
                    onClick={() => setSelected({ kind: "post", item: p })}
                  />
                ))}
                {posts.length === 0 && <p className="text-xs text-text-soft">暂无文章。</p>}
              </Card>
              <Card inset className="space-y-2">
                <h4 className="text-sm font-semibold text-text">产品</h4>
                {products.map((p) => (
                  <PickRow
                    key={p.id}
                    label={p.title}
                    hasSeo={!!p.seoMetaId}
                    active={selected?.kind === "product" && selected.item.id === p.id}
                    onClick={() => setSelected({ kind: "product", item: p })}
                  />
                ))}
                {products.length === 0 && <p className="text-xs text-text-soft">暂无产品。</p>}
              </Card>
            </div>

            {/* editor */}
            <Card inset>
              {selected ? (
                <SeoPanel
                  key={`${selected.kind}:${selected.item.id}`}
                  target={selected.kind}
                  targetId={selected.item.id}
                  targetLabel={selected.item.title}
                  onSaved={() => flash("SEO 已保存")}
                  onError={(m) => flash(m, "err")}
                />
              ) : (
                <div className="grid h-64 place-items-center text-center">
                  <p className="text-sm text-text-soft">从左侧选择一篇文章或一个产品来编辑 SEO。</p>
                </div>
              )}
            </Card>
          </div>
        )}
      </div>
    </RoleGate>
  );
}

function PickRow({
  label,
  hasSeo,
  active,
  onClick,
}: {
  label: string;
  hasSeo: boolean;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={
        "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors " +
        (active ? "border-brand bg-brand/10 text-text" : "border-border bg-surface-2 text-text-soft hover:text-text")
      }
    >
      <span className="truncate">{label}</span>
      {hasSeo ? <Badge tone="success">已配置</Badge> : <Badge tone="neutral">未配置</Badge>}
    </button>
  );
}
