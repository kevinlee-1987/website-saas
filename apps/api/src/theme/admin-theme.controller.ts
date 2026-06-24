import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ThemeService } from './theme.service';
import { UpdateThemeConfigDto, UpsertThemeConfigDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 主题配置:读 VIEWER+,增改 EDITOR+
@Controller('admin/themes')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminThemeController {
  constructor(private readonly theme: ThemeService) {}

  @Get()
  @TenantRoles('VIEWER')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.theme.listThemes(ctx);
  }

  @Post()
  @TenantRoles('EDITOR')
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: UpsertThemeConfigDto) {
    return this.theme.createTheme(ctx, dto);
  }

  @Patch(':id')
  @TenantRoles('EDITOR')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateThemeConfigDto,
  ) {
    return this.theme.updateTheme(ctx, id, dto);
  }
}
