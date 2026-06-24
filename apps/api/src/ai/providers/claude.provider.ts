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

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';
const DEFAULT_MAX_TOKENS = 1500;

// 模型档位:cheap=haiku 档(分类/打标),quality=sonnet 档(复杂生成)。
const MODEL_BY_TIER: Record<AiModelTier, string> = {
  cheap: 'claude-haiku-4-5',
  quality: 'claude-sonnet-4-6',
};

// Anthropic Messages API。无 key → stub。
@Injectable()
export class ClaudeProvider implements AiProvider {
  readonly name = 'claude';
  private readonly logger = new Logger(ClaudeProvider.name);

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
      const res = await fetch(ANTHROPIC_URL, {
        method: 'POST',
        signal: params.signal,
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': ANTHROPIC_VERSION,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model,
          max_tokens: params.maxTokens ?? DEFAULT_MAX_TOKENS,
          ...(params.system ? { system: params.system } : {}),
          messages: [{ role: 'user', content: params.prompt }],
        }),
      });

      if (!res.ok) {
        // 不透传模型原始错误体,只记日志 + 抛友好错误。
        const status = res.status;
        await res.text().catch(() => '');
        this.logger.error(`Anthropic API 返回 ${status}`);
        throw new Error(`Claude 调用失败(${status})`);
      }

      const data: any = await res.json();
      const text: string =
        Array.isArray(data?.content) && data.content[0]?.type === 'text'
          ? String(data.content[0].text ?? '')
          : '';
      const tokensIn = Number(data?.usage?.input_tokens ?? 0);
      const tokensOut = Number(data?.usage?.output_tokens ?? 0);
      return { text, tokensIn, tokensOut, model };
    } catch (err) {
      // 不泄漏 key / 原始响应体;但保留 AbortError(超时)与状态码(供 gateway 重试/failover 判定)。
      this.logger.error(
        `Claude 调用异常: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      throw normalizeProviderError(err, 'Claude');
    }
  }
}
