"use client";
import { useEffect, useRef, useState } from 'react';
import { getUser, getTenantSlug, getSessionKind } from '@/lib/api/session';

const PREFIX = 'sb.editor-recovery.v1:';
const TTL = 7 * 24 * 60 * 60 * 1000;
type Editable = { draft: { id?: string; title?: string }; [key: string]: unknown };
type Copy = { version: 1; savedAt: number; baseline: string; value: string; nonce: string };
export type RecoveryOptions<T> = { kind: 'page' | 'post' | 'product'; onRestore: (value: T) => void };
function scope(kind: string) {
  try {
    const user = getUser(); const tenant = getTenantSlug();
    return user?.id && tenant && getSessionKind() === 'tenant'
      ? `${PREFIX}${encodeURIComponent(user.id)}:${encodeURIComponent(tenant)}:${kind}:` : '';
  } catch { return ''; }
}
function read(key: string): Copy | null {
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  let copy: Copy;
  try { copy = JSON.parse(raw) as Copy; } catch { localStorage.removeItem(key); return null; }
  if (!copy || copy.version !== 1 || !Number.isFinite(copy.savedAt) || copy.savedAt > Date.now() + 60000 || Date.now() - copy.savedAt > TTL || typeof copy.value !== 'string' || typeof copy.baseline !== 'string' || typeof copy.nonce !== 'string') { localStorage.removeItem(key); return null; }
  return copy;
}

