import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Observable, of } from 'rxjs';
import { tap } from 'rxjs/operators';
import type { Response } from 'express';
import { CacheService } from './cache.service';
import type { AppRequest } from '../request.types';

// 公开读端点缓存拦截器(节点 7.3)。
//
// 只缓存「无身份的公开 GET 读」:
//   - 非 GET → 跳过
//   - 带 Authorization / Cookie → 跳过(可能是带身份的响应,绝不入公共缓存)
//   - 未解析到租户 → 跳过(拿不到租户 id 就没有安全的键)
// 键的租户段由 CacheService.buildKey 强制,指纹只覆盖 path + 已排序 query。
//
// 同时给响应带上 CDN 可用的 Cache-Control(s-maxage + SWR):边缘按 Host 分租户,
// 与本层同一套 TTL;发布失效对边缘不生效,故 s-maxage 取与本层相同的短 TTL。
@Injectable()
export class PublicCacheInterceptor implements NestInterceptor {
  constructor(private readonly cache: CacheService) {}

  async intercept(
    ctx: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const http = ctx.switchToHttp();
    const req = http.getRequest<AppRequest>();
    const res = http.getResponse<Response>();

    if (!this.cacheable(req)) return next.handle();

    const tenantId = req.resolvedTenant!.tenantId;
    const fingerprint = this.fingerprint(req);

    const hit = await this.cache.get<unknown>(tenantId, fingerprint);
    if (hit !== undefined) {
      this.setHeaders(res, 'HIT');
      return of(hit);
    }

    this.setHeaders(res, 'MISS');
    return next.handle().pipe(
      tap((body) => {
        // 只缓存 2xx 正常响应;异常走过滤器不会进这里。
        if (res.statusCode >= 200 && res.statusCode < 300 && body !== undefined) {
          void this.cache.set(tenantId, fingerprint, body);
        }
      }),
    );
  }

  private cacheable(req: AppRequest): boolean {
    if (req.method !== 'GET') return false;
    if (!req.resolvedTenant?.tenantId) return false;
    const headers = req.headers ?? {};
    if (headers.authorization) return false;
    if (headers.cookie) return false;
    return true;
  }

  // path + 排序后的 query。排序保证 ?a=1&b=2 与 ?b=2&a=1 命中同一条。
  private fingerprint(req: AppRequest): string {
    const url = req.originalUrl ?? req.url ?? '';
    const [path, rawQuery = ''] = url.split('?');
    const params = [...new URLSearchParams(rawQuery).entries()].sort(
      ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0),
    );
    const canonical = `${path}?${params.map(([k, v]) => `${k}=${v}`).join('&')}`;
    return createHash('sha256').update(canonical).digest('hex').slice(0, 32);
  }

  private setHeaders(res: Response, state: 'HIT' | 'MISS'): void {
    const ttl = this.cache.ttlSeconds;
    res.setHeader('X-Cache', state);
    res.setHeader(
      'Cache-Control',
      `public, max-age=0, s-maxage=${ttl}, stale-while-revalidate=${ttl * 5}`,
    );
    // 同一 URL 在不同租户域名下内容不同:提示边缘按 Host 分桶。
    res.setHeader('Vary', 'Host, X-Tenant-Slug, Accept-Encoding');
  }
}
