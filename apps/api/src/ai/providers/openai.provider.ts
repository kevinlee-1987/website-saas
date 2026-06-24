import { Injectable, Logger } from '@nestjs/common';
import {
  AiGenerateOutput,
  AiGenerateParams,
  AiModelTier,
  AiProvider,
  normalizeProviderError,
  stubUsage,
} from './ai-provider';
import { buildStubText } from './stub-text';

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_MAX_TOKENS = 1500;

// 模型档位(占位,可调):cheap=gpt-4o-mini,quality=gpt-4o。
const MODEL_BY_TIER: Record<AiModelTier, string> = {
  cheap: 'gpt-4o-mini',
  quality: 'gpt-4o',
};

// OpenAI Chat Completions API。无 key → stub。
// DeepSeek 等 OpenAI 兼容供应商可继承本类,只改 baseURL / apiKey / 模型档位。
@Injectable()
export class OpenaiProvider implements AiProvider {
  readonly name: string = 'openai';
  protected readonly logger = new Logger(OpenaiProvider.name);
  protected readonly baseUrl: string = OPENAI_URL;
  protected readonly modelByTier: Record<AiModelTier, string> = MODEL_BY_TIER;

  modelFor(tier: AiModelTier): string {
    return this.modelByTier[tier];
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
      const messages: { role: string; content: string }[] = [];
      if (params.system) messages.push({ role: 'system', content: params.system });
      messages.push({ role: 'user', content: params.prompt });

      const res = await fetch(this.baseUrl, {
        method: 'POST',
        signal: params.signal,
        headers: {
          authorization: `Bearer ${apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: params.maxTokens ?? DEFAULT_MAX_TOKENS,
        }),
      });

      if (!res.ok) {
        const status = res.status;
        await res.text().catch(() => '');
        this.logger.error(`${this.name} API 返回 ${status}`);
        throw new Error(`${this.name} 调用失败(${status})`);
      }

      const data: any = await res.json();
      const text = String(data?.choices?.[0]?.message?.content ?? '');
      const tokensIn = Number(data?.usage?.prompt_tokens ?? 0);
      const tokensOut = Number(data?.usage?.completion_tokens ?? 0);
      return { text, tokensIn, tokensOut, model };
    } catch (err) {
      this.logger.error(
        `${this.name} 调用异常: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      throw normalizeProviderError(err, this.name);
    }
  }
}
