import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { SeoService } from './seo.service';
import { AttachSeoDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 统一 SEO 面板:给文章或产品挂 SeoMeta。EDITOR+。
@Controller('admin/seo')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminSeoController {
  constructor(private readonly seo: SeoService) {}

  @Post('attach')
  @TenantRoles('EDITOR')
  attach(@CurrentTenant() ctx: TenantContext, @Body() dto: AttachSeoDto) {
    return this.seo.attach(ctx, dto);
  }
}
