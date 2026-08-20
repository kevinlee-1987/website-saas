import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import type { SignOptions } from 'jsonwebtoken';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { MfaService } from './mfa.service';

const jwtExpiresIn = (process.env.JWT_EXPIRES_IN ?? '7d') as SignOptions['expiresIn'];

@Global()
@Module({
  imports: [
    JwtModule.register({
      // 弱默认已移除;JWT_SECRET 由 common/env.bootstrap 在启动期强校验(缺失/过弱即 fail-fast)。
      secret: process.env.JWT_SECRET,
      signOptions: { expiresIn: jwtExpiresIn },
    }),
  ],
  providers: [AuthService, MfaService],
  controllers: [AuthController],
  exports: [JwtModule],
})
export class AuthModule {}
