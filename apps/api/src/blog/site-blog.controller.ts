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
import { BlogService } from './blog.service';
import { ModuleGuard } from '../common/module-access.guard';
import { RequireModule } from '../common/decorators';
import { PublicCacheInterceptor } from '../common/cache/public-cache.interceptor';
import type { AppRequest } from '../common/request.types';

// 公开站点文章读端点:按子域名 / X-Tenant-Slug 解析租户,无需登录。
// 仅暴露「中间件解析出的当前租户」status=PUBLISHED 文章,绝不跨租户。
// 与 SiteSeoController(sitemap/robots)分开,各自独立。
// ModuleGuard:站点未启用 blog 模块时,这些公开端点一律 404(后端强制)。
@Controller('site')
@UseGuards(ModuleGuard)
@RequireModule('blog')
@UseInterceptors(PublicCacheInterceptor)
export class SiteBlogController {
  constructor(private readonly blog: BlogService) {}

  // GET /site/posts?page=&pageSize=&lang=  -> PublicList<PublicPostListItem>(列表项不含 content)
  // lang 命中则覆盖 title/excerpt;不传则原文。
  @Get('posts')
  async listPosts(
    @Req() req: AppRequest,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('lang') lang?: string,
  ) {
    const resolved = this.requireTenant(req);
    return this.blog.listPublicPosts(resolved, {
      page: page !== undefined ? Number(page) : undefined,
      pageSize: pageSize !== undefined ? Number(pageSize) : undefined,
      lang: this.normLang(lang),
    });
  }

  // GET /site/posts/:slug?lang=  -> PublicPostDetail(含 content + 可选 seo;非 PUBLISHED/不存在 404)
  // lang 命中则覆盖 title/excerpt/content;不传则原文。
  @Get('posts/:slug')
  async getPost(
    @Req() req: AppRequest,
    @Param('slug') slug: string,
    @Query('lang') lang?: string,
  ) {
    const resolved = this.requireTenant(req);
    return this.blog.getPublicPostBySlug(resolved, slug, this.normLang(lang));
  }

  // 空串归一化为 undefined(等同不传,返回原文)
  private normLang(lang?: string): string | undefined {
    const v = (lang ?? '').trim();
    return v.length ? v : undefined;
  }

  // 照抄 site-seo.controller 的写法:缺租户→403,SUSPENDED/CANCELLED→403。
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
