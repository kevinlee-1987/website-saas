import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderRegistry } from './providers/provider.registry';
import type {
  AiProviderKeyStatus,
  AppConfigDto,
  TestProviderResult,
} from './types';
import type { TestProviderDto, UpdateAppConfigDto } from './dto';

// 供应商 → 对应 env key 名(DB 空时回退)。
const ENV_KEY_BY_PROVIDER: Record<string, string> = {
  claude: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
  gemini: 'GEMINI_API_KEY',
};

type Provider = 'claude' | 'openai' | 'gemini';
const PROVIDERS: Provider[] = ['claude', 'openai', 'gemini'];

// DB 行内的 key/model 字段名映射。
const DB_KEY_FIELD: Record<Provider, 'claudeApiKey' | 'openaiApiKey' | 'geminiApiKey'> = {
  claude: 'claudeApiKey',
  openai: 'openaiApiKey',
  gemini: 'geminiApiKey',
};
const DB_MODEL_FIELD: Record<Provider, 'claudeModel' | 'openaiModel' | 'geminiModel'> = {
  claude: 'claudeModel',
  openai: 'openaiModel',
  gemini: 'geminiModel',
};

const SINGLETON_ID = 'singleton';
const CACHE_TTL_MS = 5000;

// DB 行(只取需要的字段;与 prisma AppConfig 对齐)。
interface AppConfigRow {
  defaultProvider: string | null;
  claudeApiKey: string | null;
  openaiApiKey: string | null;
  geminiApiKey: string | null;
  claudeModel: string | null;
  openaiModel: string | null;
  geminiModel: string | null;
  creditsPer1kTokens: number | null;
}

export type KeySource = 'db' | 'env' | 'none';

