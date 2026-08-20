// B2B(客户分组/阶梯价/买家门户)契约:复用 `contracts/b2b.contract.ts`,不再手抄
// (见 crm.types.ts 的说明)。保留本文件是为了不改动各处 import 路径。
export type {
  CustomerJwtPayload,
  CustomerGroupDto,
  CustomerStatus,
  CustomerDto,
  PriceTier,
  VariantPriceTiersDto,
  EffectivePriceDto,
  CustomerSessionDto,
  PortalVariantPriceDto,
  PortalProductPriceDto,
  PortalQuoteItemDto,
  PortalQuoteDto,
} from '../../../../contracts/dist/b2b.contract';
