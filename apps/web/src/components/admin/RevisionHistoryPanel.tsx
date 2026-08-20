"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { ContentRevisionDto, RevisionEntityType } from "@/lib/api";

export function RevisionHistoryPanel({ type, entityId, onRestored }: {
  type: RevisionEntityType;
  entityId: string;
  onRestored: () => void | Promise<void>;
}) {
  const [items, setItems] = useState<ContentRevisionDto[]>([]);
  const [changedFields, setChangedFields] = useState<Record<number, string[]>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listContentRevisions(type, entityId).then(setItems)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "修订历史加载失败"));
  }, [type, entityId]);

  async function showDiff(version: number) {
    if (version <= 1) return;
    try {
      const diff = await api.diffContentRevisions(type, entityId, version - 1, version);
      setChangedFields((current) => ({ ...current, [version]: diff.changedFields }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "差异加载失败");
    }
  }

  async function restore(version: number) {
    if (!window.confirm(`确认把工作副本恢复到 v${version}？当前公开版本不会改变，需重新发布才生效。`)) return;
    setBusy(version);
    setError(null);
    try {
      await api.restoreContentRevision(type, entityId, version);
      setItems(await api.listContentRevisions(type, entityId));
      await onRestored();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "恢复失败");
    } finally {
      setBusy(null);
    }
  }

  return <Card inset className="space-y-3">
    <div><h3 className="text-sm font-semibold text-text">修订历史</h3>
      <p className="mt-1 text-xs text-text-soft">恢复只改变工作副本；重新发布后才会替换访客正在看到的固定版本。</p></div>
    {error && <p className="text-xs text-red-400">{error}</p>}
    <div className="max-h-56 space-y-2 overflow-y-auto">
      {items.map((item, index) => <div key={item.id} className="rounded-lg border border-border p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2"><Badge>v{item.version}</Badge><span className="text-text">{item.action}</span>
            <span className="text-text-soft">{new Date(item.createdAt).toLocaleString()}</span></div>
          <div className="flex gap-2">
            {index < items.length - 1 && <Button size="sm" variant="ghost" onClick={() => showDiff(item.version)}>查看差异</Button>}
            {index > 0 && <Button size="sm" variant="secondary" disabled={busy !== null}
              onClick={() => restore(item.version)}>{busy === item.version ? "恢复中…" : "恢复此版"}</Button>}
          </div>
        </div>
        {changedFields[item.version] && <p className="mt-2 text-text-soft">变更字段：{changedFields[item.version].join("、") || "无"}</p>}
        {item.restoredFromVersion && <p className="mt-2 text-text-soft">由 v{item.restoredFromVersion} 恢复生成</p>}
      </div>)}
      {items.length === 0 && <p className="py-4 text-center text-text-soft">暂无修订记录</p>}
    </div>
  </Card>;
}
