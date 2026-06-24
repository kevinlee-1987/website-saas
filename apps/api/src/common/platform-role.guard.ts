import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AppRequest } from './request.types';
import type { PlatformRole } from './contract.types';
import { PLATFORM_ROLES_KEY } from './decorators';

// 平台层守卫:只接受 type==='platform' 的 token。与租户登录态完全隔离。
@Injectable()
export class PlatformRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const payload = req.authPayload;
    if (!payload) throw new UnauthorizedException('未认证');
    if (payload.type !== 'platform') {
      // 租户 token 绝不能访问平台接口
      throw new ForbiddenException('需要平台管理员身份');
    }

    const required = this.reflector.getAllAndOverride<PlatformRole[]>(
      PLATFORM_ROLES_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (required && required.length > 0 && !required.includes(payload.role)) {
      throw new ForbiddenException('平台角色权限不足');
    }

    req.platform = payload;
    return true;
  }
}
