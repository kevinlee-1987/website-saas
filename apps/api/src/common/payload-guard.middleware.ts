import { BadRequestException, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// 全局负载防护:递归检查请求体,拒绝任何原型污染键。
// 必须早于 ValidationPipe(class-transformer 遇到 own "constructor" 键会崩 500)。
function assertClean(value: unknown, depth = 0): void {
  if (depth > 8) throw new BadRequestException('请求体嵌套过深');
  if (value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const v of value) assertClean(v, depth + 1);
    return;
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new BadRequestException(`非法键名: ${key}`);
    }
    assertClean((value as Record<string, unknown>)[key], depth + 1);
  }
}

@Injectable()
export class PayloadGuardMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    if (req.body && typeof req.body === 'object') {
      assertClean(req.body);
    }
    // P2-6:查询串也递归校验原型污染键(纵深防御;qs 默认已防,这里再兜一层)。
    if (req.query && typeof req.query === 'object') {
      assertClean(req.query as Record<string, unknown>);
    }
    next();
  }
}
