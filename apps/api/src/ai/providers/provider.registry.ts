import { Injectable } from '@nestjs/common';
import type { AiProvider } from './ai-provider';
import { ClaudeProvider } from './claude.provider';
import { OpenaiProvider } from './openai.provider';
import { GeminiProvider } from './gemini.provider';

// 供应商注册表 / 选择器。
//
// key/model 的解析已上移到 gateway(用 AppConfigService:DB > env)。
// 本注册表只按名字返回 provider 实例(无 key 时 provider 自动走 stub)。
//
// 扩展新供应商(如 DeepSeek):
//   1) 写一个 provider 类实现 AiProvider。DeepSeek 是 OpenAI 兼容协议,
//      直接 `class DeepseekProvider extends OpenaiProvider` 并覆盖
//      name / baseUrl(https://api.deepseek.com/v1/chat/completions)
//      / modelByTier(cheap=deepseek-chat,quality=deepseek-chat;打分用 chat 不用 reasoner)。
//   2) 在下方构造函数把实例 push 进 this.providers 并登记到 this.byName。
// 不需要改 gateway / service。
@Injectable()
export class ProviderRegistry {
  private readonly byName = new Map<string, AiProvider>();
  private readonly providers: AiProvider[];

  constructor(
    claude: ClaudeProvider,
    openai: OpenaiProvider,
    gemini: GeminiProvider,
  ) {
    this.providers = [claude, openai, gemini];
    for (const p of this.providers) this.byName.set(p.name, p);
  }

  // 按名字取 provider;未知名字回退到 claude(或第一个)。
  // 默认供应商由 gateway 经 AppConfigService.resolveDefaultProvider() 决定后传入 name。
  get(name?: string): AiProvider {
    const target = (name?.trim() || 'claude').toLowerCase();
    return this.byName.get(target) ?? this.byName.get('claude') ?? this.providers[0];
  }

  // failover 链:默认家在前,其余已注册供应商按注册顺序跟随(去重)。
  // gateway 据此在默认家重试耗尽后,逐个降级到「有 key 的下一家」。
  // 仅用于排序;是否真正调用由 gateway 按「有 key」过滤。
  failoverChain(defaultName?: string): AiProvider[] {
    const head = this.get(defaultName);
    const rest = this.providers.filter((p) => p.name !== head.name);
    return [head, ...rest];
  }
}
