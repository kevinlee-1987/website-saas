// 与 contracts/b2b.contract.ts 逐字段对齐的本地副本(只消费类型,不 import contracts 运行时值)。
// 任何与 contracts 的偏差都视为 bug。

// ---- 第三身份:买家 JWT ----
export interface CustomerJwtPayload {
  type: 'customer';
  sub: string; // customerId
  tenantId: string;
  email: string;
  groupId?: string;
  authVersion: number;
}

// ---- 客户分组(租户后台,ADMIN+) ----
export interface CustomerGroupDto {
  id: string;
  name: string;
  slug: string; // ^[a-z0-9-]{1,80}$,租户内唯一
  note?: string;
  customerCount?: number;
}

// ---- 买家账号(租户后台创建,ADMIN+) ----
export type CustomerStatus = 'ACTIVE' | 'DISABLED';
export interface CustomerDto {
  id: string;
  email: string;
  name?: string;
  groupId?: string;
  groupName?: string;
  status: CustomerStatus;
  createdAt: string;
}

// ---- 分组×变体 阶梯价 / MOQ ----
export interface PriceTier {
  minQty: number; // 起订量阶梯(>=1)
  price: string; // 单价(2 位小数字符串)
}
export interface VariantPriceTiersDto {
  groupId: string;
  variantId: string;
  sku?: string;
  basePrice?: string;
  tiers: PriceTier[];
}
export interface EffectivePriceDto {
  variantId: string;
  qty: number;
  unitPrice: string;
  basePrice: string;
  tierApplied?: PriceTier;
}

// ---- 买家门户(storefront) ----
export interface CustomerSessionDto {
  token: string;
  customer: {
    id: string;
    email: string;
    name?: string;
    groupId?: string;
    groupName?: string;
  };
}
export interface PortalVariantPriceDto {
  variantId: string;
  sku: string;
  attrs: Record<string, string>;
  basePrice: string;
  groupPrice: string;
  tiers: PriceTier[];
  moq: number;
}
export interface PortalProductPriceDto {
  productId: string;
  slug: string;
  title: string;
  variants: PortalVariantPriceDto[];
}
export interface PortalQuoteItemDto {
  productId: string;
  productTitle?: string;
  qty: number;
  unitPrice: string;
}
export interface PortalQuoteDto {
  id: string;
  status: string;
  incoterm: string;
  currency: string;
  total?: string;
  createdAt: string;
  items: PortalQuoteItemDto[];
  orderStatus?: string;
}
