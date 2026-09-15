import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ThemeService } from './theme.service';
import { UpdateSiteDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 站点:读 VIEWER+,改 ADMIN+
@Controller('admin/site')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminSiteController {
  constructor(private readonly theme: ThemeService) {}

  @Get()
  @TenantRoles('VIEWER')
  get(@CurrentTenant() ctx: TenantContext) {
    return this.theme.getSite(ctx);
  }

  @Patch()
  @TenantRoles('ADMIN')
  update(@CurrentTenant() ctx: TenantContext, @Body() dto: UpdateSiteDto) {
    return this.theme.updateSite(ctx, dto);
  }

  // ---- 行业模板 v2 ----
  @Get('blueprints')
  @TenantRoles('VIEWER')
  blueprints(@CurrentTenant() ctx: TenantContext) {
    return this.theme.listBlueprints(ctx.tenantId);
  }

  @Get('skins')
  @TenantRoles('VIEWER')
  skins() {
    return this.theme.listSkins();
  }

  // 应用行业蓝图(ADMIN+):设模块/导航/主题 + 建默认页(草稿,不覆盖已有)。
  @Post('apply-blueprint/:key')
  @HttpCode(200)
  @TenantRoles('ADMIN')
  applyBlueprint(@CurrentTenant() ctx: TenantContext, @Param('key') key: string) {
    return this.theme.applyBlueprint(ctx, key);
  }

  // 换皮肤(ADMIN+):换主题 token + 重排现有页面区块变体(不动文案)。
  @Post('apply-skin/:skinId')
  @HttpCode(200)
  @TenantRoles('ADMIN')
  applySkin(@CurrentTenant() ctx: TenantContext, @Param('skinId') skinId: string) {
    return this.theme.applySkin(ctx, skinId);
  }
}