// 平台 API 配置:供应商 key / 默认家 / 模型 / 计价从 DB 管理,DB > env。
// 单行(id='singleton'),5 秒内存缓存;保存后清缓存。
@Injectable()
export class AppConfigService {
  private readonly logger = new Logger(AppConfigService.name);
  private cache: AppConfigRow | null = null;
  private cacheAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ProviderRegistry,
  ) {}

  // 读单行(upsert 保证存在),命中 5 秒缓存。
  private async load(): Promise<AppConfigRow> {
    const now = Date.now();
    if (this.cache && now - this.cacheAt < CACHE_TTL_MS) return this.cache;

    const row = await this.prisma.appConfig.upsert({
      where: { id: SINGLETON_ID },
      create: { id: SINGLETON_ID },
      update: {},
      select: {
        defaultProvider: true,
        claudeApiKey: true,
        openaiApiKey: true,
        geminiApiKey: true,
        claudeModel: true,
        openaiModel: true,
        geminiModel: true,
        creditsPer1kTokens: true,
      },
    });
    this.cache = row;
    this.cacheAt = now;
    return row;
  }

  private clearCache(): void {
    this.cache = null;
    this.cacheAt = 0;
  }

  // ---------- 解析(供 gateway 调用)----------

  // 供应商 key:DB 优先,空则 env;都空则 none。
  async resolveKey(
    provider: string,
  ): Promise<{ key: string | null; source: KeySource }> {
    // Deterministic local/CI suites must never spend real provider credits.
    // Production deliberately ignores this escape hatch.
    if (
      process.env.NODE_ENV !== 'production' &&
      process.env.AI_FORCE_STUB === '1'
    ) {
      return { key: null, source: 'none' };
    }
    const p = provider.toLowerCase() as Provider;
    if (!PROVIDERS.includes(p)) return { key: null, source: 'none' };

    const row = await this.load();
    const dbKey = (row[DB_KEY_FIELD[p]] ?? '').trim();
    if (dbKey) return { key: dbKey, source: 'db' };

    const envName = ENV_KEY_BY_PROVIDER[p];
    const envKey = (process.env[envName] ?? '').trim();
    if (envKey) return { key: envKey, source: 'env' };

    return { key: null, source: 'none' };
  }

  // 默认供应商:DB.defaultProvider 空则 env AI_PROVIDER 空则 'claude'。
  async resolveDefaultProvider(): Promise<string> {
    const row = await this.load();
    const db = (row.defaultProvider ?? '').trim().toLowerCase();
    if (db) return db;
    const env = (process.env.AI_PROVIDER ?? '').trim().toLowerCase();
    if (env) return env;
    return 'claude';
  }

  // 模型:DB.xxxModel,空则 null(provider 用代码默认)。
  async resolveModel(provider: string): Promise<string | null> {
    const p = provider.toLowerCase() as Provider;
    if (!PROVIDERS.includes(p)) return null;
    const row = await this.load();
    const m = (row[DB_MODEL_FIELD[p]] ?? '').trim();
    return m || null;
  }

  // 每 1K token credits:DB 空则 env AI_CREDITS_PER_1K_TOKENS 空则 10。
  async resolveCreditsPer1k(): Promise<number> {
    const row = await this.load();
    if (typeof row.creditsPer1kTokens === 'number' && row.creditsPer1kTokens > 0) {
      return row.creditsPer1kTokens;
    }
    const env = Number(process.env.AI_CREDITS_PER_1K_TOKENS);
    if (Number.isFinite(env) && env > 0) return env;
    return 10;
  }

  // ---------- 配置 DTO(平台读;key 掩码)----------

  // 末 4 位掩码(如 '...sF4k');短 key 仍只露末 4 位。
  private mask(key: string): string {
    const tail = key.slice(-4);
    return `...${tail}`;
  }

  private keyStatus(provider: Provider, row: AppConfigRow): AiProviderKeyStatus {
    const dbKey = (row[DB_KEY_FIELD[provider]] ?? '').trim();
    if (dbKey) {
      return { configured: true, source: 'db', masked: this.mask(dbKey) };
    }
    const envKey = (process.env[ENV_KEY_BY_PROVIDER[provider]] ?? '').trim();
    if (envKey) {
      return { configured: true, source: 'env', masked: this.mask(envKey) };
    }
    return { configured: false, source: 'none' };
  }

  async getConfigDto(): Promise<AppConfigDto> {
    const row = await this.load();
    return {
      defaultProvider: await this.resolveDefaultProvider(),
      providers: {
        claude: this.keyStatus('claude', row),
        openai: this.keyStatus('openai', row),
        gemini: this.keyStatus('gemini', row),
      },
      claudeModel: (row.claudeModel ?? '').trim() || undefined,
      openaiModel: (row.openaiModel ?? '').trim() || undefined,
      geminiModel: (row.geminiModel ?? '').trim() || undefined,
      creditsPer1kTokens: await this.resolveCreditsPer1k(),
    };
  }

  // ---------- 更新 ----------
  // 语义:非空=写;空串("")=清除该 DB 字段(回退 env/默认);省略(undefined)=不动。
  async update(dto: UpdateAppConfigDto): Promise<AppConfigDto> {
    const data: Record<string, unknown> = {};

    // 字符串字段(key / model / defaultProvider):非空写;空串置 null;省略不动。
    const applyStr = (val: string | undefined, field: string) => {
      if (val === undefined) return;
      const v = val.trim();
      data[field] = v === '' ? null : v;
    };

    applyStr(dto.defaultProvider, 'defaultProvider');
    applyStr(dto.claudeApiKey, 'claudeApiKey');
    applyStr(dto.openaiApiKey, 'openaiApiKey');
    applyStr(dto.geminiApiKey, 'geminiApiKey');
    applyStr(dto.claudeModel, 'claudeModel');
    applyStr(dto.openaiModel, 'openaiModel');
    applyStr(dto.geminiModel, 'geminiModel');

    // creditsPer1kTokens:正数写;<=0 视为清除(回退 env/默认);省略不动。
    if (dto.creditsPer1kTokens !== undefined) {
      const n = Number(dto.creditsPer1kTokens);
      data.creditsPer1kTokens = Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
    }

    await this.prisma.appConfig.upsert({
      where: { id: SINGLETON_ID },
      create: { id: SINGLETON_ID, ...data },
      update: data,
    });
    this.clearCache();
    return this.getConfigDto();
  }

  // ---------- 测试连接 ----------
  // 用传入 key(优先)或已存 key 发一个极短测试请求(maxTokens 极小)。
  // 不泄漏 key / 不透传原始错误:失败只返通用 error 文案。
  async test(dto: TestProviderDto): Promise<TestProviderResult> {
    const p = dto.provider.toLowerCase() as Provider;
    if (!PROVIDERS.includes(p)) {
      return { ok: false, error: '未知供应商' };
    }

    // key 优先用传入;否则用已存(DB > env)。
    let key = (dto.apiKey ?? '').trim();
    if (!key) {
      const resolved = await this.resolveKey(p);
      key = resolved.key ?? '';
    }
    if (!key) {
      return { ok: false, error: '未配置 API key' };
    }

    const provider = this.registry.get(p);
    const start = Date.now();
    try {
      const out = await provider.generate({
        prompt: 'ping',
        maxTokens: 1,
        apiKey: key,
      });
      // provider 无 key 才会走 stub;此处 key 必非空,正常应是真实响应。
      const latencyMs = Date.now() - start;
      // text 可能为空(maxTokens=1 截断),只要没抛错即视为连通。
      void out;
      return { ok: true, latencyMs };
    } catch (err) {
      // provider 已脱敏(只抛「xxx 调用失败」),这里再兜底一层通用文案。
      this.logger.error(
        `测试 ${p} 连接失败: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      return { ok: false, error: '连接失败,请检查 key 或网络' };
    }
  }
}
