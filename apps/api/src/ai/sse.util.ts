import type { Response } from 'express';
import type { AppRequest } from '../common/request.types';

// SSE 公共工具:统一开流头、写事件、写错误、客户端断开 → abort。
// 用 Express 原生 res.write(Nest 用 @Res() 时不会自动包 JSON / 不会自动 end)。

// 开 SSE 流:设标准头 + 立即 flush(让客户端尽快收到 200 与头,开始监听事件)。
export function openSse(res: Response): void {
  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  // 关掉部分反代(nginx)的缓冲,保证逐 token 实时到达。
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
}

// 写一条 SSE 事件:可选 event 名 + JSON data。data 始终单行(JSON.stringify 不含裸换行)。
export function sseEvent(
  res: Response,
  event: string | undefined,
  data: unknown,
): void {
  if (res.writableEnded) return;
  let frame = '';
  if (event) frame += `event: ${event}\n`;
  frame += `data: ${JSON.stringify(data)}\n\n`;
  res.write(frame);
}

// 写错误事件(不泄漏内部细节,只给一条可读 message)。
export function sseError(res: Response, message: string): void {
  sseEvent(res, 'error', { message });
}

// 客户端断开(req close/aborted)→ abort 传入的 controller。
// 模型调用据该 signal 停止拉流,gateway 按「已生成」结算(不白嫖、不多扣)。
export function abortOnClose(req: AppRequest, ac: AbortController): void {
  const onClose = () => {
    if (!ac.signal.aborted) ac.abort();
  };
  req.on('close', onClose);
  req.on('aborted', onClose);
}
