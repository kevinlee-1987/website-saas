import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { PlatformRoleGuard } from '../common/platform-role.guard';
import { PlatformRoles } from '../common/decorators';
import { AiService } from './ai.service';
import { GrantCreditsDto } from './dto';

// 平台层:给租户充值 AI 额度。仅 SUPER_ADMIN / SALES。
// 路由 /platform/tenants/:id/ai-credits(独立于模块位置)。
@Controller('platform/tenants')
@UseGuards(JwtAuthGuard, PlatformRoleGuard)
export class PlatformAiCreditsController {
  constructor(private readonly ai: AiService) {}

  @Post(':id/ai-credits')
  @PlatformRoles('SUPER_ADMIN', 'SALES')
  grant(@Param('id') id: string, @Body() dto: GrantCreditsDto) {
    return this.ai.grantCredits(id, dto.amount);
  }
}
