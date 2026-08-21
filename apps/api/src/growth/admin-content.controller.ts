import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ContentPlanService } from './content-plan.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';
import type { TopicStatus, UpdateContentAutomationDto } from './growth.types';

// 内容自动化后台(增长第二期)。
//
// 权限分三档,按"这个动作会不会让内容真的出现在客户网站上"来切:
//   - 看配置/看选题/看草稿:VIEWER+(和搜索数据同口径,只读不改站)
//   - 立项、否决、批准发布:EDITOR+(等同于自己写一篇文章发出去)
//   - 改自动化配置(尤其是打开无人值守):ADMIN+ ——
//     这一档决定的是"以后不经人手就往站上发内容",不该让编辑单方面开启。
@Controller('admin/content-automation')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminContentController {
  constructor(private readonly plan: ContentPlanService) {}

  @Get()
  @TenantRoles('VIEWER')
  getConfig(@CurrentTenant() ctx: TenantContext) {
    return this.plan.getAutomation(ctx);
  }

  @Patch()
  @TenantRoles('ADMIN')
  updateConfig(
    @CurrentTenant() ctx: TenantContext,
    @Body() dto: UpdateContentAutomationDto,
  ) {
    return this.plan.updateAutomation(ctx, dto);
  }

  @Get('topics')
  @TenantRoles('VIEWER')
  listTopics(
    @CurrentTenant() ctx: TenantContext,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.plan.listTopics(ctx, {
      status: status as TopicStatus | undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get('topics/:id')
  @TenantRoles('VIEWER')
  getTopic(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.plan.getTopic(ctx, id);
  }

  // 手动补一批选题(定时任务之外,老板想立刻要时用)。
  // 是对既有数据的动作而非建资源集合 → 200。
  @Post('plan')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  planTopics(@CurrentTenant() ctx: TenantContext, @Body() body: { limit?: number }) {
    return this.plan.planTopics(ctx, body?.limit);
  }

  @Post('topics/:id/reject')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  reject(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.plan.rejectTopic(ctx, id);
  }

  @Post('topics/:id/approve')
  @HttpCode(200)
  @TenantRoles('EDITOR')
  approve(@CurrentTenant() ctx: TenantContext, @Param('id') id: string) {
    return this.plan.approveTopic(ctx, id);
  }
}
