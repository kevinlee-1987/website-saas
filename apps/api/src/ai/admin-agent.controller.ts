import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { AiTenantThrottlerGuard } from './ai-throttle.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';
import { AgentService } from './agent.service';
import { AgentExecuteRequestDto, AgentPlanRequestDto } from './dto';

// AI Agent 执行层(ADMIN+,带 x-tenant-slug):
//   plan 消耗 agent 额度;execute 服务端二次校验后执行。
//   多数工具(改价/改状态/建页)execute 不另扣;生成型设计工具
//   (generate_page/compose_section/restyle_page)execute 阶段调 LLM,经 gateway 计量扣 agent 额度。
// 写操作面广,仅 ADMIN+,EDITOR 不给。
@Controller('admin/ai/agent')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminAgentController {
  constructor(private readonly agent: AgentService) {}

  // 工具目录:供前端展示「AI 能做什么」。
  @Get('tools')
  @TenantRoles('ADMIN')
  tools() {
    return this.agent.tools();
  }

  // 规划(消耗额度;只产出计划,绝不执行)。额度不足由 gateway 抛 402。
  // 贵端点(大快照 + 质量档)→ 按租户限流 12 次/分钟。
  @Post('plan')
  @HttpCode(200)
  @TenantRoles('ADMIN')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  plan(@CurrentTenant() ctx: TenantContext, @Body() dto: AgentPlanRequestDto) {
    return this.agent.plan(ctx, dto.message);
  }

  // 执行(用户确认后;二次校验后复用 service 执行)。
  // 生成型工具在此调 LLM 并计量;写操作面广 → 按租户限流 20 次/分钟。
  @Post('execute')
  @HttpCode(200)
  @TenantRoles('ADMIN')
  @UseGuards(AiTenantThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  execute(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: AgentExecuteRequestDto,
  ) {
    return this.agent.execute(ctx, dto.actions);
  }
}
