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
import { PageService } from './page.service';
import { ModuleGuard } from '../common/module-access.guard';
import { RequireModule } from '../common/decorators';
import { PublicCacheInterceptor } from '../common/cache/public-cache.interceptor';
import type { AppRequest } from '../common/request.types';

// 公开站点页面读端点:按子域名 / X-Tenant-Slug 解析租户,无需登录。
// 仅暴露「中间件解析出的当前租户」status=PUBLISHED 页面,绝不跨租户。
// ModuleGuard:未启用 pages 模块时这些公开端点一律 404。
@Controller('site')
@UseGuards(ModuleGuard)
@RequireModule('pages')
@UseInterceptors(PublicCacheInterceptor)
export class SitePageController {
  constructor(private readonly pages: PageService) {}

  // GET /site/pages/:slug?lang=  -> PageDto(非 PUBLISHED/不存在 404)
  // lang 命中则覆盖 title/content;不传则原文。
  @Get('pages/:slug')
  async getPage(
    @Req() req: AppRequest,
    @Param('slug') slug: string,
    @Query('lang') lang?: string,
  ) {
    const resolved = this.requireTenant(req);
    return this.pages.getPublicPageBySlug(resolved, slug, this.normLang(lang));
  }

  // GET /site/pages/:slug/mode -> { renderMode }(轻量:供 web middleware 判定是否
  // custom 页 → rewrite 到无 JS 独立渲染路径。仅返回渲染模式,不含内容/PII)。
  @Get('pages/:slug/mode')
  async getPageMode(@Req() req: AppRequest, @Param('slug') slug: string) {
    const resolved = this.requireTenant(req);
    return this.pages.getPublicPageMode(resolved, slug);
  }

  // 空串归一化为 undefined(等同不传,返回原文)
  private normLang(lang?: string): string | undefined {
    const v = (lang ?? '').trim();
    return v.length ? v : undefined;
  }

  // 照抄 site-blog.controller 的写法:缺租户→403,SUSPENDED/CANCELLED→403。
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
