import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { CatalogService } from './catalog.service';
import { BrandService } from './brand.service';
import { QuoteService } from './quote.service';
import { OrderService } from './order.service';
import { AdminProductController } from './admin-product.controller';
import { AdminCategoryController } from './admin-category.controller';
import { AdminBrandController } from './admin-brand.controller';
import { AdminQuoteController } from './admin-quote.controller';
import { AdminOrderController } from './admin-order.controller';
import { SiteQuoteController } from './site-quote.controller';
import { SiteProductController } from './site-product.controller';
import { CrmModule } from '../crm/crm.module';

// 依赖:PrismaModule(@Global) 提供 PrismaService;AuthModule(@Global) 提供 JwtModule。
// 守卫 JwtAuthGuard / TenantRoleGuard 由 NestJS 在控制器层直接实例化(从全局取 JwtService / Reflector)。
// ShopService 已按子域拆为 Catalog / Quote / Order 三个 service(见各 *.service.ts)。
// CatalogService 导出供 AiModule(整站生成 / Agent 工具)复用产品 CRUD + 状态机。
@Module({
  imports: [CrmModule, MediaModule],
  providers: [CatalogService, BrandService, QuoteService, OrderService],
  controllers: [
    AdminProductController,
    AdminCategoryController,
    AdminBrandController,
    AdminQuoteController,
    AdminOrderController,
    SiteQuoteController,
    SiteProductController,
  ],
  exports: [CatalogService],
})
export class ShopModule {}
