import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import type { AppRequest } from './request.types';
import type { ResellerRole } from './contract.types';
import { RESELLER_ROLES_KEY } from './decorators';

const ROLE_RANK: Record<ResellerRole, number> = {
  VIEWER: 1,
  ADMIN: 2,
  OWNER: 3,
};

@Injectable()
export class ResellerRoleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AppRequest>();
    const payload = request.authPayload;
    if (!payload) throw new UnauthorizedException('未认证');
    if (payload.type !== 'tenant') {
      throw new ForbiddenException('需要渠道账号身份');
    }

    const slug = request.header('x-reseller-slug')?.trim().toLowerCase();
    if (!slug) throw new ForbiddenException('缺少 X-Reseller-Slug');

    const reseller = await this.prisma.reseller.findUnique({
      where: { slug },
      select: { id: true, slug: true, status: true },
    });
    if (!reseller) throw new ForbiddenException('无权访问该 Reseller');
    if (reseller.status !== 'ACTIVE') {
      throw new ForbiddenException('Reseller 已停用');
    }

    const membership = await this.prisma.resellerMembership.findUnique({
      where: {
        resellerId_userId: {
          resellerId: reseller.id,
          userId: payload.sub,
        },
      },
      select: { role: true },
    });
    if (!membership) throw new ForbiddenException('无权访问该 Reseller');

    const required = this.reflector.getAllAndOverride<ResellerRole[]>(
      RESELLER_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (required?.length) {
      const minimum = Math.min(...required.map((role) => ROLE_RANK[role]));
      if (ROLE_RANK[membership.role] < minimum) {
        throw new ForbiddenException('Reseller 角色权限不足');
      }
    }

    request.reseller = {
      resellerId: reseller.id,
      slug: reseller.slug,
      userId: payload.sub,
      role: membership.role,
    };
    return true;
  }
}
