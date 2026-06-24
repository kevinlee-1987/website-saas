// 与 contracts/blocks.contract.ts 的 BLOCK_REGISTRY 逐字段对齐的本地副本。
// 为何本地副本:contracts 是冻结的纯类型来源,直接 import 其运行时值(BLOCK_REGISTRY)
// 会把 contracts/ 拉进 nest build 的 rootDir,导致 dist/main.js 路径错位、start:prod 找不到入口。
// 因此运行时数据在 app 内保留副本(与 common/contract.types.ts 同惯例);任何与 contracts 的偏差视为 bug。

export type BlockType =
  | 'hero'
  | 'richText'
  | 'imageText'
  | 'features'
  | 'productGrid'
  | 'gallery'
  | 'cta'
  | 'contactForm'
  | 'video'
  | 'carousel'
  | 'blogList'
  | 'testimonials'
  | 'faq'
  | 'pricing'
  | 'team'
  | 'logoWall'
  | 'stats'
  | 'banner'
  | 'steps'
  | 'bento';

export type BlockFieldType =
  | 'text'
  | 'textarea'
  | 'markdown'
  | 'image'
  | 'url'
  | 'number'
  | 'select'
  | 'list';

export interface BlockFieldDef {
  key: string;
  label: string;
  type: BlockFieldType;
  maxLength?: number;
  options?: string[];
  itemFields?: BlockFieldDef[];
  max?: number;
}
export interface BlockVariantDef {
  id: string;
  label: string;
  thumb?: string;
}
export interface BlockDef {
  type: BlockType;
  label: string;
  variants: BlockVariantDef[];
  fields: BlockFieldDef[];
}
export interface BlockNode {
  id: string;
  type: BlockType;
  variant?: string;
  props: Record<string, unknown>;
}

// 单变体快捷构造(无可切换变体的区块)
const V1: BlockVariantDef[] = [{ id: 'default', label: '默认' }];

