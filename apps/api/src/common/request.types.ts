import type { Request } from 'express';
import type {
  JwtPayload,
  PlatformJwtPayload,
  TenantContext,
} from './contract.types';
import type { CustomerJwtPayload } from '../b2b/b2b.contract.types';

export interface ResolvedTenant {
  tenantId: string;
  slug: string;
  status: string;
}

export interface AppRequest extends Request {
  // 由 TenantResolveMiddleware 注入(子域名 / X-Tenant-Slug)
  resolvedTenant?: ResolvedTenant;
  // 由 JwtAuthGuard 注入
  authPayload?: JwtPayload;
  // 由 PlatformRoleGuard 注入
  platform?: PlatformJwtPayload;
  // 由 TenantRoleGuard 注入(已校验该用户属于 resolvedTenant)
  tenant?: TenantContext;
  // 由 CustomerAuthGuard 注入(第三身份:买家;已校验 tenantId 与 X-Tenant-Slug 一致)
  customer?: CustomerJwtPayload;
}
