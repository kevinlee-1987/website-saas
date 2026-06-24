// Provider 调用可靠性封装:超时(AbortController)+ 指数退避重试 + 尊重 Retry-After。
// 这里只做「单家 provider 的一次稳健调用」;failover(跨家降级)在 gateway 编排。
//
// 设计原则:
//   - 不改 AiProvider 抽象的对外语义;在 gateway 内部用本工具包装 provider.generate。
//   - provider 内部已脱敏(只抛「xxx 调用失败(<status>)」),这里据 message 解析状态码判定可否重试。
//   - stub 模式(无 key)的调用不会抛错,自然零重试、零额外延迟。

import { Logger } from '@nestjs/common';

// 可调参数(env 覆盖;给商用默认)。
export interface ResilienceConfig {
  timeoutMs: number; // 单次调用超时
  retries: number; // 失败后的额外重试次数(不含首次)
  baseDelayMs: number; // 退避基数
  maxDelayMs: number; // 退避上限
}

function envNum(name: string, def: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : def;
}

// 从 env 解析(带正数校验 + 默认),供 gateway 构造时读取。
// timeoutMs 是「普通文本任务」的默认值;长任务由 perFeatureTimeoutMs 覆盖(见下)。
export function resolveResilienceConfig(): ResilienceConfig {
  return {
    timeoutMs: envNum('AI_TIMEOUT_MS', 45_000),
    // 0 也是合法配置(关重试):单独处理,避免被 >0 校验吞掉。
    retries: (() => {
      const v = Number(process.env.AI_RETRIES);
      return Number.isFinite(v) && v >= 0 ? Math.floor(v) : 2;
    })(),
    baseDelayMs: envNum('AI_RETRY_BASE_MS', 400),
    maxDelayMs: envNum('AI_RETRY_MAX_MS', 4_000),
  };
}

// 单次调用可覆盖的项:超时 + 重试次数。不传则用 ResilienceConfig 默认。
export interface CallOverrides {
  timeoutMs?: number;
  retries?: number;
}

// 按 feature 的超时表(ms)。长任务(整站生成/Agent 规划/长文翻译)正常就要几十秒~分钟级,
// 一刀切 30s 会把它们误杀。这里给足时间;普通文本任务用 cfg.timeoutMs 默认。
// env 可逐项覆盖:AI_TIMEOUT_MS_<FEATURE 大写>(如 AI_TIMEOUT_MS_SITE_GEN)。
// 返回 undefined → 调用方回落到 ResilienceConfig.timeoutMs(普通文本默认 45s)。
const FEATURE_TIMEOUT_DEFAULTS_MS: Record<string, number> = {
  site_gen: 120_000, // 整站生成/向导落地:大 JSON、maxTokens 4000,给足分钟级
  agent: 90_000, // Agent 规划:结构化 + 读租户快照
  translate: 60_000, // 长文翻译
  // image 不走文本链;其超时由 gateway 单独传(见 IMAGE_TIMEOUT_MS)
};

export function featureTimeoutMs(feature: string): number | undefined {
  const envKey = `AI_TIMEOUT_MS_${feature.toUpperCase()}`;
  const raw = Number(process.env[envKey]);
  if (Number.isFinite(raw) && raw > 0) return Math.floor(raw);
  return FEATURE_TIMEOUT_DEFAULTS_MS[feature];
}

// 生图超时(ms):图模型比文本慢,给足时间;重试始终为 0(生图有副作用,绝不重试)。
// env 可覆盖 AI_IMAGE_TIMEOUT_MS。
export function imageTimeoutMs(): number {
  return envNum('AI_IMAGE_TIMEOUT_MS', 120_000);
}

// provider 抛出的错误里若含 (NNN) 状态码,解析出来用于判定可重试性。
// 形如「Claude 调用失败(429)」「openai 调用失败(503)」。
function parseStatus(err: unknown): number | null {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const m = msg.match(/\((\d{3})\)/);
  if (!m) return null;
  const code = Number(m[1]);
  return Number.isFinite(code) ? code : null;
}

// 超时(AbortError)由本工具抛出,标记成可重试。
class TimeoutError extends Error {
  constructor() {
    super('AI 调用超时');
    this.name = 'TimeoutError';
  }
}

// 可重试判定:超时 / 429 / 5xx 才重试;4xx(除 429)是确定性失败,不重试(省钱、快速失败)。
function isRetryable(err: unknown): boolean {
  if (err instanceof TimeoutError) return true;
  const status = parseStatus(err);
  if (status === null) {
    // 无状态码(网络异常 / fetch 抛错):provider 已统一抛「xxx 调用失败」,视为可重试一次。
    return true;
  }
  if (status === 429) return true;
  return status >= 500 && status <= 599;
}

// Retry-After:provider 没把它透出来(已脱敏),这里用退避兜底;
// 若未来 provider 在 message 里带 "retry-after:NN",可解析。当前实现先尝试解析,失败用退避。
function retryAfterMs(err: unknown): number | null {
  const msg = err instanceof Error ? err.message : '';
  const m = msg.match(/retry-after[:=]?\s*(\d+)/i);
  if (!m) return null;
  const sec = Number(m[1]);
  return Number.isFinite(sec) && sec >= 0 ? sec * 1000 : null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// 指数退避 + jitter(全抖动):delay = random(0, min(max, base * 2^attempt))。
function backoffDelay(attempt: number, cfg: ResilienceConfig): number {
  const ceil = Math.min(cfg.maxDelayMs, cfg.baseDelayMs * 2 ** attempt);
  return Math.floor(Math.random() * ceil);
}

// 单次稳健调用:超时包裹 + 退避重试。
// fn 接收 AbortSignal,需把它透传给底层 fetch(provider 已支持 params.signal)。
// 全部重试耗尽后抛最后一次错误(由 gateway 决定是否 failover 到下一家)。
// overrides:按 feature 覆盖超时 / 重试次数(长任务给更长超时;生图传 retries=0 关重试)。
export async function callWithResilience<T>(
  cfg: ResilienceConfig,
  logger: Logger,
  providerName: string,
  fn: (signal: AbortSignal) => Promise<T>,
  overrides?: CallOverrides,
): Promise<T> {
  const timeoutMs =
    overrides?.timeoutMs && overrides.timeoutMs > 0
      ? Math.floor(overrides.timeoutMs)
      : cfg.timeoutMs;
  const retries =
    overrides?.retries !== undefined && overrides.retries >= 0
      ? Math.floor(overrides.retries)
      : cfg.retries;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fn(controller.signal);
    } catch (err) {
      // 超时(abort)归一成 TimeoutError 便于判定与日志。
      const normalized =
        controller.signal.aborted && !(err instanceof TimeoutError)
          ? new TimeoutError()
          : err;
      lastErr = normalized;

      const canRetry = attempt < retries && isRetryable(normalized);
      if (!canRetry) throw normalized;

      const wait = retryAfterMs(normalized) ?? backoffDelay(attempt, cfg);
      logger.warn(
        `${providerName} 调用失败(第 ${attempt + 1} 次),${wait}ms 后重试: ${
          normalized instanceof Error ? normalized.message : 'unknown'
        }`,
      );
      await sleep(wait);
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}
