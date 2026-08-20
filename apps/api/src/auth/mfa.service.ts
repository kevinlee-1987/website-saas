import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '@prisma/client';
import type { JwtPayload } from '../common/contract.types';

type SubjectType = 'platform' | 'tenant';

@Injectable()
export class MfaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async status(payload: JwtPayload) {
    const subject = await this.getSubject(payload.type, payload.sub);
    return { enabled: subject.mfaEnabled };
  }

  async setup(payload: JwtPayload, password: string) {
    const subject = await this.getSubject(payload.type, payload.sub);
    if (!bcrypt.compareSync(password, subject.password)) {
      throw new UnauthorizedException('当前密码错误');
    }
    const secret = this.base32(randomBytes(20));
    await this.updateSubject(payload.type, payload.sub, {
      mfaEnabled: false,
      mfaSecret: this.encrypt(secret),
    });
    await this.prisma.mfaRecoveryCode.deleteMany({
      where: { subjectType: payload.type, subjectId: payload.sub },
    });
    const label = encodeURIComponent(`Site Builder:${payload.email}`);
    const issuer = encodeURIComponent('Site Builder');
    return {
      secret,
      otpauthUri: `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`,
    };
  }

  async enable(payload: JwtPayload, code: string) {
    const subject = await this.getSubject(payload.type, payload.sub);
    if (!subject.mfaSecret || !this.verifyTotp(this.decrypt(subject.mfaSecret), code)) {
      throw new UnauthorizedException('验证码无效');
    }
    const recoveryCodes = Array.from({ length: 8 }, () => this.recoveryCode());
    await this.prisma.$transaction([
      this.prisma.mfaRecoveryCode.deleteMany({
        where: { subjectType: payload.type, subjectId: payload.sub },
      }),
      this.prisma.mfaRecoveryCode.createMany({
        data: recoveryCodes.map((value) => ({
          subjectType: payload.type,
          subjectId: payload.sub,
          codeHash: bcrypt.hashSync(this.normalizeCode(value), 10),
        })),
      }),
      this.subjectUpdate(payload.type, payload.sub, {
        mfaEnabled: true,
        authVersion: { increment: 1 },
      }),
    ]);
    return { enabled: true, recoveryCodes };
  }

  async disable(payload: JwtPayload, password: string, code: string) {
    const subject = await this.getSubject(payload.type, payload.sub);
    if (!bcrypt.compareSync(password, subject.password)) {
      throw new UnauthorizedException('当前密码错误');
    }
    if (!(await this.verifySubjectCode(payload.type, payload.sub, subject.mfaSecret, code, false))) {
      throw new UnauthorizedException('验证码无效');
    }
    await this.prisma.$transaction([
      this.prisma.mfaRecoveryCode.deleteMany({
        where: { subjectType: payload.type, subjectId: payload.sub },
      }),
      this.subjectUpdate(payload.type, payload.sub, {
        mfaEnabled: false,
        mfaSecret: null,
        authVersion: { increment: 1 },
      }),
    ]);
    return { enabled: false };
  }

  createChallenge(type: SubjectType, subjectId: string, email: string, authVersion: number): string {
    return this.jwt.sign(
      { type: 'mfa_challenge', subjectType: type, sub: subjectId, email, authVersion },
      { expiresIn: '5m' },
    );
  }

  verifyChallenge(token: string): {
    subjectType: SubjectType; sub: string; email: string; authVersion: number;
  } {
    try {
      const payload = this.jwt.verify<Record<string, unknown>>(token);
      if (
        payload.type !== 'mfa_challenge' ||
        (payload.subjectType !== 'platform' && payload.subjectType !== 'tenant') ||
        typeof payload.sub !== 'string' || typeof payload.email !== 'string' ||
        typeof payload.authVersion !== 'number'
      ) throw new Error('invalid challenge');
      return payload as { subjectType: SubjectType; sub: string; email: string; authVersion: number };
    } catch {
      throw new UnauthorizedException('MFA challenge 无效或已过期');
    }
  }

  async verifyChallengeCode(challengeToken: string, code: string) {
    const challenge = this.verifyChallenge(challengeToken);
    const subject = await this.getSubject(challenge.subjectType, challenge.sub);
    if (!subject.mfaEnabled || subject.authVersion !== challenge.authVersion) {
      throw new UnauthorizedException('MFA challenge 已失效');
    }
    const valid = await this.verifySubjectCode(
      challenge.subjectType, challenge.sub, subject.mfaSecret, code, true,
    );
    if (!valid) throw new UnauthorizedException('验证码或恢复码无效');
    return challenge;
  }

  private async verifySubjectCode(
    type: SubjectType, id: string, encryptedSecret: string | null, code: string, consumeRecovery: boolean,
  ): Promise<boolean> {
    if (/^\d{6}$/.test(code) && encryptedSecret) {
      return this.verifyTotp(this.decrypt(encryptedSecret), code);
    }
    const normalized = this.normalizeCode(code);
    const rows = await this.prisma.mfaRecoveryCode.findMany({
      where: { subjectType: type, subjectId: id },
      select: { id: true, codeHash: true },
    });
    const match = rows.find((row) => bcrypt.compareSync(normalized, row.codeHash));
    if (!match) return false;
    if (!consumeRecovery) return true;
    const deleted = await this.prisma.mfaRecoveryCode.deleteMany({ where: { id: match.id } });
    return deleted.count === 1;
  }

  private async getSubject(type: SubjectType, id: string) {
    const subject = type === 'platform'
      ? await this.prisma.platformAdmin.findUnique({ where: { id } })
      : await this.prisma.user.findUnique({ where: { id } });
    if (!subject) throw new UnauthorizedException('账号不存在');
    return subject;
  }

  private subjectUpdate(
    type: SubjectType,
    id: string,
    data: Prisma.PlatformAdminUpdateInput | Prisma.UserUpdateInput,
  ): Prisma.PrismaPromise<unknown> {
    return type === 'platform'
      ? this.prisma.platformAdmin.update({ where: { id }, data: data as Prisma.PlatformAdminUpdateInput })
      : this.prisma.user.update({ where: { id }, data: data as Prisma.UserUpdateInput });
  }

  private async updateSubject(
    type: SubjectType,
    id: string,
    data: Prisma.PlatformAdminUpdateInput | Prisma.UserUpdateInput,
  ) {
    await this.subjectUpdate(type, id, data);
  }

  private key(): Buffer {
    const material = process.env.MFA_ENCRYPTION_KEY || process.env.JWT_SECRET || '';
    return createHash('sha256').update(material).digest();
  }

  private encrypt(value: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key(), iv);
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.');
  }

  private decrypt(value: string): string {
    const [version, iv, tag, encrypted] = value.split('.');
    if (version !== 'v1' || !iv || !tag || !encrypted) throw new UnauthorizedException('MFA secret 无效');
    const decipher = createDecipheriv('aes-256-gcm', this.key(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64url')), decipher.final()]).toString('utf8');
  }

  private verifyTotp(secret: string, code: string): boolean {
    if (!/^\d{6}$/.test(code)) return false;
    const counter = Math.floor(Date.now() / 30_000);
    return [-1, 0, 1].some((window) => {
      const expected = this.totp(secret, counter + window);
      return timingSafeEqual(Buffer.from(expected), Buffer.from(code));
    });
  }

  private totp(secret: string, counter: number): string {
    const message = Buffer.alloc(8);
    message.writeBigUInt64BE(BigInt(counter));
    const digest = createHmac('sha1', this.decodeBase32(secret)).update(message).digest();
    const offset = digest[digest.length - 1]! & 0x0f;
    return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0');
  }

  private base32(input: Buffer): string {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = '';
    for (const byte of input) bits += byte.toString(2).padStart(8, '0');
    let output = '';
    for (let index = 0; index < bits.length; index += 5) {
      output += alphabet[Number.parseInt(bits.slice(index, index + 5).padEnd(5, '0'), 2)];
    }
    return output;
  }

  private decodeBase32(value: string): Buffer {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let bits = '';
    for (const char of value.toUpperCase()) bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
    const bytes: number[] = [];
    for (let index = 0; index + 8 <= bits.length; index += 8) bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
    return Buffer.from(bytes);
  }

  private recoveryCode(): string {
    return randomBytes(6).toString('hex').toUpperCase().match(/.{1,4}/g)!.join('-');
  }

  private normalizeCode(value: string): string {
    return value.trim().toUpperCase();
  }
}
