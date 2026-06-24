// contracts/i18n.contract.ts
// 多语言:按语言存覆盖内容(translations JSON)+ 站点语言配置 + 公开读按 lang 叠加。
// 归属:站点语言配置=A(theme/site);产品多语言=B(shop);文章多语言=D(blog);前端=C。
// Phase 3 扩展契约,Commander 冻结。

// 存储形态:实体上的 translations 字段 = { [locale]: { 字段名: 译文 } }
//   产品可译字段:title / description
//   文章可译字段:title / excerpt / content
export type TranslationsMap = Record<string, Record<string, string>>;

// 保存某语言的译文(覆盖式;只传该语言要覆盖的字段)
export interface SetTranslationsDto {
  locale: string;                 // 如 en / ja / es(BCP-47 简码)
  fields: Record<string, string>; // 该语言下要覆盖的字段
}

// 站点语言配置(在 SiteDto / UpdateSiteDto 上,字段可选,向后兼容):
//   defaultLocale?: string        默认语言(空=zh)
//   locales?: string[]            启用语言列表(含默认),如 ["zh","en"]

// ---------- 路由约定 ----------
// 站点语言配置(A,ADMIN+):并入 PATCH /admin/site { defaultLocale?, locales? };GET /admin/site 返回之。
//   GET /site/runtime-config 额外返回 { locales, defaultLocale } 供前台语言切换。
// 产品多语言(B,EDITOR+):
//   PATCH /admin/products/:id/translations   SetTranslationsDto -> ProductDto(含 translations)
// 文章多语言(D,EDITOR+):
//   PATCH /admin/posts/:id/translations       SetTranslationsDto -> PostDto(含 translations)
// 公开读按语言叠加(B/D):现有公开读端点加可选 ?lang=<locale>:
//   GET /site/products?lang= / /site/products/:slug?lang=
//   GET /site/posts?lang=    / /site/posts/:slug?lang=
//   → 若该实体有 translations[lang],用其字段覆盖基础字段返回(无则回退基础/默认语言)。
