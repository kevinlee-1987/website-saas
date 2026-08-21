import {
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { GscService } from './gsc.service';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { TenantRoleGuard } from '../common/tenant-role.guard';
import { CurrentTenant, TenantRoles } from '../common/decorators';
import type { TenantContext } from '../common/contract.types';

// 搜索表现后台(增长第一期)。
//
// 权限:搜索数据是只读统计,不含买家个人信息,查看放到 VIEWER+ ——
// 老板常给业务员开只读账号看数据,把报表卡在 EDITOR 会让只读账号点进来吃 403。
// 发起接入不同:会占用平台侧的 Search Console 配额(单账号 1000 个上限),收到 ADMIN+。
@Controller('admin/insights')
@UseGuards(JwtAuthGuard, TenantRoleGuard)
export class AdminInsightsController {
  constructor(private readonly gsc: GscService) {}

  @Get('status')
  @TenantRoles('VIEWER')
  status(@CurrentTenant() ctx: TenantContext) {
    return this.gsc.getConnection(ctx);
  }

  // 接入是对既有站点的动作,不是建资源 → 200。
  @Post('connect')
  @HttpCode(200)
  @TenantRoles('ADMIN')
  connect(@CurrentTenant() ctx: TenantContext) {
    return this.gsc.connect(ctx);
  }

  @Get('overview')
  @TenantRoles('VIEWER')
  overview(
    @CurrentTenant() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.gsc.overview(ctx, from, to);
  }

  @Get('queries')
  @TenantRoles('VIEWER')
  queries(
    @CurrentTenant() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('q') q?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.gsc.queries(ctx, {
      from,
      to,
      q,
      sort,
      page: page !== undefined ? Number(page) : undefined,
      pageSize: pageSize !== undefined ? Number(pageSize) : undefined,
    });
  }

  @Get('pages')
  @TenantRoles('VIEWER')
  pages(
    @CurrentTenant() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.gsc.pages(ctx, {
      from,
      to,
      page: page !== undefined ? Number(page) : undefined,
      pageSize: pageSize !== undefined ? Number(pageSize) : undefined,
    });
  }

  // 机会词:排名 8–20 且有足够展示的词。报表页最有说服力的部分。
  @Get('opportunities')
  @TenantRoles('VIEWER')
  opportunities(
    @CurrentTenant() ctx: TenantContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('minImpressions') minImpressions?: string,
    @Query('limit') limit?: string,
  ) {
    return this.gsc.opportunities(ctx, {
      from,
      to,
      minImpressions: minImpressions !== undefined ? Number(minImpressions) : undefined,
      limit: limit !== undefined ? Number(limit) : undefined,
    });
  }
}
