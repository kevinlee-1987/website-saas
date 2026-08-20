import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import type { Response } from 'express';
import { CacheService } from './cache.service';
import type { AppRequest } from '../request.types';

// 写后失效(节点 7.3)。全局挂载:任何**成功的非 GET 请求**,只要能确定所属租户,
// 就把该租户的公开读缓存整体失效(代际号 +1)。
//
// 为什么不在各 service 里逐个点失效:公开内容的写入口分散在 page / product / post /
// theme / seo / media 等十几处,漏喊一处就是「发布了但前台不变」的线上事故。
// 统一在出口按租户粗粒度失效,代价只是偶尔多重建一次 60s 的缓存,换取「不可能漏」。
//
// 跨租户的写(平台侧共享模板发布)不走这里 —— 那类操作在各自 service 里显式失效
// 受影响的全部租户(见 custom-template.service)。
@Injectable()
export class WriteInvalidateInterceptor implements NestInterceptor {
  constructor(private readonly cache: CacheService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();

    const http = ctx.switchToHttp();
    const req = http.getRequest<AppRequest>();
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return next.handle();
    }

    return next.handle().pipe(
      tap(() => {
        const res = http.getResponse<Response>();
        if (res.statusCode >= 400) return;
        // 后台写用已鉴权的 tenant 上下文;公开写(询价/表单提交)用中间件解析的租户。
        const tenantId = req.tenant?.tenantId ?? req.resolvedTenant?.tenantId;
        if (tenantId) void this.cache.invalidateTenant(tenantId);
      }),
    );
  }
}
