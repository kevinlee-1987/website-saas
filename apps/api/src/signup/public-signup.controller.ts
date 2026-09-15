import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AppRequest } from '../common/request.types';
import { SignupService } from './signup.service';
import { CreateSignupApplicationDto } from './dto';

// 公开开通申请:匿名、限流 5 次/分钟/IP。响应固定 SignupApplicationReceipt。
@Controller('public/signup-applications')
export class PublicSignupController {
  constructor(private readonly signup: SignupService) {}

  @Post()
  @HttpCode(201)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  submit(@Req() req: AppRequest, @Body() dto: CreateSignupApplicationDto) {
    return this.signup.submit(dto, req.ip);
  }
}
