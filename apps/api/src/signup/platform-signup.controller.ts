import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { CurrentPlatform, PlatformRoles } from '../common/decorators';
import type {
  PlatformJwtPayload,
  SignupApplicationStatus,
} from '../common/contract.types';
import { SIGNUP_APPLICATION_STATUSES } from '../common/contract.types';
import { SignupService } from './signup.service';
import {
  ActivateSignupApplicationDto,
  UpdateSignupApplicationDto,
} from './dto';

// 平台层:开通申请处理。SUPER_ADMIN / SALES / BILLING 可看可流转;开通只限 SUPER_ADMIN / SALES。
// 租户 token 绝不能访问(PlatformRoleGuard 强制 type==='platform' → 403)。
@Controller('platform/signup-applications')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
@PlatformRoles('SUPER_ADMIN', 'SALES', 'BILLING')
export class PlatformSignupController {
  constructor(private readonly signup: SignupService) {}

  @Get()
  list(@Query('status') status?: string) {
    let filter: SignupApplicationStatus | undefined;
    if (status !== undefined && status !== '') {
      const up = status.toUpperCase() as SignupApplicationStatus;
      if (!SIGNUP_APPLICATION_STATUSES.includes(up)) {
        throw new BadRequestException('非法 status');
      }
      filter = up;
    }
    return this.signup.list(filter);
  }

  @Get(':id')
  get(@Param('id') id: string) {
    return this.signup.get(id);
  }

  @Patch(':id')
  update(
    @CurrentPlatform() platform: PlatformJwtPayload,
    @Param('id') id: string,
    @Body() dto: UpdateSignupApplicationDto,
  ) {
    return this.signup.update(id, platform.sub, dto);
  }

  @Post(':id/activate')
  @HttpCode(200)
  @PlatformRoles('SUPER_ADMIN', 'SALES')
  activate(
    @CurrentPlatform() platform: PlatformJwtPayload,
    @Param('id') id: string,
    @Body() dto: ActivateSignupApplicationDto,
  ) {
    return this.signup.activate(id, platform.sub, dto);
  }
}
