// contracts/b2b.contract.ts
// Phase4-④ B2B 采购门户 + 客户分组价目表。
//  - 客户分组(CustomerGroup)+ 分组×变体阶梯价(PriceTier)+ MOQ(最低阶梯起订量)
//  - 买家账号「后台创建」(无公开注册):租户管理员建买家、分组、改密、停用
//  - 买家门户(storefront,X-Tenant-Slug + 第三身份 customer token):查报价/订单、按分组价下单、快速复购
// 归属:后端=AI Product(commerce 域);前端(admin 管理 + storefront 门户)=Next.js 全栈。Commander 冻结。

// ========== 第三身份:买家 JWT ==========
// type 'customer' 与现有 'platform' / 'tenant' 并列;租户内登录(按 X-Tenant-Slug 解析租户)。
export interface CustomerJwtPayload {
  type: 'customer';
  sub: string;        // customerId
  tenantId: string;
  email: string;
  groupId?: string;
  // 撤权计数:与 Customer.authVersion 比对,改密/停用后旧 token 立即失效(节点 1)。
  // 契约此前漏了这个字段,而签发的 token 一直带着它 —— 契约同源化时补齐。
  authVersion: number;
}

// ========== 客户分组(租户后台,ADMIN+)==========
export interface CustomerGroupDto {
  id: string;
  name: string;
  slug: string;            // ^[a-z0-9-]{1,80}$,租户内唯一
  note?: string;
  customerCount?: number;  // 列表用
}
export interface UpsertCustomerGroupDto {
  name: string;
  slug: string;
  note?: string;
}

// ========== 买家账号(租户后台创建,ADMIN+)==========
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
export interface CreateCustomerDto {
  email: string;
  name?: string;
  password: string;        // >=8
  groupId?: string;
}
export interface UpdateCustomerDto {
  name?: string;
  groupId?: string | null; // null=移出分组
  status?: CustomerStatus;
  password?: string;       // 传则重置(>=8)
}

// ========== 分组×变体 阶梯价 / MOQ(租户后台,ADMIN+)==========
// 某分组对某变体的价目 = 一组阶梯 [{minQty, price}](按 minQty 升序)。
// 解析:给定 qty → 取 minQty<=qty 中最大 minQty 的那档价;无匹配 → 回退 variant.basePrice。
// MOQ = 该 (group,variant) 最小 minQty(无阶梯则用 product.moq / 1)。
export interface PriceTier {
  minQty: number;          // 起订量阶梯(>=1)
  price: string;           // 单价(2 位小数字符串)
}
export interface VariantPriceTiersDto {
  groupId: string;
  variantId: string;
  sku?: string;
  basePrice?: string;
  tiers: PriceTier[];
}
export interface SetVariantPriceTiersDto {
  groupId: string;
  variantId: string;
  tiers: PriceTier[];      // 覆盖该 (group,variant) 的全部阶梯;空数组=清除
}
export interface EffectivePriceDto {
  variantId: string;
  qty: number;
  unitPrice: string;       // 解析后的有效单价
  basePrice: string;
  tierApplied?: PriceTier;
}

// ========== 买家门户(storefront,公开层 + customer token)==========
export interface CustomerLoginDto { email: string; password: string; }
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
// 门户产品价(按买家所属分组展示有效价 + 阶梯)
export interface PortalVariantPriceDto {
  variantId: string;
  sku: string;
  attrs: Record<string, string>;
  basePrice: string;
  groupPrice: string;      // 该买家分组的有效价(qty=1 或最低阶梯)
  tiers: PriceTier[];      // 该分组阶梯(空=用 basePrice)
  moq: number;
}
export interface PortalProductPriceDto {
  productId: string;
  slug: string;
  title: string;
  variants: PortalVariantPriceDto[];
}
// 门户报价/订单
export interface PortalQuoteItemDto {
  productId: string;
  productTitle?: string;
  qty: number;
  unitPrice: string;
}
export interface PortalQuoteDto {
  id: string;
  status: string;          // QuoteStatus
  incoterm: string;
  currency: string;
  total?: string;
  createdAt: string;
  items: PortalQuoteItemDto[];
  orderStatus?: string;    // 若已转订单
}
export interface CreatePortalQuoteItemDto {
  productId: string;
  variantId?: string;      // 用于按分组阶梯定价
  qty: number;
}
export interface CreatePortalQuoteDto {
  incoterm?: string;       // 默认 FOB
  currency?: string;       // 默认 USD
  items: CreatePortalQuoteItemDto[];
}

// ========== 路由约定 ==========
// 客户分组(租户后台,ADMIN+,Bearer + X-Tenant-Slug):
//   GET/POST /admin/customer-groups        PATCH/DELETE /admin/customer-groups/:id
// 买家账号(租户后台,ADMIN+):
//   GET/POST /admin/customers               PATCH /admin/customers/:id  (改名/分组/状态/重置密码)
// 阶梯价(租户后台,ADMIN+):
//   GET /admin/price-tiers?groupId=&variantId=   -> VariantPriceTiersDto
//   PUT /admin/price-tiers                        SetVariantPriceTiersDto -> VariantPriceTiersDto(覆盖)
//   GET /admin/price-tiers/effective?variantId=&qty=&groupId= -> EffectivePriceDto(后台预览)
// 买家门户(storefront,公开 + customer token;租户由 X-Tenant-Slug 解析):
//   POST /site/customer/login               CustomerLoginDto -> CustomerSessionDto
//   GET  /site/customer/me                  -> CustomerSessionDto['customer']
//   GET  /site/customer/products            -> PortalProductPriceDto[](按买家分组定价;仅 PUBLISHED)
//   GET  /site/customer/quotes              -> PortalQuoteDto[](本买家)
//   GET  /site/customer/quotes/:id          -> PortalQuoteDto
//   POST /site/customer/quotes              CreatePortalQuoteDto -> PortalQuoteDto(按分组阶梯定价;校验 MOQ)
//   POST /site/customer/quotes/:id/reorder  -> PortalQuoteDto(复制旧报价条目为新报价)
