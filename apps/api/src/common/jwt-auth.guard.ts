import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AppRequest } from './request.types';
import type { JwtPayload } from './contract.types';

// 仅校验 token 合法性并注入 req.authPayload。角色隔离交给 Platform/Tenant 守卫。
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  canActivate(ctx: ExecutionContext): boolean {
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
      req.authPayload = payload;
      return true;
    } catch {
      throw new UnauthorizedException('token 无效或已过期');
    }
  }
}
