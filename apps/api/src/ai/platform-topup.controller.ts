import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { CurrentPlatform, PlatformRoles } from '../common/decorators';
import type { PlatformJwtPayload } from '../common/contract.types';
import { TopupService } from './topup.service';
import { ReviewTopupDto } from './dto';
import type { TopupStatus } from './types';

const VALID_STATUS: TopupStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];

// 平台层:充值申请审批。SUPER_ADMIN / SALES / BILLING。
// 租户 token 绝不能访问(PlatformRoleGuard 强制 type==='platform' → 403)。
@Controller('platform/topup-requests')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
@PlatformRoles('SUPER_ADMIN', 'SALES', 'BILLING')
export class PlatformTopupController {
  constructor(private readonly topup: TopupService) {}

  // 全部申请(可选 ?status= 过滤),带出 tenantSlug/tenantName。
  @Get()
  list(@Query('status') status?: string) {
    let filter: TopupStatus | undefined;
    if (status !== undefined && status !== '') {
      const up = status.toUpperCase();
      if (!VALID_STATUS.includes(up as TopupStatus)) {
        throw new BadRequestException('非法 status');
      }
      filter = up as TopupStatus;
    }
    return this.topup.listPlatformTopups(filter);
  }

  // 审批:approve=true 发放额度;false 拒绝。仅 PENDING 可审批(否则 409)。
  @Post(':id/review')
  review(
    @CurrentPlatform() platform: PlatformJwtPayload,
    @Param('id') id: string,
    @Body() dto: ReviewTopupDto,
  ) {
    return this.topup.reviewTopup(id, platform.sub, dto);
  }
}
