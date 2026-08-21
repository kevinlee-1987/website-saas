import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { JobQueueService } from '../../jobs/job-queue.service';
import Redis from 'ioredis';

// 公开读缓存(节点 7.3)。
//
// 键格式:`sb:c1:{tenantId}:g{gen}:{指纹}` —— **租户 id 是键的必选段**,
// 键由 buildKey() 统一生成,调用方拿不到「不带租户」的键,结构上杜绝跨租户串读。
//
// 失效用「代际号」:发布/改内容时 INCR `sb:gen:{tenantId}`,该租户所有旧键瞬间成为
// 孤儿(不再被任何新键命中),到 TTL 自然回收。相比 SCAN+DEL,失效是 O(1) 且对
// 多实例天然一致(所有实例读同一个 Redis 代际号)。
//
// 无 REDIS_URL 时退化为进程内 Map(带 TTL + 容量上限)。**单实例才安全**:
// 多实例部署下 A 实例的发布不会失效 B 实例的进程内缓存,启动时会打警告。
const KEY_PREFIX = 'sb:c1';
const GEN_PREFIX = 'sb:gen';

// 进程内回退缓存的容量上限(条),超出按插入顺序淘汰最旧的。
const MEMORY_MAX_ENTRIES = 2_000;

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly redis: Redis | null = null;

  // 回退态:值缓存 + 每租户代际号(与 Redis 同语义)。
  private readonly memory = new Map<string, MemoryEntry>();
  private readonly memoryGen = new Map<string, number>();

  // 默认 TTL(秒)。公开读内容变更由发布失效兜底,TTL 只防「失效漏喊」的长期陈旧。
  readonly ttlSeconds = Math.max(
    1,
    Number.parseInt(process.env.PUBLIC_CACHE_TTL ?? '60', 10) || 60,
  );

  readonly enabled = process.env.PUBLIC_CACHE_DISABLED !== '1';

  // JobQueueService 来自 @Global 的 JobsModule。CDN 清除走队列 ——
  // 它是外部 HTTP 调用,不该挂在写请求的响应路径上,失败也要能重试。
  constructor(private readonly jobs: JobQueueService) {
    const url = process.env.REDIS_URL;
    if (!this.enabled) {
      this.logger.log('公开读缓存:已禁用(PUBLIC_CACHE_DISABLED=1)');
      return;
    }
    if (url) {
      this.redis = new Redis(url, {
        lazyConnect: false,
        maxRetriesPerRequest: 1,
        // 连不上时不要把业务请求拖死:命令快速失败,调用方按 miss 处理。
        enableOfflineQueue: false,
      });
      this.redis.on('error', (e) => {
        // 只记一次量级的告警:缓存不可用不影响正确性,只影响命中率。
        this.logger.warn(`Redis 缓存不可用(按未命中处理): ${String(e)}`);
      });
      this.logger.log('公开读缓存:Redis(多实例一致失效)');
    } else {
      this.logger.warn(
        '公开读缓存:进程内回退(未配 REDIS_URL)。多实例部署请配 Redis,否则发布失效只作用于单个实例。',
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      try {
        await this.redis.quit();
      } catch {
        /* 关闭失败无所谓,进程即将退出 */
      }
    }
  }

  // 取当前租户代际号。取不到(Redis 故障)返回 0 —— 此时读写用同一个代际,
  // 行为退化为「TTL 缓存」,不会串租户。
  private async generation(tenantId: string): Promise<number> {
    if (this.redis) {
      try {
        const raw = await this.redis.get(`${GEN_PREFIX}:${tenantId}`);
        return raw ? Number.parseInt(raw, 10) || 0 : 0;
      } catch {
        return 0;
      }
    }
    return this.memoryGen.get(tenantId) ?? 0;
  }

  // 唯一的建键入口:租户 id 必填且总在键里。
  private buildKey(tenantId: string, gen: number, fingerprint: string): string {
    return `${KEY_PREFIX}:${tenantId}:g${gen}:${fingerprint}`;
  }

  // 读缓存。命中返回反序列化后的值,未命中返回 undefined。
  async get<T>(tenantId: string, fingerprint: string): Promise<T | undefined> {
    if (!this.enabled || !tenantId) return undefined;
    const key = this.buildKey(tenantId, await this.generation(tenantId), fingerprint);

    if (this.redis) {
      try {
        const raw = await this.redis.get(key);
        return raw ? (JSON.parse(raw) as T) : undefined;
      } catch {
        return undefined;
      }
    }

    const hit = this.memory.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt <= Date.now()) {
      this.memory.delete(key);
      return undefined;
    }
    return JSON.parse(hit.value) as T;
  }

  // 写缓存。序列化失败(含循环引用)按不缓存处理,绝不抛给业务响应。
  async set(
    tenantId: string,
    fingerprint: string,
    value: unknown,
    ttlSeconds = this.ttlSeconds,
  ): Promise<void> {
    if (!this.enabled || !tenantId) return;
    let payload: string;
    try {
      payload = JSON.stringify(value);
    } catch {
      return;
    }
    const key = this.buildKey(tenantId, await this.generation(tenantId), fingerprint);

    if (this.redis) {
      try {
        await this.redis.set(key, payload, 'EX', ttlSeconds);
      } catch {
        /* 缓存写失败不影响响应 */
      }
      return;
    }

    if (this.memory.size >= MEMORY_MAX_ENTRIES) {
      const oldest = this.memory.keys().next();
      if (!oldest.done) this.memory.delete(oldest.value);
    }
    this.memory.set(key, {
      value: payload,
      expiresAt: Date.now() + ttlSeconds * 1_000,
    });
  }

  // 发布/内容变更后调用:该租户全部公开读缓存立即失效(代际号 +1)。
  // 失败只告警 —— 宁可短暂陈旧(TTL 内)也不要让发布本身报错。
  async invalidateTenant(tenantId: string): Promise<void> {
    if (!tenantId) return;
    // 边缘缓存要单独清:代际号只作用于本层。以前边缘只能靠短 s-maxage 自然过期,
    // 客户发布后会看到"我改了但线上没变"。放在 enabled 判断之前 ——
    // 本层缓存关掉不代表 CDN 前面就没有缓存了。
    void this.enqueueCdnPurge(tenantId);

    if (!this.enabled) return;
    if (this.redis) {
      try {
        await this.redis.incr(`${GEN_PREFIX}:${tenantId}`);
      } catch (e) {
        this.logger.warn(`缓存失效失败 tenant=${tenantId}: ${String(e)}`);
      }
      return;
    }
    this.memoryGen.set(tenantId, (this.memoryGen.get(tenantId) ?? 0) + 1);
  }

  // 走队列而不是直接调:清除是外部 HTTP 调用,不该挂在写请求的响应路径上,
  // 失败也需要能重试。
  //
  // 幂等键按**分钟**分桶:发布往往是连着来的(改标题、改正文、再发布),
  // 而 purge 接口有速率限制。一分钟内的多次失效收敛成一次清除,
  // 代价是最坏情况下边缘多陈旧几十秒 —— 比被限流后彻底清不掉划算得多。
  private async enqueueCdnPurge(tenantId: string): Promise<void> {
    try {
      const bucket = new Date().toISOString().slice(0, 16); // YYYY-MM-DDTHH:mm
      await this.jobs.enqueue({
        type: 'cache.cdn-purge',
        payload: { tenantId },
        idempotencyKey: `cache.cdn-purge:${tenantId}:${bucket}`,
        tenantId,
        maxAttempts: 3,
      });
    } catch (e) {
      // 清不掉最多是边缘短暂陈旧,绝不能让发布本身失败。
      this.logger.warn(`CDN 清除入队失败 tenant=${tenantId}: ${String(e)}`);
    }
  }
}
