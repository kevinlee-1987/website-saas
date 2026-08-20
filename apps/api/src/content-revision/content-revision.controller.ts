import { Controller, Get, Param, ParseIntPipe, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';
import { ContentRevisionService } from './content-revision.service';

@Controller('admin/content-revisions')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class ContentRevisionController {
  constructor(private readonly revisions: ContentRevisionService) {}

  @Get(':type/:id') @TenantRoles('VIEWER')
  list(@CurrentTenant() ctx: TenantContext, @Param('type') type: string, @Param('id') id: string) {
    return this.revisions.list(ctx, type, id);
  }

  @Get(':type/:id/diff') @TenantRoles('VIEWER')
  diff(@CurrentTenant() ctx: TenantContext, @Param('type') type: string, @Param('id') id: string,
    @Query('from', ParseIntPipe) from: number, @Query('to', ParseIntPipe) to: number) {
    return this.revisions.diff(ctx, type, id, from, to);
  }

  @Get(':type/:id/:version') @TenantRoles('VIEWER')
  get(@CurrentTenant() ctx: TenantContext, @Param('type') type: string, @Param('id') id: string,
    @Param('version', ParseIntPipe) version: number) {
    return this.revisions.get(ctx, type, id, version);
  }

  @Post(':type/:id/:version/restore') @TenantRoles('EDITOR')
  restore(@CurrentTenant() ctx: TenantContext, @Param('type') type: string, @Param('id') id: string,
    @Param('version', ParseIntPipe) version: number) {
    return this.revisions.restore(ctx, type, id, version);
  }
}
