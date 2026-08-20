import type { Request } from 'express';
import type {
  JwtPayload,
  PlatformJwtPayload,
  TenantContext,
  ResellerContext,
} from './contract.types';
import type { CustomerJwtPayload } from '../b2b/b2b.contract.types';

export interface ResolvedTenant {
  tenantId: string;
  slug: string;
  status: string;
  /** Verified request hostname when resolution came from a host. */
  hostname?: string;
}

export interface AppRequest extends Request {
  id?: string;
  // 由 TenantResolveMiddleware 注入(子域名 / X-Tenant-Slug)
  resolvedTenant?: ResolvedTenant;
  // 由 JwtAuthGuard 注入
  authPayload?: JwtPayload;
  // 由 PlatformRoleGuard 注入
  platform?: PlatformJwtPayload;
  // 由 TenantRoleGuard 注入(已校验该用户属于 resolvedTenant)
  tenant?: TenantContext;
  // Injected by ResellerRoleGuard after current DB membership validation.
  reseller?: ResellerContext;
  // 由 CustomerAuthGuard 注入(第三身份:买家;已校验 tenantId 与 X-Tenant-Slug 一致)
  customer?: CustomerJwtPayload;
}
