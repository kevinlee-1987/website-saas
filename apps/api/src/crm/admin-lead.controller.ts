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
import { CrmService } from './crm.service';
import { AddLeadNoteDto, CreateLeadDto, UpdateLeadDto } from './dto';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 线索后台(节点 7.2)。
// 全部 ADMIN+:线索携带买家 PII(姓名/邮箱/电话),口径与「看表单提交」一致,不放给 EDITOR。
// 不挂 ModuleGuard —— 线索横跨 forms/quote 两个模块,任一开启都可能产生线索。
@Controller('admin/leads')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
@TenantRoles('ADMIN')
export class AdminLeadController {
  constructor(private readonly crm: CrmService) {}

  @Get()
  list(
    @CurrentTenant() ctx: TenantContext,
    @Query('stage') stage?: string,
    @Query('source') source?: string,
    @Query('ownerUserId') ownerUserId?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.crm.listLeads(ctx, {
      stage,
      source,
      ownerUserId,
      q,
      limit: limit !== undefined ? Number(limit) : undefined,
      offset: offset !== undefined ? Number(offset) : undefined,
    });
  }

  // 漏斗放在 :id 之前,避免 'funnel' 被当成线索 id。
  @Get('funnel')
  funnel(
    @CurrentTenant() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.crm.funnel(ctx, from, to);
  }

  @Post()
  create(@CurrentTenant() ctx: TenantContext, @Body() dto: CreateLeadDto) {
    return this.crm.createLead(ctx, dto);
  }

  @Get(':id')
  get(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.crm.getLead(ctx, id);
  }

  @Patch(':id')
  update(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.crm.updateLead(ctx, id, dto);
  }

  @Post(':id/notes')
  addNote(
    @CurrentTenant() ctx: TenantContext,
    @Param('id') id: string,
    @Body() dto: AddLeadNoteDto,
  ) {
    return this.crm.addNote(ctx, id, dto);
  }
}
