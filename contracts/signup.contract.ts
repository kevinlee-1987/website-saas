// 引导注册(开通申请)。开通仍由平台人工完成:申请不建 User / Tenant,只落一张申请单。
import type { TenantPlan } from './tenant.contract';

export const SIGNUP_APPLICATION_STATUSES = ['PENDING', 'CONTACTED', 'ACTIVATED', 'REJECTED'] as const;
export type SignupApplicationStatus = (typeof SIGNUP_APPLICATION_STATUSES)[number];

// 公开提交(匿名,限流)。website 是蜜罐字段:正常表单不渲染给人看,机器人填了就静默丢弃。
export interface CreateSignupApplicationDto {
  companyName: string;
  industry: string;        // INDUSTRIES slug 或 'other'
  businessDesc?: string;
  contactName: string;
  email: string;
  phone?: string;
  wechat?: string;
  planIntent?: TenantPlan; // 只存 key,不存价
  ref?: string;            // 经销商 slug(/signup?ref=xxx),服务端解析成 resellerId,只认 ACTIVE
  website?: string;        // 蜜罐
}

// 公开响应:一律"已收到 + 申请号",不区分新建 / 重复(不泄露邮箱是否申请过)。
export interface SignupApplicationReceipt {
  id: string;
  status: 'RECEIVED';
}

export interface SignupApplicationDto {
  id: string;
  companyName: string;
  industry: string;
  businessDesc: string | null;
  contactName: string;
  email: string;
  phone: string | null;
  wechat: string | null;
  planIntent: string | null;
  status: SignupApplicationStatus;
  note: string | null;
  tenantId: string | null;
  tenantSlug: string | null;
  reseller: { id: string; slug: string; name: string } | null;
  reviewedBy: string | null;   // PlatformAdmin id
  reviewedAt: string | null;
  createdAt: string;
}

// 平台侧流转:只允许 CONTACTED / REJECTED;ACTIVATED 只能由"开通"路径写入。
export interface UpdateSignupApplicationDto {
  status?: Extract<SignupApplicationStatus, 'CONTACTED' | 'REJECTED'>;
  note?: string;
}

// 开通:建租户并回写 ACTIVATED + tenantId。ownerEmail 固定为申请邮箱(服务端取,不由前端传)。
export interface ActivateSignupApplicationDto {
  slug: string;
  name: string;
  ownerPassword: string;
  plan?: TenantPlan;
  contactName?: string;
  contactPhone?: string;
  note?: string;
}