export const BLOCK_REGISTRY: BlockDef[] = [
  { type: 'hero', label: '横幅 Hero', variants: [
    { id: 'split', label: '图文左右' },
    { id: 'centered', label: '居中大字' },
    { id: 'fullbleed', label: '整图叠字' },
    { id: 'minimal', label: '极简留白' },
    { id: 'card', label: '玻璃卡片' },
  ], fields: [
    { key: 'heading', label: '主标题', type: 'text', maxLength: 200 },
    { key: 'subheading', label: '副标题', type: 'textarea', maxLength: 500 },
    { key: 'ctaLabel', label: '按钮文字', type: 'text', maxLength: 40 },
    { key: 'ctaUrl', label: '按钮链接', type: 'url', maxLength: 300 },
    { key: 'bgImage', label: '背景图', type: 'image' },
  ] },
  { type: 'richText', label: '富文本', variants: V1, fields: [
    { key: 'markdown', label: '正文(Markdown)', type: 'markdown', maxLength: 20000 },
  ] },
  { type: 'imageText', label: '图文', variants: [
    { id: 'image-right', label: '图右' },
    { id: 'image-left', label: '图左' },
    { id: 'overlap', label: '叠层' },
    { id: 'stacked', label: '上图下文' },
  ], fields: [
    { key: 'image', label: '图片', type: 'image' },
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'body', label: '正文', type: 'textarea', maxLength: 4000 },
    { key: 'imageSide', label: '图片位置', type: 'select', options: ['left', 'right'] },
  ] },
  { type: 'features', label: '特性', variants: [
    { id: 'grid-3', label: '三栏网格' },
    { id: 'grid-2', label: '两栏大卡' },
    { id: 'list-rows', label: '横排清单' },
    { id: 'alternating', label: '交替图文' },
    { id: 'stat-row', label: '数字强调' },
  ], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'items', label: '特性项', type: 'list', max: 12, itemFields: [
      { key: 'title', label: '标题', type: 'text', maxLength: 100 },
      { key: 'desc', label: '描述', type: 'textarea', maxLength: 500 },
    ] },
  ] },
  { type: 'productGrid', label: '产品网格', variants: [
    { id: 'grid', label: '网格' },
    { id: 'carousel', label: '横滑' },
    { id: 'featured', label: '大卡+网格' },
  ], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'categorySlug', label: '分类 slug(空=全部)', type: 'text', maxLength: 80 },
    { key: 'limit', label: '数量', type: 'number', max: 24 },
  ] },
  { type: 'gallery', label: '图库', variants: [
    { id: 'grid', label: '网格' },
    { id: 'masonry', label: '瀑布流' },
    { id: 'bento', label: '便当格' },
    { id: 'carousel-strip', label: '横滑条' },
  ], fields: [
    { key: 'images', label: '图片', type: 'list', max: 24, itemFields: [
      { key: 'url', label: '图片', type: 'image' },
    ] },
  ] },
  { type: 'cta', label: '行动号召 CTA', variants: [
    { id: 'band', label: '通栏居中' },
    { id: 'split-image', label: '配图分栏' },
    { id: 'boxed', label: '圆角大卡' },
    { id: 'inline', label: '极简单行' },
  ], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'body', label: '正文', type: 'textarea', maxLength: 1000 },
    { key: 'buttonLabel', label: '按钮文字', type: 'text', maxLength: 40 },
    { key: 'buttonUrl', label: '按钮链接', type: 'url', maxLength: 300 },
  ] },
  { type: 'contactForm', label: '嵌入表单', variants: V1, fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'formSlug', label: '表单 slug', type: 'text', maxLength: 80 },
  ] },
  { type: 'video', label: '视频/嵌入', variants: V1, fields: [
    { key: 'url', label: '视频链接(YouTube/Vimeo/mp4)', type: 'url', maxLength: 500 },
    { key: 'caption', label: '说明', type: 'text', maxLength: 200 },
  ] },
  { type: 'carousel', label: '轮播 Carousel', variants: V1, fields: [
    { key: 'slides', label: '幻灯片', type: 'list', max: 12, itemFields: [
      { key: 'image', label: '图片', type: 'image' },
      { key: 'caption', label: '说明文字', type: 'text', maxLength: 200 },
      { key: 'ctaLabel', label: '按钮文字', type: 'text', maxLength: 40 },
      { key: 'ctaUrl', label: '按钮链接', type: 'url', maxLength: 300 },
    ] },
  ] },
  { type: 'blogList', label: '文章列表 Blog List', variants: [
    { id: 'cards', label: '卡片' },
    { id: 'list', label: '清单' },
    { id: 'magazine', label: '杂志(首篇大图)' },
  ], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'limit', label: '数量', type: 'number', max: 24 },
  ] },
  { type: 'testimonials', label: '客户评价 Testimonial', variants: [
    { id: 'cards-3', label: '三卡' },
    { id: 'single-quote', label: '单条大引述' },
    { id: 'marquee', label: '滚动墙' },
    { id: 'logo-quote', label: '配 Logo' },
  ], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'items', label: '评价项', type: 'list', max: 12, itemFields: [
      { key: 'quote', label: '评价内容', type: 'textarea', maxLength: 1000 },
      { key: 'author', label: '客户名', type: 'text', maxLength: 100 },
      { key: 'role', label: '头衔 / 公司', type: 'text', maxLength: 120 },
      { key: 'avatar', label: '头像', type: 'image' },
    ] },
  ] },
  { type: 'faq', label: 'FAQ 常见问题', variants: [
    { id: 'accordion', label: '折叠' },
    { id: 'two-column', label: '双列' },
    { id: 'bordered-list', label: '描边清单' },
  ], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'items', label: '问答项', type: 'list', max: 30, itemFields: [
      { key: 'q', label: '问题', type: 'text', maxLength: 300 },
      { key: 'a', label: '答案', type: 'textarea', maxLength: 2000 },
    ] },
  ] },
  { type: 'pricing', label: '价格表 Pricing', variants: [
    { id: 'columns-3', label: '三栏' },
    { id: 'comparison', label: '对比表' },
    { id: 'single-highlight', label: '单一主推' },
  ], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'plans', label: '套餐', type: 'list', max: 6, itemFields: [
      { key: 'name', label: '套餐名', type: 'text', maxLength: 80 },
      { key: 'price', label: '价格', type: 'text', maxLength: 40 },
      { key: 'period', label: '周期(如 /月)', type: 'text', maxLength: 40 },
      { key: 'features', label: '功能(每行一条)', type: 'textarea', maxLength: 1000 },
      { key: 'ctaLabel', label: '按钮文字', type: 'text', maxLength: 40 },
      { key: 'ctaUrl', label: '按钮链接', type: 'url', maxLength: 300 },
      { key: 'highlighted', label: '推荐高亮', type: 'select', options: ['no', 'yes'] },
    ] },
  ] },
  { type: 'team', label: '团队 Team', variants: [
    { id: 'cards', label: '卡片' },
    { id: 'circles', label: '圆头像横排' },
    { id: 'list', label: '清单' },
  ], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'members', label: '成员', type: 'list', max: 24, itemFields: [
      { key: 'name', label: '姓名', type: 'text', maxLength: 80 },
      { key: 'role', label: '职位', type: 'text', maxLength: 120 },
      { key: 'avatar', label: '照片', type: 'image' },
      { key: 'bio', label: '简介', type: 'textarea', maxLength: 500 },
    ] },
  ] },
  { type: 'logoWall', label: '合作伙伴墙 Logo Wall', variants: [
    { id: 'row-grayscale', label: '灰阶横排' },
    { id: 'marquee', label: '滚动' },
    { id: 'grid', label: '网格' },
  ], fields: [
    { key: 'logos', label: 'Logo', type: 'list', max: 30, itemFields: [
      { key: 'image', label: 'Logo 图', type: 'image' },
      { key: 'name', label: '名称', type: 'text', maxLength: 100 },
      { key: 'url', label: '链接', type: 'url', maxLength: 300 },
    ] },
  ] },
  { type: 'stats', label: '统计数字 Stats', variants: [
    { id: 'row', label: '横排' },
    { id: 'boxed', label: '卡片' },
  ], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'items', label: '数字项', type: 'list', max: 6, itemFields: [
      { key: 'value', label: '数值', type: 'text', maxLength: 40 },
      { key: 'label', label: '说明', type: 'text', maxLength: 80 },
    ] },
  ] },
  { type: 'banner', label: '强调横幅 Banner', variants: [
    { id: 'solid', label: '品牌底色' },
    { id: 'image', label: '背景图' },
  ], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'body', label: '副文案', type: 'textarea', maxLength: 500 },
    { key: 'ctaLabel', label: '按钮文字', type: 'text', maxLength: 40 },
    { key: 'ctaUrl', label: '按钮链接', type: 'url', maxLength: 300 },
    { key: 'bgImage', label: '背景图', type: 'image' },
  ] },
  { type: 'steps', label: '流程步骤 Steps', variants: [
    { id: 'horizontal', label: '横向' },
    { id: 'vertical', label: '竖向时间线' },
  ], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'items', label: '步骤', type: 'list', max: 8, itemFields: [
      { key: 'title', label: '标题', type: 'text', maxLength: 100 },
      { key: 'desc', label: '描述', type: 'textarea', maxLength: 400 },
    ] },
  ] },
  { type: 'bento', label: '便当格 Bento', variants: [{ id: 'default', label: '默认' }], fields: [
    { key: 'heading', label: '标题', type: 'text', maxLength: 200 },
    { key: 'items', label: '格子', type: 'list', max: 8, itemFields: [
      { key: 'title', label: '标题', type: 'text', maxLength: 100 },
      { key: 'desc', label: '描述', type: 'textarea', maxLength: 400 },
      { key: 'image', label: '图片', type: 'image' },
    ] },
  ] },
];

