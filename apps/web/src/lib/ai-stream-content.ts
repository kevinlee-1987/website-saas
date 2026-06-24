"use client";

import { api, streamAiContent } from "@/lib/api";
import type { AiGenerateContentDto } from "@/lib/api";
import { aiErrorMessage, notifyAiCreditsChanged } from "@/lib/ai-credits";

// 共享的「内容生成流式入框」逻辑, 供产品/文章/页面表单复用。
// 优先 SSE 逐段写入目标字段; 流式整体不可用且一字未出时回退非流式 api.aiContent。
// onChunk 收到的是累积后的完整文本(直接 set 进 textarea), 便于调用方一行 setState。
// 完成: 调 notifyAiCreditsChanged 刷新余额; 返回是否成功(供调用方决定提示语)。
//
// signal: 由调用方持有的 AbortController.signal, 用于「停止」按钮中途中断;
//   中断保留已生成内容(不回退、不报错)。
export async function streamContentInto(
  dto: AiGenerateContentDto,
  opts: {
    signal: AbortSignal;
    onChunk: (fullText: string) => void; // 累积文本, 直接写入文本框
    onError: (message: string) => void;
  },
): Promise<boolean> {
  let acc = "";
  let got = false;
  let creditsChanged = false;

  try {
    await streamAiContent(
      dto,
      {
        onDelta: (chunk) => {
          got = true;
          acc += chunk;
          opts.onChunk(acc);
        },
        onDone: (meta) => {
          if (meta.creditsConsumed && meta.creditsConsumed > 0) {
            creditsChanged = true;
          }
        },
        onError: (msg) => {
          // 已开流后的错误(额度不足 402 / 审核拦截 等): 友好提示, 保留已生成内容。
          opts.onError(msg);
        },
      },
      opts.signal,
    );
  } catch {
    // 流式整体不可用(且尚未吐字)→ 回退非流式一次性生成。
    if (!got && !opts.signal.aborted) {
      try {
        const res = await api.aiContent(dto);
        opts.onChunk(res.text);
        got = true;
        creditsChanged = true;
      } catch (e) {
        opts.onError(aiErrorMessage(e));
      }
    }
  }

  if (creditsChanged) notifyAiCreditsChanged();
  return got;
}
