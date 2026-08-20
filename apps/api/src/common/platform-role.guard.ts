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
import { PrismaService } from '../prisma/prisma.service';

// 平台层守卫:只接受 type==='platform' 的 token。与租户登录态完全隔离。
@Injectable()
export class PlatformRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const payload = req.authPayload;
    if (!payload) throw new UnauthorizedException('未认证');
    if (payload.type !== 'platform') {
      // 租户 token 绝不能访问平台接口
      throw new ForbiddenException('需要平台管理员身份');
    }

    // Platform staff lifecycle and role changes must revoke stale token claims.
    const admin = await this.prisma.platformAdmin.findUnique({
      where: { id: payload.sub },
      select: { role: true },
    });
    if (!admin) {
      throw new UnauthorizedException('平台账号已失效');
    }

    const required = this.reflector.getAllAndOverride<PlatformRole[]>(
      PLATFORM_ROLES_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (required && required.length > 0 && !required.includes(admin.role)) {
      throw new ForbiddenException('平台角色权限不足');
    }

    req.platform = { ...payload, role: admin.role };
    return true;
  }
}
