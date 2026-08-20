import { Module } from '@nestjs/common';
import { B2bService } from './b2b.service';
import { PricingResolverService } from './pricing-resolver.service';
import { AdminCustomerGroupController } from './admin-customer-group.controller';
import { AdminCustomerController } from './admin-customer.controller';
import { AdminPriceTierController } from './admin-price-tier.controller';
import { SiteCustomerController } from './site-customer.controller';
import { SitePortalController } from './site-portal.controller';
import { CrmModule } from '../crm/crm.module';

// 依赖:PrismaModule(@Global) 提供 PrismaService;AuthModule(@Global) 提供 JwtModule(同密钥签发 customer token)。
// 守卫 JwtAuthGuard / TenantRoleGuard / CustomerAuthGuard 由 NestJS 在控制器层实例化(从全局取 JwtService / Reflector)。
// 复用 shop 的 pricing.ts(纯函数)算 total;不改动 shop 模块源码。
@Module({
  imports: [CrmModule],
  providers: [B2bService, PricingResolverService],
  controllers: [
    AdminCustomerGroupController,
    AdminCustomerController,
    AdminPriceTierController,
    SiteCustomerController,
    SitePortalController,
  ],
  exports: [B2bService, PricingResolverService],
})
export class B2bModule {}
