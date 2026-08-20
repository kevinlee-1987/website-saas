import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AppRequest } from './request.types';
import type { TenantRole } from './contract.types';
import { TENANT_ROLES_KEY } from './decorators';
import { PrismaService } from '../prisma/prisma.service';

// 角色层级:数值越大权限越高
const ROLE_RANK: Record<TenantRole, number> = {
  VIEWER: 1,
  EDITOR: 2,
  ADMIN: 3,
  OWNER: 4,
};

// 租户层守卫:
//   1) 必须有已解析的 tenant (子域名 / X-Tenant-Slug)
//   2) token 必须是 tenant 类型 (平台 token 不可用)
//   3) 用户必须在该 tenant 内有 membership —— 防跨租户越权的核心
//   4) 该 membership 的角色 >= 接口要求的最低角色
// 注入 req.tenant (TenantContext),供 service 强制 tenantId 隔离。
@Injectable()
export class TenantRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AppRequest>();

    const resolved = req.resolvedTenant;
    if (!resolved) {
      throw new ForbiddenException('未解析到租户(缺少子域名或 X-Tenant-Slug)');
    }
    if (resolved.status === 'SUSPENDED' || resolved.status === 'CANCELLED') {
      throw new ForbiddenException('租户已停用');
    }

    const payload = req.authPayload;
    if (!payload) throw new UnauthorizedException('未认证');
    if (payload.type !== 'tenant') {
      throw new ForbiddenException('需要租户用户身份');
    }

    // 核心:token 携带的 membership 必须命中当前解析出的 tenantId。
    // 即便攻击者用 demo 的 token,只要换一个 X-Tenant-Slug/子域名,
    // 这里就找不到对应 membership → 拒绝。
    const tokenMembership = payload.memberships.find(
      (m) => m.tenantId === resolved.tenantId,
    );
    if (!tokenMembership) {
      throw new ForbiddenException('无权访问该租户');
    }

    // Memberships and roles are authorization state, not immutable token claims.
    // Re-read the current row so removals and downgrades take effect immediately.
    const membership = await this.prisma.membership.findUnique({
      where: {
        tenantId_userId: {
          tenantId: resolved.tenantId,
          userId: payload.sub,
        },
      },
      select: { role: true },
    });
    if (!membership) {
      throw new ForbiddenException('无权访问该租户');
    }

    const required = this.reflector.getAllAndOverride<TenantRole[]>(
      TENANT_ROLES_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (required && required.length > 0) {
      const minRank = Math.min(...required.map((r) => ROLE_RANK[r]));
      if (ROLE_RANK[membership.role] < minRank) {
        throw new ForbiddenException('租户角色权限不足');
      }
    }

    req.tenant = {
      tenantId: resolved.tenantId,
      slug: resolved.slug,
      userId: payload.sub,
      role: membership.role,
    };
    return true;
  }
}
