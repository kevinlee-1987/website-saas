// 统一的 AI 供应商抽象。每家(Claude / OpenAI / Gemini / ...)实现该接口。
// 新增一家(如 DeepSeek)只需:写一个实现该接口的 provider 类 + 在 provider.registry 登记。

export interface AiGenerateParams {
  model?: string;
  system?: string;
  prompt: string;
  maxTokens?: number;
  // 由 gateway 解析后传入(DB > env);无 key → stub。provider 不再自己读 env。
  apiKey?: string;
  // 可选:由 gateway 的可靠性封装传入,用于超时中断 fetch(additive,不破坏现有调用)。
  signal?: AbortSignal;
}

export interface AiGenerateOutput {
  text: string;
  tokensIn: number;
  tokensOut: number;
  model: string;
}

// 功能档位:cheap(便宜:分类/打标,如 haiku 档)/ quality(质量:复杂生成,如 sonnet 档)。
export type AiModelTier = 'cheap' | 'quality';

// 流式增量回调:provider 每解析出一段新增文本就调用一次(只传增量,不传累计)。
export type OnDelta = (chunk: string) => void;

export interface AiProvider {
  readonly name: string; // 'claude' | 'openai' | 'gemini' | ...
  // key/model 由 gateway 解析后通过 params 传入;无 key → stub。
  generate(params: AiGenerateParams): Promise<AiGenerateOutput>;
  // 按功能档位给代码默认模型(实际模型由 gateway 用 resolveModel ?? modelFor 决定)。
  modelFor(tier: AiModelTier): string;
  // 可选:流式生成。onDelta(增量) 逐段回调;返回累计结果(text 为全文)用于计量。
  // 真流式(如 Gemini)逐 chunk 回调;无原生流式的家(Claude/OpenAI/stub)由 gateway 降级模拟,
  // 因此本方法为可选,未实现时 gateway 自动回落到「generate 一次拿全量 → 分块吐」。
  // 必须透传 params.signal:取消(AbortSignal)即停止拉流。
  generateStream?(
    params: AiGenerateParams,
    onDelta: OnDelta,
  ): Promise<AiGenerateOutput>;
}

// 模拟流式:无原生流式的 provider 复用——先 generate 一次拿全量,再把全文按固定块大小
// 逐段吐给 onDelta,保证接口统一、stub/Claude/OpenAI 也能走 SSE。
// 透传 signal:每段前检查是否已取消(取消则停止继续吐,返回「已吐部分」用于按量结算)。
export async function simulateStream(
  provider: AiProvider,
  params: AiGenerateParams,
  onDelta: OnDelta,
  chunkSize = 24,
): Promise<AiGenerateOutput> {
  const out = await provider.generate(params);
  const text = out.text ?? '';
  let emitted = '';
  for (let i = 0; i < text.length; i += chunkSize) {
    if (params.signal?.aborted) break;
    const chunk = text.slice(i, i + chunkSize);
    emitted += chunk;
    onDelta(chunk);
  }
  // 若中途取消,返回「已吐部分」作为累计文本(tokensOut 按已吐比例近似)。
  if (emitted.length < text.length && text.length > 0) {
    const ratio = emitted.length / text.length;
    return {
      text: emitted,
      tokensIn: out.tokensIn,
      tokensOut: Math.max(0, Math.round(out.tokensOut * ratio)),
      model: out.model,
    };
  }
  return out;
}

// 粗略 token 估算(stub 用,确定性):约 4 字符/token。
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

// catch 归一:仍不泄漏 key / 原始响应体,但保留两类「可重试信号」给 gateway 的可靠性封装:
//   1) AbortError(超时中断)→ 原样抛出,让 resilience 据 signal.aborted 归一成超时;
//   2) 已带「xxx 调用失败(<status>)」的错误 → 原样抛出,保住状态码用于重试判定;
//   3) 其余(fetch/解析异常)→ 抛通用「<name> 调用失败」(无状态码,resilience 视为可重试一次)。
export function normalizeProviderError(err: unknown, providerName: string): Error {
  if (err instanceof Error) {
    if (err.name === 'AbortError') return err;
    if (/\(\d{3}\)$/.test(err.message)) return err;
  }
  return new Error(`${providerName} 调用失败`);
}

// stub 共享:无 key 时返回确定性样例 token 用量(各家 provider 复用)。
// text 由各 provider 自己生成(沿用现有 stub 文本风格)。
export function stubUsage(
  system: string | undefined,
  prompt: string,
  text: string,
): { tokensIn: number; tokensOut: number } {
  return {
    tokensIn: estimateTokens((system ?? '') + prompt),
    tokensOut: 64 + estimateTokens(text),
  };
}
