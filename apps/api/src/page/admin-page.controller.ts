import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PageService } from './page.service';
import { SetPageStatusDto, SetTranslationsDto, UpsertPageDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 通用页面后台:读 VIEWER+,增改/状态/译文 EDITOR+。
@Controller('admin/pages')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('pages')
export class AdminPageController {
  constructor(private readonly pages: PageService) {}

  @Get()
  @TenantRoles('VIEWER')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.pages.listPages(ctx);
  }

  @Get(':id')
  @TenantRoles('VIEWER')
  get(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.pages.getPage(ctx, id);
  }

  @Post()
  @TenantRoles('EDITOR')
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: UpsertPageDto) {
    return this.pages.createPage(ctx, dto);
  }

  @Patch(':id')
  @TenantRoles('EDITOR')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpsertPageDto,
  ) {
    return this.pages.updatePage(ctx, id, dto);
  }

  @Patch(':id/status')
  @TenantRoles('EDITOR')
  setStatus(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: SetPageStatusDto,
  ) {
    return this.pages.setPageStatus(ctx, id, dto);
  }

  // 多语言:覆盖式保存某语言译文(EDITOR+)
  @Patch(':id/translations')
  @TenantRoles('EDITOR')
  setTranslations(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: SetTranslationsDto,
  ) {
    return this.pages.setTranslations(ctx, id, dto);
  }
}
