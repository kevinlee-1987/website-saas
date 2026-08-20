import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  Query,
  Req,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { PortfolioService } from './portfolio.service';
import { ModuleGuard } from '../common/module-access.guard';
import { RequireModule } from '../common/decorators';
import { PublicCacheInterceptor } from '../common/cache/public-cache.interceptor';
import type { AppRequest } from '../common/request.types';

// 公开案例读端点:按子域名 / X-Tenant-Slug 解析租户,无需登录。
// 只暴露当前租户 status=PUBLISHED 且不在回收站的案例,且一律消费发布快照。
// ModuleGuard:未启用 portfolio 模块时这些公开端点一律 404。
@Controller('site')
@UseGuards(ModuleGuard)
@RequireModule('portfolio')
@UseInterceptors(PublicCacheInterceptor)
export class SitePortfolioController {
  constructor(private readonly portfolio: PortfolioService) {}

  // GET /site/portfolio?page=&pageSize=&industry=&lang=
  @Get('portfolio')
  list(
    @Req() req: AppRequest,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('industry') industry?: string,
    @Query('lang') lang?: string,
  ) {
    const resolved = this.requireTenant(req);
    return this.portfolio.listPublic(resolved, {
      page: Number.parseInt(page ?? '', 10) || 1,
      pageSize: Number.parseInt(pageSize ?? '', 10) || 20,
      industry: industry || undefined,
      lang: lang || undefined,
    });
  }

  // 行业聚合放在 :slug 之前,避免 'industries' 被当成案例 slug。
  @Get('portfolio/industries')
  industries(@Req() req: AppRequest) {
    const resolved = this.requireTenant(req);
    return this.portfolio.listPublicIndustries(resolved);
  }

  @Get('portfolio/:slug')
  detail(
    @Req() req: AppRequest,
    @Param('slug') slug: string,
    @Query('lang') lang?: string,
  ) {
    const resolved = this.requireTenant(req);
    return this.portfolio.getPublicBySlug(resolved, slug, lang || undefined);
  }

  // 与其它公开控制器同口径:缺租户→403,SUSPENDED/CANCELLED→403。
  private requireTenant(req: AppRequest) {
    const resolved = req.resolvedTenant;
    if (!resolved) {
      throw new ForbiddenException('未解析到租户(缺少子域名或 X-Tenant-Slug)');
    }
    if (resolved.status === 'SUSPENDED' || resolved.status === 'CANCELLED') {
      throw new ForbiddenException('租户已停用');
    }
    return resolved;
  }
}
