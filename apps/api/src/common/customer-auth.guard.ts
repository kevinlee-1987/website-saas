import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AppRequest } from './request.types';
import type { CustomerJwtPayload } from '../b2b/b2b.contract.types';
import { PrismaService } from '../prisma/prisma.service';

// 第三身份守卫(买家门户 /site/customer/*,login 除外):
//   1) Bearer token 必须存在且合法
//   2) token.type === 'customer'(platform/tenant token 一律拒绝 → 身份隔离)
//   3) 必须已解析到租户(X-Tenant-Slug / 子域名)且未停用
//   4) 核心:token.tenantId 必须 === 当前解析出的 tenantId
//      (防攻击者拿别租户买家 token 换 X-Tenant-Slug 越权)
// 注入 req.customer 供 service 强制 tenantId + customerId 隔离。
@Injectable()
export class CustomerAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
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

    const auth = req.header('authorization') ?? '';
    const [scheme, token] = auth.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('缺少 Bearer token');
    }

    let payload: CustomerJwtPayload;
    try {
      payload = this.jwt.verify<CustomerJwtPayload>(token);
    } catch {
      throw new UnauthorizedException('token 无效或已过期');
    }

    if (payload.type !== 'customer') {
      throw new ForbiddenException('需要买家身份');
    }
    if (payload.tenantId !== resolved.tenantId) {
      // 别租户买家 token 不能访问当前租户门户。
      throw new ForbiddenException('无权访问该租户');
    }

    const customer = await this.prisma.customer.findFirst({
      where: {
        id: payload.sub,
        tenantId: resolved.tenantId,
        status: 'ACTIVE',
      },
      select: { authVersion: true },
    });
    if (!customer || customer.authVersion !== payload.authVersion) {
      throw new UnauthorizedException('token 已失效');
    }

    req.customer = payload;
    return true;
  }
}
