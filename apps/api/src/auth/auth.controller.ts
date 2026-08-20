import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { ChangePasswordDto, LoginDto } from './dto';
import { MfaCodeDto, MfaDisableDto, MfaSetupDto, MfaVerifyDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import type { AppRequest } from '../common/request.types';
import type { AuthResult, MfaChallengeResult } from '../common/contract.types';
import { MfaService } from './mfa.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly mfa: MfaService) {}

  // P0-2:登录收紧到每 IP 60s 内 5 次,防在线撞库/爆破(全局兜底 120/min)。
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto): Promise<AuthResult | MfaChallengeResult> {
    return this.auth.login(dto.email, dto.password);
  }

  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @Post('mfa/verify')
  @HttpCode(200)
  verifyMfa(@Body() dto: MfaVerifyDto) {
    return this.auth.verifyMfa(dto.challengeToken, dto.code);
  }

  @UseGuards(JwtAuthGuard)
  @Get('mfa/status')
  @HttpCode(200)
  mfaStatusPost(@Req() req: AppRequest) {
    return this.mfa.status(req.authPayload!);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/setup')
  setupMfa(@Req() req: AppRequest, @Body() dto: MfaSetupDto) {
    return this.mfa.setup(req.authPayload!, dto.password);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/enable')
  @HttpCode(200)
  enableMfa(@Req() req: AppRequest, @Body() dto: MfaCodeDto) {
    return this.mfa.enable(req.authPayload!, dto.code);
  }

  @UseGuards(JwtAuthGuard)
  @Post('mfa/disable')
  @HttpCode(200)
  disableMfa(@Req() req: AppRequest, @Body() dto: MfaDisableDto) {
    return this.mfa.disable(req.authPayload!, dto.password, dto.code);
  }

  // 自助改密:任意已认证主体(平台/租户),不挂角色/租户守卫。
  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  @HttpCode(200)
  changePassword(@Req() req: AppRequest, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(
      req.authPayload!,
      dto.oldPassword,
      dto.newPassword,
    );
  }
}
