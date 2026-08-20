"use client";

import { useEffect, useState } from "react";
import { Badge, Card } from "@site-builder/ui";
import { api } from "@/lib/api";
import type { AuditEventDto } from "@/lib/api";

export function AuditEventsPanel({ scope }: { scope: "admin" | "platform" | "reseller" }) {
  const [items, setItems] = useState<AuditEventDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = scope === "platform" ? api.listPlatformAuditEvents
      : scope === "reseller" ? api.listResellerAuditEvents
      : api.listAdminAuditEvents;
    load().then(setItems)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "审计日志加载失败"))
      .finally(() => setLoading(false));
  }, [scope]);

  return <div className="mx-auto max-w-6xl space-y-6">
    <div><h1 className="text-2xl font-semibold text-text">审计日志</h1><p className="mt-1 text-sm text-text-soft">记录已认证账号的关键写操作。日志只追加，界面不提供修改或删除入口。</p></div>
    {error && <Card inset><p className="text-sm text-red-400">{error}</p></Card>}
    {loading ? <p className="text-sm text-text-soft">正在加载…</p> : <Card className="overflow-hidden p-0">
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead><tr className="border-b border-border text-left text-xs text-text-soft"><th className="px-4 py-3">时间</th><th className="px-4 py-3">操作者</th><th className="px-4 py-3">请求</th><th className="px-4 py-3">结果</th><th className="px-4 py-3">Request ID</th></tr></thead>
        <tbody>{items.map((event) => <tr key={event.id} className="border-b border-border/60 last:border-0">
          <td className="whitespace-nowrap px-4 py-3 text-text-soft">{new Date(event.createdAt).toLocaleString()}</td>
          <td className="px-4 py-3"><div className="text-text">{event.actorEmail ?? event.actorId}</div><div className="text-xs text-text-soft">{event.actorType}</div></td>
          <td className="px-4 py-3"><span className="mr-2 font-mono text-xs text-text-soft">{event.method}</span><span className="font-mono text-xs text-text">{event.path}</span></td>
          <td className="px-4 py-3"><Badge tone={event.statusCode < 400 ? "success" : "danger"}>{event.statusCode}</Badge></td>
          <td className="max-w-48 truncate px-4 py-3 font-mono text-xs text-text-soft" title={event.requestId}>{event.requestId ?? "—"}</td>
        </tr>)}</tbody>
      </table></div>
      {items.length === 0 && <p className="p-8 text-center text-sm text-text-soft">暂无审计事件</p>}
    </Card>}
  </div>;
}
