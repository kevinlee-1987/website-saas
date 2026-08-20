import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthResult, MfaChallengeResult } from '../common/contract.types';
import type {
  JwtPayload,
  PlatformJwtPayload,
  TenantJwtPayload,
} from '../common/contract.types';
import { MfaService } from './mfa.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mfa: MfaService,
  ) {}

  async login(email: string, password: string): Promise<AuthResult | MfaChallengeResult> {
    // 1) 先查平台管理员(平台登录态)
    const admin = await this.prisma.platformAdmin.findUnique({
      where: { email },
    });
    if (admin && bcrypt.compareSync(password, admin.password)) {
      if (admin.mfaEnabled) return {
        mfaRequired: true,
        challengeToken: this.mfa.createChallenge('platform', admin.id, admin.email, admin.authVersion),
      };
      return this.issuePlatformSession(admin);
    }

    // 2) 再查租户用户
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        memberships: { include: { tenant: { select: { slug: true } } } },
        resellerMemberships: {
          include: { reseller: { select: { slug: true } } },
        },
      },
    });
    if (user && bcrypt.compareSync(password, user.password)) {
      if (user.mfaEnabled) return {
        mfaRequired: true,
        challengeToken: this.mfa.createChallenge('tenant', user.id, user.email, user.authVersion),
      };
      return this.issueTenantSession(user);
    }

    throw new UnauthorizedException('邮箱或密码错误');
  }

  async verifyMfa(challengeToken: string, code: string): Promise<AuthResult> {
    const challenge = await this.mfa.verifyChallengeCode(challengeToken, code);
    if (challenge.subjectType === 'platform') {
      const admin = await this.prisma.platformAdmin.findUnique({ where: { id: challenge.sub } });
      if (!admin || !admin.mfaEnabled) throw new UnauthorizedException('账号不可用');
      return this.issuePlatformSession(admin);
    }
    const user = await this.prisma.user.findUnique({
      where: { id: challenge.sub },
      include: {
        memberships: { include: { tenant: { select: { slug: true } } } },
        resellerMemberships: { include: { reseller: { select: { slug: true } } } },
      },
    });
    if (!user || !user.mfaEnabled) throw new UnauthorizedException('账号不可用');
    return this.issueTenantSession(user);
  }

  private issuePlatformSession(admin: {
    id: string; email: string; name: string | null; role: PlatformJwtPayload['role']; authVersion: number;
  }): AuthResult {
    const payload: PlatformJwtPayload = {
      type: 'platform', sub: admin.id, email: admin.email,
      role: admin.role, authVersion: admin.authVersion,
    };
    return {
      token: this.jwt.sign(payload),
      user: { id: admin.id, email: admin.email, name: admin.name ?? undefined },
      memberships: [], platformRole: admin.role,
    };
  }

  private issueTenantSession(user: {
    id: string; email: string; name: string | null; authVersion: number;
    memberships: Array<{ tenantId: string; role: TenantJwtPayload['memberships'][number]['role']; tenant: { slug: string } }>;
    resellerMemberships: Array<{ resellerId: string; role: 'OWNER' | 'ADMIN' | 'VIEWER'; reseller: { slug: string } }>;
  }): AuthResult {
    const memberships = user.memberships.map((membership) => ({
      tenantId: membership.tenantId, slug: membership.tenant.slug, role: membership.role,
    }));
    const payload: TenantJwtPayload = {
      type: 'tenant', sub: user.id, email: user.email, memberships, authVersion: user.authVersion,
    };
    return {
      token: this.jwt.sign(payload),
      user: { id: user.id, email: user.email, name: user.name ?? undefined },
      memberships,
      resellerMemberships: user.resellerMemberships.map((membership) => ({
        resellerId: membership.resellerId, slug: membership.reseller.slug, role: membership.role,
      })),
    };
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
        data: {
          password: bcrypt.hashSync(newPassword, 10),
          authVersion: { increment: 1 },
        },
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
      data: {
        password: bcrypt.hashSync(newPassword, 10),
        authVersion: { increment: 1 },
      },
    });
    return { ok: true };
  }
}
