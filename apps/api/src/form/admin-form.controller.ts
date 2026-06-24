import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { FormService } from './form.service';
import { UpsertFormDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { ModuleGuard } from '../common/module-access.guard';
import { CurrentTenant, RequireModule, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 表单后台:增删改查 EDITOR+;看提交 ADMIN+(含 PII,收紧)。
@Controller('admin/forms')
@UseGuards(JwtAuthGuard, TenantRoleGuard, ModuleGuard)
@RequireModule('forms')
export class AdminFormController {
  constructor(private readonly form: FormService) {}

  @Get()
  @TenantRoles('EDITOR')
  list(@CurrentTenant() ctx: TenantContext) {
    return this.form.listForms(ctx);
  }

  @Post()
  @TenantRoles('EDITOR')
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: UpsertFormDto) {
    return this.form.createForm(ctx, dto);
  }

  @Get(':id')
  @TenantRoles('EDITOR')
  get(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.form.getForm(ctx, id);
  }

  @Patch(':id')
  @TenantRoles('EDITOR')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpsertFormDto,
  ) {
    return this.form.updateForm(ctx, id, dto);
  }

  // 看提交收紧到 ADMIN+(提交含访客 PII)
  @Get(':id/submissions')
  @TenantRoles('ADMIN')
  submissions(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Query('limit') limit?: string,
  ) {
    return this.form.listSubmissions(
      ctx,
      id,
      limit !== undefined ? Number(limit) : undefined,
    );
  }
}
