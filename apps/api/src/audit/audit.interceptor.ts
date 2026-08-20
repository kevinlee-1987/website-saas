import {
  CallHandler, ExecutionContext, HttpException, Injectable, NestInterceptor,
} from '@nestjs/common';
import type { Response } from 'express';
import { catchError, from, mergeMap, Observable, of, throwError } from 'rxjs';
import type { AppRequest } from '../common/request.types';
import { AuditService } from './audit.service';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly audit: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<AppRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method.toUpperCase())) {
      return next.handle();
    }
    return next.handle().pipe(
      mergeMap((value) => from(this.audit.record(request, response.statusCode)).pipe(mergeMap(() => of(value)))),
      catchError((error: unknown) => {
        const status = error instanceof HttpException ? error.getStatus() : 500;
        return from(this.audit.record(request, status)).pipe(
          mergeMap(() => throwError(() => error)),
          catchError((auditError) => auditError === error ? throwError(() => error) : throwError(() => auditError)),
        );
      }),
    );
  }
}
