import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { captureException } from './sentry';

// 全局异常过滤器:统一捕获所有异常,保持原有响应体不变(HttpException 用其 getResponse,
// 其余走通用 500),但为 5xx 记完整堆栈 + 上报 Sentry —— 杜绝生产 500 静默丢失。
// 4xx(除 404 噪声)记一行便于排查越权/校验失败。带 requestId/租户上下文可与访问日志串联。
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<
      Request & { id?: string; resolvedTenant?: { slug?: string } }
    >();

    const isHttp = exception instanceof HttpException;
    const status = isHttp
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;
    const body: unknown = isHttp
      ? exception.getResponse()
      : { statusCode: status, message: 'Internal server error' };

    const meta = {
      reqId: req?.id,
      method: req?.method,
      path: req?.originalUrl ?? req?.url,
      status,
      tenant: req?.resolvedTenant?.slug,
    };

    if (status >= 500) {
      const err =
        exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error(`${JSON.stringify(meta)} ${err.message}`, err.stack);
      captureException(err, meta);
    } else if (status !== HttpStatus.NOT_FOUND) {
      const msg =
        body && typeof body === 'object' && 'message' in body
          ? (body as { message: unknown }).message
          : body;
      this.logger.warn(
        `${JSON.stringify(meta)} ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`,
      );
    }

    if (!res.headersSent) {
      res.status(status).json(body);
    }
  }
}
