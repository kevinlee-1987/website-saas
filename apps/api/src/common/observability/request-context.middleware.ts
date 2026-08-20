import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import { MetricsService } from './metrics.service';

// 请求上下文:为每个请求赋 requestId(透传 x-request-id 或生成),响应结束时输出一行
// 结构化访问日志(method/path/status/耗时/租户/reqId)。便于生产按 requestId 串联日志与
// Sentry 上报。为避免开发噪声,2xx 访问日志默认不打,设 LOG_HTTP=1 开启;4xx/5xx 恒打。
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');
  private readonly logAll = process.env.LOG_HTTP === '1';

  constructor(private readonly metrics: MetricsService) {}

  use(
    req: Request & { id?: string; resolvedTenant?: { slug?: string } },
    res: Response,
    next: NextFunction,
  ): void {
    const incoming = req.header('x-request-id');
    const id =
      incoming && incoming.trim() ? incoming.trim().slice(0, 128) : randomUUID();
    req.id = id;
    res.setHeader('x-request-id', id);

    const start = Date.now();
    res.on('finish', () => {
      const status = res.statusCode;
      const durationMs = Date.now() - start;
      this.metrics.observeHttp(req.method, status, durationMs);
      if (status < 400 && !this.logAll) return;
      const line = JSON.stringify({
        reqId: id,
        method: req.method,
        path: req.originalUrl ?? req.url,
        status,
        ms: durationMs,
        tenant: req.resolvedTenant?.slug,
      });
      if (status >= 500) this.logger.error(line);
      else if (status >= 400) this.logger.warn(line);
      else this.logger.log(line);
    });

    next();
  }
}
