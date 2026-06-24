import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { ChangePasswordDto, LoginDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import type { AppRequest } from '../common/request.types';
import type { AuthResult } from '../common/contract.types';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // P0-2:登录收紧到每 IP 60s 内 5 次,防在线撞库/爆破(全局兜底 120/min)。
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto): Promise<AuthResult> {
    return this.auth.login(dto.email, dto.password);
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
