import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import {
  AiGenerateOutput,
  AiGenerateParams,
  AiModelTier,
  AiProvider,
  OnDelta,
  normalizeProviderError,
  stubUsage,
} from './ai-provider';
import { buildStubText } from './stub-text';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MAX_TOKENS = 1500;

// 生图模型(该 key 实测可用);响应 parts 里取 inlineData(base64 图)。
const IMAGE_MODEL = 'gemini-2.5-flash-image';

// 无 key 时返回的占位图:1x1 透明 PNG(base64),保证本地/CI 链路可跑。
const STUB_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/ePoAAAAAElFTkSuQmCC';

// 生图结果:图字节 + mime + 用的模型。
export interface AiImageOutput {
  buffer: Buffer;
  mimeType: string;
  model: string;
}

// 模型档位:cheap=gemini-2.5-flash(快/省),quality=gemini-2.5-pro(质量)。
// (该 key 实测可用模型,gemini-2.0-pro 不存在;如需换型只改这里。)
const MODEL_BY_TIER: Record<AiModelTier, string> = {
  cheap: 'gemini-2.5-flash',
  quality: 'gemini-2.5-pro',
};

// Google Gemini generateContent API。无 key → stub。
@Injectable()
export class GeminiProvider implements AiProvider {
  readonly name = 'gemini';
  private readonly logger = new Logger(GeminiProvider.name);

  modelFor(tier: AiModelTier): string {
    return MODEL_BY_TIER[tier];
  }

  async generate(params: AiGenerateParams): Promise<AiGenerateOutput> {
    const model = params.model || this.modelFor('quality');
    const apiKey = params.apiKey?.trim() || '';
    if (!apiKey) {
      const text = buildStubText(params.system, params.prompt);
      const { tokensIn, tokensOut } = stubUsage(params.system, params.prompt, text);
      return { text, tokensIn, tokensOut, model };
    }

    try {
      // key 放 query(不进 body / 不入日志)。
      const url = `${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        signal: params.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: params.prompt }] }],
          ...(params.system
            ? { systemInstruction: { parts: [{ text: params.system }] } }
            : {}),
          generationConfig: {
            maxOutputTokens: params.maxTokens ?? DEFAULT_MAX_TOKENS,
          },
        }),
      });

      if (!res.ok) {
        const status = res.status;
        await res.text().catch(() => '');
        this.logger.error(`Gemini API 返回 ${status}`);
        throw new Error(`Gemini 调用失败(${status})`);
      }

      const data: any = await res.json();
      const parts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
      const text = parts
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .join('');
      const tokensIn = Number(data?.usageMetadata?.promptTokenCount ?? 0);
      const tokensOut = Number(data?.usageMetadata?.candidatesTokenCount ?? 0);
      return { text, tokensIn, tokensOut, model };
    } catch (err) {
      this.logger.error(
        `Gemini 调用异常: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      throw normalizeProviderError(err, 'Gemini');
    }
  }

