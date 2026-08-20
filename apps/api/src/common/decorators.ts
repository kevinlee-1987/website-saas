import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { AppRequest } from './request.types';
import type { ModuleId, PlatformRole, ResellerRole, TenantRole } from './contract.types';

export const PLATFORM_ROLES_KEY = 'platform_roles';
export const TENANT_ROLES_KEY = 'tenant_roles';
export const RESELLER_ROLES_KEY = 'reseller_roles';
export const REQUIRE_MODULE_KEY = 'require_module';

export const PlatformRoles = (...roles: PlatformRole[]) =>
  SetMetadata(PLATFORM_ROLES_KEY, roles);

export const TenantRoles = (...roles: TenantRole[]) =>
  SetMetadata(TENANT_ROLES_KEY, roles);

export const ResellerRoles = (...roles: ResellerRole[]) =>
  SetMetadata(RESELLER_ROLES_KEY, roles);

// 行业模板模块门控:标注该路由需要哪些业务模块(可多个,需全部启用)。
// 配合 ModuleGuard —— 当前租户站点缺任一所需模块时:已认证(后台)→ 403,公开前台 → 404。
// 类级 + 方法级会合并(getAllAndMerge),用于"门户(customerGroup)下某接口还需 quote"这类叠加。
export const RequireModule = (...modules: ModuleId[]) =>
  SetMetadata(REQUIRE_MODULE_KEY, modules);

// 当前租户上下文(TenantRoleGuard 注入后可用)
export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    return req.tenant;
  },
);

export const CurrentReseller = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    return req.reseller;
  },
);

// 当前平台管理员(PlatformRoleGuard 注入后可用)
export const CurrentPlatform = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    return req.platform;
  },
);

// 当前买家(CustomerAuthGuard 注入后可用)
export const CurrentCustomer = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    return req.customer;
  },
);
