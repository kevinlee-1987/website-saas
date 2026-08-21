import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AeoService } from './aeo.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';
import type { CreateAeoQuestionDto, UpdateAeoConfigDto } from './growth.types';

// AI 引擎收录后台(增长第四期)。
//
// 权限:看报表是只读,VIEWER+;
// 改问题清单、手动触发一轮探测收 EDITOR+(每次触发都要花钱调外部 API);
// 改配置(开关、探测哪些引擎)收 ADMIN+ —— 它决定持续产生多少外部调用费用。
@Controller('admin/aeo')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminAeoController {
  constructor(private readonly aeo: AeoService) {}

  @Get()
  @TenantRoles('VIEWER')
  overview(@CurrentTenant() ctx: TenantContext) {
    return this.aeo.overview(ctx);
  }

  @Get('config')
  @TenantRoles('VIEWER')
  getConfig(@CurrentTenant() ctx: TenantContext) {
    return this.aeo.getConfig(ctx);
  }

  @Patch('config')
  @TenantRoles('ADMIN')
  updateConfig(@CurrentTenant() ctx: TenantContext, @Body() dto: UpdateAeoConfigDto) {
    return this.aeo.updateConfig(ctx, dto);
  }

  @Get('questions')
  @TenantRoles('VIEWER')
  listQuestions(@CurrentTenant() ctx: TenantContext) {
    return this.aeo.listQuestions(ctx);
  }

  @Post('questions')
  @TenantRoles('EDITOR')
  addQuestion(@CurrentTenant() ctx: TenantContext, @Body() dto: CreateAeoQuestionDto) {
    return this.aeo.addQuestion(ctx, dto?.text);
  }

  @Delete('questions/:id')
  @TenantRoles('EDITOR')
  @HttpCode(204)
  async deleteQuestion(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    await this.aeo.deleteQuestion(ctx, id);
  }

  // 从机会词自动拟一批采购商真会问的问题。
  @Post('questions/suggest')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  suggest(@CurrentTenant() ctx: TenantContext) {
    return this.aeo.suggestQuestions(ctx);
  }

  // 立刻跑一轮探测(入队,不在请求里跑 —— 十几次外部调用会超时)。
  @Post('run')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  run(@CurrentTenant() ctx: TenantContext) {
    return this.aeo.runNow(ctx);
  }
}