  // 真流式:streamGenerateContent + ?alt=sse,逐 SSE chunk 解析增量文本回调。
  // 透传 signal(取消即停拉流)。无 key → 降级到「stub 全量 → 分块吐」(simulateStream 由 gateway 调度,
  // 但这里 stub 模式直接自吐一段保证非空)。usageMetadata 在末个 chunk 才有 → 累计;缺失则估算兜底。
  async generateStream(
    params: AiGenerateParams,
    onDelta: OnDelta,
  ): Promise<AiGenerateOutput> {
    const model = params.model || this.modelFor('quality');
    const apiKey = params.apiKey?.trim() || '';

    // 无 key:stub 模式。一次性产出 stub 文本并按块吐(确定性,保证本地/CI 流式链路可跑)。
    if (!apiKey) {
      const text = buildStubText(params.system, params.prompt);
      const { tokensIn, tokensOut } = stubUsage(params.system, params.prompt, text);
      const CHUNK = 24;
      let emitted = '';
      for (let i = 0; i < text.length; i += CHUNK) {
        if (params.signal?.aborted) break;
        const c = text.slice(i, i + CHUNK);
        emitted += c;
        onDelta(c);
      }
      const done = emitted.length >= text.length || text.length === 0;
      return {
        text: emitted,
        tokensIn,
        tokensOut: done
          ? tokensOut
          : Math.max(0, Math.round((tokensOut * emitted.length) / text.length)),
        model,
      };
    }

    try {
      const url = `${GEMINI_BASE}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        signal: params.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: params.prompt }] }],
          ...(params.system
            ? { systemInstruction: { parts: [{ text: params.system }] } }
            : {}),
          generationConfig: {
            maxOutputTokens: params.maxTokens ?? DEFAULT_MAX_TOKENS,
          },
        }),
      });

      if (!res.ok || !res.body) {
        const status = res.status;
        await res.text().catch(() => '');
        this.logger.error(`Gemini 流式 API 返回 ${status}`);
        throw new Error(`Gemini 调用失败(${status})`);
      }

      let full = '';
      let tokensIn = 0;
      let tokensOut = 0;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';

      // SSE 行解析:每条事件以空行分隔,数据行以 "data:" 起头(JSON)。
      const consume = (raw: string): void => {
        const line = raw.trim();
        if (!line.startsWith('data:')) return;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') return;
        let obj: any;
        try {
          obj = JSON.parse(payload);
        } catch {
          return; // 半包/噪声行忽略(完整 JSON 由下一轮缓冲拼齐)。
        }
        const parts: any[] = obj?.candidates?.[0]?.content?.parts ?? [];
        const delta = parts
          .map((p) => (typeof p?.text === 'string' ? p.text : ''))
          .join('');
        if (delta) {
          full += delta;
          onDelta(delta);
        }
        const um = obj?.usageMetadata;
        if (um) {
          tokensIn = Number(um.promptTokenCount ?? tokensIn) || tokensIn;
          tokensOut =
            Number(um.candidatesTokenCount ?? tokensOut) || tokensOut;
        }
      };

      // 逐块读 → 按 \n 切行 → 解析。signal 取消时 reader.read() 会抛 AbortError → 上抛。
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          consume(line);
        }
      }
      if (buf.trim()) consume(buf);

      // usageMetadata 缺失时估算兜底(保证计费非零)。
      if (tokensIn === 0) tokensIn = Math.ceil((params.system ?? '').length / 4 + params.prompt.length / 4);
      if (tokensOut === 0) tokensOut = Math.max(1, Math.ceil(full.length / 4));
      return { text: full, tokensIn, tokensOut, model };
    } catch (err) {
      this.logger.error(
        `Gemini 流式异常: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      throw normalizeProviderError(err, 'Gemini');
    }
  }

  // 生图:固定走 Gemini 图模型 :generateContent,从 parts.inlineData 取 base64 图。
  // 无 key → 返 1x1 png 占位(本地/CI 可跑);出错不透传原始错误体。
  async generateImage(
    prompt: string,
    apiKeyRaw?: string,
    signal?: AbortSignal,
  ): Promise<AiImageOutput> {
    const apiKey = apiKeyRaw?.trim() || '';
    if (!apiKey) {
      if (process.env.NODE_ENV === 'production') throw new ServiceUnavailableException('生图服务尚未配置，请联系管理员');
      return {
        buffer: Buffer.from(STUB_PNG_BASE64, 'base64'),
        mimeType: 'image/png',
        model: `${IMAGE_MODEL}(stub)`,
      };
    }

    try {
      const url = `${GEMINI_BASE}/${encodeURIComponent(IMAGE_MODEL)}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
        }),
      });
      if (!res.ok) {
        const status = res.status;
        await res.text().catch(() => '');
        this.logger.error(`Gemini 生图 API 返回 ${status}`);
        throw new Error(`Gemini 生图失败(${status})`);
      }
      const data: any = await res.json();
      const parts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
      const inline = parts.find(
        (p) => p?.inlineData?.data && typeof p.inlineData.data === 'string',
      );
      if (!inline) {
        this.logger.error('Gemini 生图响应未含 inlineData');
        throw new Error('Gemini 生图失败');
      }
      const mimeType: string =
        typeof inline.inlineData.mimeType === 'string'
          ? inline.inlineData.mimeType
          : 'image/png';
      return {
        buffer: Buffer.from(inline.inlineData.data, 'base64'),
        mimeType,
        model: IMAGE_MODEL,
      };
    } catch (err) {
      this.logger.error(
        `Gemini 生图异常: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      throw new Error('Gemini 生图失败');
    }
  }
}
