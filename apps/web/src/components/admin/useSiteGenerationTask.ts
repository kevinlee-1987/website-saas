"use client";
import { useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/api";
import { getToken, getTenantSlug } from "@/lib/api/session";

export type GenerationStep = "brief" | "proposals" | "apply";
type Task = { id: string; step: GenerationStep; status: "PENDING" | "RUNNING" | "SUCCEEDED" | "FAILED"; result: unknown; error: string | null };
type Pending = { key: string; step: GenerationStep; body: unknown; id?: string };

export function useSiteGenerationTask(storageKey: string, onResult: (step: GenerationStep, result: unknown) => void) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [retry, setRetry] = useState(0);
  const locked = useRef(false);
  const callback = useRef(onResult);
  callback.current = onResult;
  useEffect(() => {
    try { const saved = localStorage.getItem(storageKey); if (saved) { const p = JSON.parse(saved); if (p.key && ["brief", "proposals", "apply"].includes(p.step)) { locked.current = true; setPending(p); } } }
    catch { setError("无法读取任务恢复记录，请先检查最近生成的草稿。"); }
    setReady(true);
  }, [storageKey]);
  useEffect(() => {
    if (!pending) return;
    const ac = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        setError(null);
        const headers: Record<string, string> = { Authorization: `Bearer ${getToken() ?? ""}`, "X-Tenant-Slug": getTenantSlug() ?? "", "Content-Type": "application/json", "Idempotency-Key": pending!.key };
        const response = await fetch(`${API_BASE}/admin/ai/generate-site/tasks/${pending!.id ?? pending!.step}`, { method: pending!.id ? "GET" : "POST", headers, body: pending!.id ? undefined : JSON.stringify(pending!.body), signal: ac.signal });
        const task = await response.json();
        if (!response.ok) {
          // A definitive rejection before task creation is safe to correct and resubmit.
          if (!pending!.id && [400, 401, 402, 403, 404, 422].includes(response.status)) {
            localStorage.removeItem(storageKey); locked.current = false; setPending(null);
            setError(task.message ?? `任务未提交 (${response.status})`); return;
          }
          throw new Error(task.message ?? `任务请求失败 (${response.status})`);
        }
        const t = task as Task;
        if (ac.signal.aborted) return;
        setStatus(t.status);
        if (t.status === "SUCCEEDED" || t.status === "FAILED") {
          if (t.status === "SUCCEEDED") callback.current(t.step, t.result);
          else setError(`${t.error || "生成失败"}${t.step === "apply" ? "；请先检查页面、产品和文章草稿，再决定是否重新生成。" : "；可重新提交。"}`);
          localStorage.removeItem(storageKey);
          locked.current = false; setPending(null);
        } else if (!pending!.id) {
          const saved = { ...pending!, id: t.id };
          localStorage.setItem(storageKey, JSON.stringify(saved)); setPending(saved);
        } else timer = setTimeout(poll, 2000);
      } catch (e) {
        if (!ac.signal.aborted) setError(`${e instanceof Error ? e.message : "网络中断"}。任务记录已保留，请点击继续查询，勿重复新建。`);
      }
    }
    void poll();
    return () => { ac.abort(); clearTimeout(timer); };
  }, [pending, retry, storageKey]);
  function start(step: GenerationStep, body: unknown) {
    if (!ready || locked.current) return;
    const p = { key: crypto.randomUUID(), step, body };
    try { localStorage.setItem(storageKey, JSON.stringify(p)); }
    catch { setError("浏览器无法保存任务恢复记录，未提交生成。请启用本地存储后重试。"); return; }
    locked.current = true; setError(null); setStatus("PENDING"); setPending(p);
  }
  return { start, pendingStep: pending?.step, busy: !!pending, ready, status, error, resume: () => setRetry((n) => n + 1) };
}
