"use client";

import { useEffect, useState } from "react";
import { Card, Button, Badge } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { TemplateDto } from "@/lib/api";
import { PageHeader, Spinner, EmptyState } from "@/components/admin/PageHeader";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

const CATEGORY_LABEL: Record<TemplateDto["category"], string> = {
  b2b: "B2B",
  dtc: "DTC",
  corporate: "官网",
  landing: "落地页",
  blog: "博客",
  shop: "电商",
};

export default function PlatformTemplatesPage() {
  const [templates, setTemplates] = useState<TemplateDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { toast, flash } = useToast();

  async function load() {
    setError(null);
    try {
      setTemplates(await api.listPlatformTemplates());
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载模板失败");
    }
  }

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, []);

  async function toggle(tpl: TemplateDto) {
    const next = !tpl.isPublished;
    setBusyId(tpl.id);
    try {
      const updated = await api.setTemplatePublish(tpl.id, next);
      setTemplates((prev) => prev.map((t) => (t.id === tpl.id ? { ...t, ...updated } : t)));
      flash(next ? "模板已上架" : "模板已下架");
    } catch (err) {
      flash(err instanceof Error ? err.message : "操作失败", "err");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Toast toast={toast} />

      <PageHeader
        title="模板上下架"
        subtitle="下架的模板将从所有用户的「选模板」列表中隐藏。"
      />

      {loading ? (
        <Spinner />
      ) : error ? (
        <Card inset className="space-y-3 text-center">
          <p className="text-sm text-red-400">{error}</p>
          <Button size="sm" variant="secondary" onClick={() => load()}>
            重试
          </Button>
        </Card>
      ) : templates.length === 0 ? (
        <EmptyState title="还没有模板" />
      ) : (
        <div className="space-y-3">
          {templates.map((tpl) => (
            <Card key={tpl.id} inset className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-text">{tpl.name}</span>
                  <Badge tone={tpl.isPublished ? "success" : "neutral"}>
                    {tpl.isPublished ? "已上架" : "已下架"}
                  </Badge>
                </div>
                <p className="mt-1 font-mono text-[11px] text-text-soft">
                  {CATEGORY_LABEL[tpl.category]} · {tpl.key}
                </p>
              </div>
              <Button
                size="sm"
                variant={tpl.isPublished ? "danger" : "primary"}
                loading={busyId === tpl.id}
                onClick={() => toggle(tpl)}
              >
                {tpl.isPublished ? "下架" : "上架"}
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
