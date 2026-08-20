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
import { CatalogService } from './catalog.service';
import { ModuleGuard } from '../common/module-access.guard';
import { RequireModule } from '../common/decorators';
import { PublicCacheInterceptor } from '../common/cache/public-cache.interceptor';
import type { AppRequest, ResolvedTenant } from '../common/request.types';

// 公开站点前台读:产品列表/详情 + 分类。无需登录。
// tenant 作用域只取中间件解析的 resolvedTenant,绝不信任 query/param 里的 tenant 信息。
// ModuleGuard:站点未启用 products 模块时,这些公开端点一律 404(后端强制,不只前端隐藏)。
@Controller('site')
@UseGuards(ModuleGuard)
@RequireModule('products')
@UseInterceptors(PublicCacheInterceptor)
export class SiteProductController {
  constructor(private readonly shop: CatalogService) {}

  @Get('products')
  listProducts(
    @Req() req: AppRequest,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('category') category?: string,
    @Query('lang') lang?: string,
  ) {
    const resolved = this.requireTenant(req);
    const pageNum = Math.max(1, Number.parseInt(page ?? '', 10) || 1);
    const sizeNum = Math.min(
      48,
      Math.max(1, Number.parseInt(pageSize ?? '', 10) || 24),
    );
    return this.shop.listPublicProducts(resolved, {
      page: pageNum,
      pageSize: sizeNum,
      categorySlug: category || undefined,
      lang: lang || undefined,
    });
  }

  @Get('products/:slug')
  getProduct(
    @Req() req: AppRequest,
    @Param('slug') slug: string,
    @Query('lang') lang?: string,
  ) {
    const resolved = this.requireTenant(req);
    return this.shop.getPublicProductBySlug(resolved, slug, lang || undefined);
  }

  @Get('categories')
  listCategories(@Req() req: AppRequest) {
    const resolved = this.requireTenant(req);
    return this.shop.listPublicCategories(resolved);
  }

  private requireTenant(req: AppRequest): ResolvedTenant {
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
