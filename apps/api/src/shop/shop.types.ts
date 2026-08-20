// 商城/产品契约:复用 `contracts/`,不再手抄(见 crm.types.ts 的说明)。
// 保留本文件是为了不改动各处 import 路径;新增类型请加到 contracts/ 而不是这里。
export type {
  PublishStatus,
  ProductType,
  QuoteStatus,
  OrderStatus,
  CategoryDto,
  BrandDto,
  ProductListQuery,
  ProductSpec,
  ProductDocument,
  ProductVariantDto,
  ProductDto,
  QuoteItemDto,
  QuoteDto,
  OrderDto,
} from '../../../../contracts/dist/shop.contract';

export type { SeoMetaDto } from '../../../../contracts/dist/blog.contract';

export type {
  PublicList,
  PublicProductDetail,
} from '../../../../contracts/dist/site.contract';

// 多语言覆盖表:{ locale: { field: value } }。契约里按各资源内联表达,
// API 侧多处复用,保留一个本地别名。
export type TranslationsMap = Record<string, Record<string, string>>;
