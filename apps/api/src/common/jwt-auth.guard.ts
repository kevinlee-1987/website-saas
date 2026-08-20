import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AppRequest } from './request.types';
import type { JwtPayload } from './contract.types';
import { PrismaService } from '../prisma/prisma.service';

// 仅校验 token 合法性并注入 req.authPayload。角色隔离交给 Platform/Tenant 守卫。
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const auth = req.header('authorization') ?? '';
    const [scheme, token] = auth.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedException('缺少 Bearer token');
    }
    try {
      const payload = this.jwt.verify<JwtPayload>(token);
      if (payload.type !== 'platform' && payload.type !== 'tenant') {
        throw new UnauthorizedException('token 类型非法');
      }
      const subject =
        payload.type === 'platform'
          ? await this.prisma.platformAdmin.findUnique({
              where: { id: payload.sub },
              select: { authVersion: true },
            })
          : await this.prisma.user.findUnique({
              where: { id: payload.sub },
              select: { authVersion: true },
            });
      if (!subject || subject.authVersion !== payload.authVersion) {
        throw new UnauthorizedException('token 已失效');
      }
      req.authPayload = payload;
      return true;
    } catch {
      throw new UnauthorizedException('token 无效或已过期');
    }
  }
}
