import { Logger } from '@nestjs/common';

// 错误上报(env 门控 + 软加载):未设 SENTRY_DSN 或未安装 @sentry/node 时完全 no-op,
// 不影响启动/运行/构建。启用方式:`npm i @sentry/node` 并在 .env 设 SENTRY_DSN。
const logger = new Logger('Sentry');

type SentryLike = {
  init: (o: Record<string, unknown>) => void;
  captureException: (e: unknown) => void;
  setContext?: (k: string, v: unknown) => void;
};

let sentry: SentryLike | null = null;

export async function initSentry(): Promise<void> {
  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn) return;
  try {
    // 变量说明符:未安装该包时 TS 不做模块解析(不报 TS2307),运行时 import 失败落 catch。
    const moduleName = '@sentry/node';
    const mod = (await import(moduleName)) as unknown as SentryLike;
    mod.init({
      dsn,
      environment: process.env.NODE_ENV ?? 'development',
      tracesSampleRate: 0,
    });
    sentry = mod;
    logger.log('Sentry 已启用:未捕获异常将上报');
  } catch (e) {
    logger.warn(
      `SENTRY_DSN 已设但 @sentry/node 不可用,错误上报跳过(仍有结构化日志)。${String(e).slice(0, 80)}`,
    );
  }
}

export function captureException(
  err: unknown,
  context?: Record<string, unknown>,
): void {
  if (!sentry) return;
  try {
    if (context && sentry.setContext) sentry.setContext('request', context);
    sentry.captureException(err);
  } catch {
    /* 上报失败绝不影响主流程 */
  }
}
