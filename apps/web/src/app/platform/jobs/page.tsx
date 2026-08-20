"use client";

import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Card } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { BackgroundJobDto } from "@/lib/api";

export default function PlatformJobsPage() {
  const [items, setItems] = useState<BackgroundJobDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api.listPlatformJobs().then(setItems)
    .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "任务加载失败"))
    .finally(() => setLoading(false)), []);
  useEffect(() => { void load(); }, [load]);

  async function retry(id: string) {
    setBusy(id); setError(null);
    try { await api.retryPlatformJob(id); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "重试失败"); }
    finally { setBusy(null); }
  }

  return <div className="mx-auto max-w-6xl space-y-6">
    <div className="flex items-end justify-between gap-4"><div><h1 className="text-2xl font-semibold text-text">后台任务</h1><p className="mt-1 text-sm text-text-soft">数据库持久化队列，支持多实例抢占、失败重试与人工恢复。</p></div><Button variant="secondary" onClick={() => { setLoading(true); void load(); }}>刷新</Button></div>
    {error && <Card inset><p className="text-sm text-red-400">{error}</p></Card>}
    {loading ? <p className="text-sm text-text-soft">正在加载…</p> : <Card className="overflow-hidden p-0"><div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr className="border-b border-border text-left text-xs text-text-soft"><th className="px-4 py-3">类型</th><th className="px-4 py-3">状态</th><th className="px-4 py-3">尝试</th><th className="px-4 py-3">创建时间</th><th className="px-4 py-3">错误</th><th className="px-4 py-3 text-right">操作</th></tr></thead>
      <tbody>{items.map((job) => <tr key={job.id} className="border-b border-border/60 last:border-0">
        <td className="px-4 py-3"><div className="font-mono text-xs text-text">{job.type}</div><div className="font-mono text-xs text-text-soft">{job.id}</div></td>
        <td className="px-4 py-3"><Badge tone={job.status === "SUCCEEDED" ? "success" : job.status === "FAILED" ? "danger" : "info"}>{job.status}</Badge></td>
        <td className="px-4 py-3 text-text-soft">{job.attempts} / {job.maxAttempts}</td>
        <td className="whitespace-nowrap px-4 py-3 text-text-soft">{new Date(job.createdAt).toLocaleString()}</td>
        <td className="max-w-64 truncate px-4 py-3 text-xs text-red-400" title={job.lastError}>{job.lastError ?? "—"}</td>
        <td className="px-4 py-3 text-right">{job.status === "FAILED" && <Button size="sm" variant="secondary" loading={busy === job.id} onClick={() => retry(job.id)}>重试</Button>}</td>
      </tr>)}</tbody>
    </table></div>{items.length === 0 && <p className="p-8 text-center text-sm text-text-soft">暂无任务</p>}</Card>}
  </div>;
}