// 校验 variant 是否属于该类型白名单;非法/缺省 → 返回默认变体(首个)。
export function resolveVariant(type: BlockType, variant?: string): string | undefined {
  const def = BLOCK_REGISTRY.find((d) => d.type === type);
  if (!def) return undefined;
  return def.variants.some((v) => v.id === variant) ? variant : def.variants[0]?.id;
}

// 某 type 的合法变体 id 列表(restyle 取候选 / 校验白名单用)。未知 type → 空数组。
export function variantIdsForType(type: string): string[] {
  return BLOCK_REGISTRY.find((d) => d.type === type)?.variants.map((v) => v.id) ?? [];
}

// 给 LLM 的紧凑区块目录(派生自 BLOCK_REGISTRY = 白名单唯一来源):
//   type[变体id列表] {字段键, list字段[{子键}]}
// 让 LLM 知道能用哪些区块/变体/字段;它产出的 type/variant/props 仍逐一过 sanitizeBlocks,
// 这份目录只是"提示",不构成信任边界。generateSite 与 agent 设计工具共用。
export function blocksCatalogForPrompt(): string {
  return BLOCK_REGISTRY.map((def) => {
    const variants = def.variants.map((v) => v.id).join('|');
    const fields = def.fields
      .map((f) =>
        f.type === 'list'
          ? `${f.key}[{${(f.itemFields ?? []).map((x) => x.key).join(',')}}]`
          : f.key,
      )
      .join(', ');
    return `${def.type}${variants ? `[${variants}]` : ''} {${fields}}`;
  }).join('\n');
}
