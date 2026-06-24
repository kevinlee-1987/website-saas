"use client";

import { useEffect, useRef, useState } from "react";
import { api, getPublicTenantSlug, streamAiChat } from "@/lib/api";
import type { AiChatDto } from "@/lib/api";
import { useT } from "@/components/site/SiteLangProvider";

type Msg = { role: "user" | "assistant"; content: string };

// 服务端会再做封顶, 这里本地只保留最近若干轮一起回传作为上下文。
const MAX_HISTORY = 8;

// 对外站点右下角访客聊天气泡。优先走 SSE 流式 /site/ai-chat/stream:
//   - 不带 Authorization, 仅带 X-Tenant-Slug (由 getPublicTenantSlug 从 host/默认解析);
//   - 助手气泡逐字追加(打字机), 生成中显示「停止」按钮(abort 保留已生成内容);
//   - 流式不可用 / 整段失败且未吐字时, 回退非流式 api.aiChat;
//   - 额度不足等后端以 error 事件 / 兜底 reply 给出, 友好显示, 不弹报错。
export function ChatWidget() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", content: t("chat.greeting") },
  ]);
  const listRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Auto-scroll to the latest message whenever the thread or panel changes.
  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open, busy]);

  // 卸载时中断在途流, 避免对已卸载组件 setState。
  useEffect(() => () => abortRef.current?.abort(), []);

  // 往最后一条助手气泡追加文本(流式逐 token 调用)。
  function appendToLastAssistant(delta: string) {
    setMessages((m) => {
      const last = m[m.length - 1];
      if (last?.role !== "assistant") return m;
      return [...m.slice(0, -1), { ...last, content: last.content + delta }];
    });
  }

  function stop() {
    abortRef.current?.abort();
  }

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    // 追加用户气泡 + 一个空的助手气泡(供逐字填充)。
    const userMsg: Msg = { role: "user", content: text };
    const history: AiChatDto["history"] = [...messages, userMsg]
      .slice(-MAX_HISTORY)
      .map((m) => ({ role: m.role, content: m.content }));
    setMessages((m) => [...m, userMsg, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);

    const ac = new AbortController();
    abortRef.current = ac;
    let got = false; // 是否已有任意 delta 吐出(决定能否安全回退)

    try {
      await streamAiChat(
        { message: text, history },
        {
          onDelta: (chunk) => {
            got = true;
            appendToLastAssistant(chunk);
          },
          onDone: () => {
            // 极少数情况: 流正常结束但一个字都没吐 → 给兜底句。
            if (!got) {
              setMessages((m) => {
                const last = m[m.length - 1];
                if (last?.role === "assistant" && !last.content) {
                  return [
                    ...m.slice(0, -1),
                    { ...last, content: t("chat.received") },
                  ];
                }
                return m;
              });
            }
          },
          onError: (msg) => {
            // 已经吐过字: 不覆盖已生成内容, 仅追加一行友好提示。
            if (got) {
              appendToLastAssistant(`\n（${msg}）`);
            } else {
              setMessages((m) => {
                const last = m[m.length - 1];
                if (last?.role === "assistant") {
                  return [...m.slice(0, -1), { ...last, content: msg }];
                }
                return m;
              });
            }
          },
        },
        ac.signal,
        getPublicTenantSlug(),
      );
    } catch {
      // 流式整体不可用(且尚未吐字)→ 回退非流式一次性回复。
      if (!got && !ac.signal.aborted) {
        try {
          const res = await api.aiChat({ message: text, history }, getPublicTenantSlug());
          setMessages((m) => {
            const last = m[m.length - 1];
            if (last?.role === "assistant") {
              return [...m.slice(0, -1), { ...last, content: res.reply }];
            }
            return m;
          });
          got = true;
        } catch {
          /* 下面统一兜底 */
        }
      }
      if (!got) {
        setMessages((m) => {
          const last = m[m.length - 1];
          if (last?.role === "assistant" && !last.content) {
            return [
              ...m.slice(0, -1),
              { ...last, content: t("chat.error") },
            ];
          }
          return m;
        });
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  return (
    <>
      {/* 气泡按钮 */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? t("chat.close") : t("chat.open")}
        className="fixed bottom-5 right-5 z-50 grid h-14 w-14 place-items-center rounded-full shadow-card transition-transform hover:scale-105"
        style={{ background: "rgb(var(--brand))", color: "rgb(var(--brand-fg))" }}
      >
        {open ? (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
          </svg>
        ) : (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 11.5a8.38 8.38 0 0 1-9 8.5 9 9 0 0 1-4-1L3 20l1-4a8.5 8.5 0 0 1-1-4 8.38 8.38 0 0 1 8.5-9 8.5 8.5 0 0 1 9 8.5Z" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>

      {/* 对话面板 — 移动端撑满宽度 */}
      {open && (
        <div className="fixed bottom-24 right-4 left-4 z-50 flex max-h-[70vh] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card sm:left-auto sm:w-[22rem]">
          <div
            className="flex items-center justify-between px-4 py-3"
            style={{ background: "rgb(var(--brand))", color: "rgb(var(--brand-fg))" }}
          >
            <span className="text-sm font-semibold">{t("chat.title")}</span>
            <button type="button" onClick={() => setOpen(false)} aria-label={t("chat.closeBtn")} className="opacity-80 hover:opacity-100">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
            {messages.map((m, i) => {
              // 生成中的空助手气泡: 先显示「正在输入…」, 有字后切为正文。
              const isStreamingEmpty =
                busy && m.role === "assistant" && i === messages.length - 1 && !m.content;
              return (
                <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                  <div
                    className={
                      "max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm " +
                      (m.role === "user"
                        ? "bg-brand text-brand-fg"
                        : "bg-surface-2 text-text")
                    }
                  >
                    {isStreamingEmpty ? (
                      <span className="text-text-soft">{t("chat.typing")}</span>
                    ) : (
                      m.content
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 border-t border-border p-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              placeholder={t("chat.placeholder")}
              className="h-10 flex-1 rounded-lg border border-border bg-surface px-3 text-sm text-text outline-none focus:border-brand"
            />
            {busy ? (
              <button
                type="button"
                onClick={stop}
                className="h-10 rounded-lg border border-border px-4 text-sm font-medium text-text hover:bg-surface-2"
              >
                {t("chat.stop")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void send()}
                disabled={!input.trim()}
                className="h-10 rounded-lg px-4 text-sm font-medium disabled:opacity-50"
                style={{ background: "rgb(var(--brand))", color: "rgb(var(--brand-fg))" }}
              >
                {t("chat.send")}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
