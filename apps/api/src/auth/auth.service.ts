import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthResult } from '../common/contract.types';
import type {
  JwtPayload,
  PlatformJwtPayload,
  TenantJwtPayload,
} from '../common/contract.types';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, password: string): Promise<AuthResult> {
    // 1) 先查平台管理员(平台登录态)
    const admin = await this.prisma.platformAdmin.findUnique({
      where: { email },
    });
    if (admin && bcrypt.compareSync(password, admin.password)) {
      const payload: PlatformJwtPayload = {
        type: 'platform',
        sub: admin.id,
        email: admin.email,
        role: admin.role,
      };
      return {
        token: this.jwt.sign(payload),
        user: { id: admin.id, email: admin.email, name: admin.name ?? undefined },
        memberships: [],
        platformRole: admin.role,
      };
    }

    // 2) 再查租户用户
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { memberships: { include: { tenant: { select: { slug: true } } } } },
    });
    if (user && bcrypt.compareSync(password, user.password)) {
      const memberships = user.memberships.map((m) => ({
        tenantId: m.tenantId,
        slug: m.tenant.slug,
        role: m.role,
      }));
      const payload: TenantJwtPayload = {
        type: 'tenant',
        sub: user.id,
        email: user.email,
        memberships,
      };
      return {
        token: this.jwt.sign(payload),
        user: { id: user.id, email: user.email, name: user.name ?? undefined },
        memberships,
      };
    }

    throw new UnauthorizedException('邮箱或密码错误');
  }

  // 自助改密:平台管理员 / 租户用户通用。校验旧密码,通过则落新哈希。
  // 旧密码错误用通用文案,不泄漏账号是否存在。
  async changePassword(
    payload: JwtPayload,
    oldPassword: string,
    newPassword: string,
  ): Promise<{ ok: true }> {
    if (payload.type === 'platform') {
      const admin = await this.prisma.platformAdmin.findUnique({
        where: { id: payload.sub },
      });
      if (!admin || !bcrypt.compareSync(oldPassword, admin.password)) {
        throw new UnauthorizedException('旧密码不正确');
      }
      await this.prisma.platformAdmin.update({
        where: { id: admin.id },
        data: { password: bcrypt.hashSync(newPassword, 10) },
      });
      return { ok: true };
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user || !bcrypt.compareSync(oldPassword, user.password)) {
      throw new UnauthorizedException('旧密码不正确');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { password: bcrypt.hashSync(newPassword, 10) },
    });
    return { ok: true };
  }
}
