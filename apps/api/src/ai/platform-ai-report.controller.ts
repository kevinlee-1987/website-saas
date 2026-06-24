import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { PlatformRoles } from '../common/decorators';
import { AiReportService } from './ai-report.service';

// 平台用量/收入报表:跨租户聚合。仅 SUPER_ADMIN / BILLING。
// 租户 token 绝不能访问(PlatformRoleGuard 强制 type==='platform')。
@Controller('platform/ai-report')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
@PlatformRoles('SUPER_ADMIN', 'BILLING')
export class PlatformAiReportController {
  constructor(private readonly report: AiReportService) {}

  @Get()
  get() {
    return this.report.platformReport();
  }
}