/** Local recovery is opt-in, scoped to account/site/entity, and never submits to API. */
export function useLocalEditorDraft<T>(open: boolean, value: T, options?: RecoveryOptions<T>) {
  const serialized = JSON.stringify(value);
  const entity = (value as Editable)?.draft?.id ?? 'new';
  const prefix = options ? scope(options.kind) : '';
  const key = prefix ? `${prefix}${encodeURIComponent(entity)}` : '';
  const [candidate, setCandidate] = useState<Copy | null>(null);
  const [message, setMessage] = useState('');
  const [available, setAvailable] = useState<string[]>([]);
  const active = useRef<{ key: string; baseline: string; nonce: string | null; paused: boolean } | null>(null);
  const latest = useRef(serialized); latest.current = serialized;
  const suppress = useRef(false);
  const flush = useRef<(() => void) | null>(null);
  useEffect(() => () => flush.current?.(), []);

  function clear() {
    suppress.current = true;
    try {
      const state = active.current;
      if (state && scope(options?.kind ?? '') === prefix && read(state.key)?.nonce === state.nonce) localStorage.removeItem(state.key);
    } catch { setMessage('本机副本清理失败，请在浏览器恢复存储权限后清除。'); }
    setCandidate(null);
  }

  useEffect(() => {
    if (!key) return;
    suppress.current = false;
    setMessage(''); setCandidate(null);
    try {
      if (!open) {
        active.current = null;
        const titles: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const storedKey = localStorage.key(i)!;
          if (!storedKey.startsWith(prefix)) continue;
          try {
            const copy = read(storedKey);
            if (copy) titles.push(JSON.parse(copy.value)?.draft?.title || '未命名新内容');
            else localStorage.removeItem(storedKey);
          } catch { /* Invalid copies are never offered for recovery. */ }
        }
        setAvailable(titles); return;
      }
      const copy = read(key);
      active.current = { key, baseline: latest.current, nonce: copy?.nonce ?? null, paused: !!copy };
      setCandidate(copy);
    } catch { setMessage('浏览器存储不可用，当前修改无法自动备份，请及时保存。'); }
  }, [key, open, prefix]);

  useEffect(() => {
    if (!open || !key) return;
    const persist = () => {
      const state = active.current;
      if (!state || state.key !== key || state.paused || suppress.current || scope(options?.kind ?? '') !== prefix) return;
      try {
        const existing = read(key);
        if ((existing?.nonce ?? null) !== state.nonce) {
          state.paused = true; setCandidate(existing);
          setMessage('其他标签页已更新或清除了本机副本。请先处理冲突；当前编辑内容仍在。'); return;
        }
        if (latest.current === state.baseline) {
          if (existing) { localStorage.removeItem(key); state.nonce = null; setMessage('当前内容与打开时一致，无需恢复副本。'); }
          return;
        }
        if (latest.current.length > 1000000) throw new Error('large');
        const copy: Copy = { version: 1, savedAt: Date.now(), baseline: state.baseline, value: latest.current, nonce: crypto.randomUUID() };
        localStorage.setItem(key, JSON.stringify(copy)); state.nonce = copy.nonce;
        setMessage('已备份到本机，保留 7 天；尚未保存到网站。');
      } catch { setMessage('本机备份失败，可能是空间不足或存储被禁用。请及时保存到网站。'); }
    };
    flush.current = persist;
    const timer = window.setTimeout(persist, 350);
    const hide = () => { if (document.visibilityState === 'hidden') persist(); };
    window.addEventListener('pagehide', persist);
    window.addEventListener('beforeunload', persist);
    const storage = (event: StorageEvent) => { if (event.key === key) persist(); };
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', hide);
    return () => { clearTimeout(timer); window.removeEventListener('pagehide', persist); window.removeEventListener('beforeunload', persist); window.removeEventListener('storage', storage); document.removeEventListener('visibilitychange', hide); };
  }, [open, key, prefix, serialized, candidate, options?.kind]);

  function resolve(restore: boolean) {
    const state = active.current;
    if (!state || !candidate || !options || scope(options.kind) !== prefix) return;
    try {
      if (read(key)?.nonce !== candidate.nonce) { setCandidate(read(key)); setMessage('副本刚刚发生变化，请重新确认。'); return; }
      if (restore) {
        const restored = JSON.parse(candidate.value) as T;
        const draft = (restored as Editable)?.draft;
        if (!draft || typeof draft !== 'object' || (draft.id ?? 'new') !== entity || typeof draft.title !== 'string') throw new Error('Invalid copy');
        options.onRestore(restored);
      } else localStorage.removeItem(key);
      state.nonce = restore ? candidate.nonce : null;
      state.paused = false;
      setCandidate(null);
      setMessage(restore ? '已恢复到编辑器，请核对后保存。' : '已丢弃本机副本，继续编辑当前版本。');
    } catch { setMessage('无法读取这份副本，请继续使用服务器版本并及时保存。'); }
  }

  const notice = !options ? null : !open ? available.length > 0 ? <aside role="status" className="rounded-lg border border-border p-4 text-sm leading-7">本机有未保存副本：{available.join('、')}。打开对应内容可选择恢复；新建内容请点击“新建”。仅当前账号和网站可见，保留 7 天。</aside> : null
    : <aside className="space-y-2 rounded-lg border border-border bg-surface-2 p-4 text-sm leading-7">
      {candidate ? <><p>发现 {new Date(candidate.savedAt).toLocaleString()} 的本机未保存副本。恢复只填入编辑器，不会直接覆盖网站。</p>{candidate.baseline !== active.current?.baseline && <p className="text-amber-700">服务器内容或编辑初始状态已变化，请核对后再保存。</p>}<div className="flex gap-4"><button type="button" className="min-h-11 text-brand underline" onClick={() => resolve(true)}>恢复本机副本</button><button type="button" className="min-h-11 underline" onClick={() => resolve(false)}>丢弃副本，使用当前版本</button></div></> : null}
      <p role="status">{message || '修改后自动备份到此浏览器，保留 7 天。请仍使用保存按钮；换设备或清理浏览器数据后无法找回。'}</p>
      {!candidate && active.current?.paused && <button type="button" className="min-h-11 underline" onClick={() => {
        try {
          const copy = read(key);
          if (copy) { setCandidate(copy); return; }
          if (active.current) { active.current.paused = false; active.current.nonce = null; }
          setMessage('可继续编辑；下次修改时恢复本机备份。');
        } catch { setMessage('存储仍不可用，请先保存到网站。'); }
      }}>继续编辑当前内容</button>}
    </aside>;
  return { clear, notice, hasCandidate: !!candidate };
}
