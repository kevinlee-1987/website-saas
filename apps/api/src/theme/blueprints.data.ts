// 行业模板 v2 — 运行时数据(蓝图 + 皮肤)。api 自包含,不跨包引数据(避免 build 越界)。
// 蓝图 = 业务结构(modules + nav + 默认页面编排);皮肤 = 设计语言(tokens + layout + variantFamily)。
// 页面区块 type/variant/props 落库前全部过 sanitizeBlocks 白名单。
import type { ModuleId, SkinId } from '../common/contract.types';

export interface BpNav { label: string; url: string }
export interface BpBlock { type: string; variant?: string; props: Record<string, unknown> }
export interface BpPage {
  title: string;
  slug: string;
  // 骨架:每个站都必须有的区块(首屏 / 产品栅格 / 询价 CTA),不参与抽选。
  blocks: BpBlock[];
  // 可选区块池:按租户抽 poolPick 个插进骨架(插在最后一块之前,保住页尾的 CTA)。
  // 目的是让**同一行业的不同租户**拿到不一样的页面 —— 十家玩具厂套同一套蓝图
  // 却拿到十个一模一样的站,而他们是同行、会互相看到。详见 section-pool.util.ts。
  pool?: BpBlock[];
  poolPick?: number;
}

export interface Blueprint {
  key: string;            // = Template.key
  label: string;
  // 适合什么业务(一句话)。**给 AI 选型用,不是注释** ——
  // 蓝图清单原来硬编码在 prompt 字符串里,新增蓝图对手动选型器立刻可见
  // (listBlueprints 是数据驱动的),对 AI 却完全隐形:它压根不知道有这个选项。
  // 做了十套行业蓝图、AI 一套都选不到,这种坑不会报错,只会让人觉得"AI 选得真差"。
  fit: string;
  // 关键词兜底:LLM 没给或给了非法值时,用业务描述做匹配。
  // 中英文都放,租户的业务描述可能是任一种。
  fitKeywords: string[];
  modules: ModuleId[];
  defaultSkin: SkinId;
  header: BpNav[];
  footer: BpNav[];
  pages: BpPage[];
  landingSlug: string;
}

export interface Skin {
  id: SkinId;
  label: string;
  // 完整设计 token。
  //
  // 原来这里只有 primary/bg —— 6 套皮肤共用同一套默认排版,差别只剩两个颜色
  // 加三个版式枚举,所以"6 套模板"看着都差不多。而排版(字体/字号/留白/圆角)
  // 恰恰比颜色更能决定一个站的气质:同样的蓝色,紧凑小圆角是工程报价单,
  // 宽松大圆角是消费品牌。词汇表里本来就支持这些键,只是皮肤没用。
  //
  // 讽刺的是 AI 建站向导反而先用上了全部 9 个 token —— 皮肤一度比 AI 还穷。
  tokens: {
    primary: string;
    bg: string;
    fontHead: string;
    fontBody: string;
    typeScale: 'compact' | 'normal' | 'relaxed';
    spacing: 'tight' | 'cozy' | 'roomy';
    radius: number;
  };
  layout: { navLayout: 'left' | 'center' | 'split'; heroLayout: 'centered' | 'split' | 'fullbleed' | 'minimal' | 'card'; cardLayout: 'soft' | 'bordered' | 'sharp' };
  variantFamily: Record<string, string>;
}

import { INDUSTRY_BLUEPRINTS } from './blueprints.industry';
import { withPresentation } from './blueprints.presentation';
import showcasePacks from './showcase-packs.generated.json';

// 原始骨架中的空图由 withPresentation 注入匹配行业的本地授权参考图。
// ---------- 皮肤库(6 套,完整设计语言) ----------
//
// 六套之间必须**一眼看出不同**,每套内部必须自洽。做法不是各调各的颜色,
// 而是每套锁定一组互相支撑的选择:排版气质 + 留白密度 + 圆角态度 + 一个主色。
//
// 几条贯穿全部六套的规矩:
//
// 1. **Inter 只做正文,绝不做标题。** 它是所有 AI 生成页面的默认脸,
//    用它当标题字就等于宣布"这是套模板"。六套的标题字各不相同,
//    正好把 7 个字体里的 6 个非中性字各用一次。
// 2. **圆角一套一个态度,不混用。** 0 就是直角到底,24 就是圆到底。
//    半圆不圆的中间值最没性格 —— 六套的圆角是 0/2/8/12/18/24,拉开成一把梯子。
// 3. **深色只有一套。** 深色很容易好看,但六套里有两套深色就会显得只会这一招;
//    而且外贸采购经理白天在办公室看站,浅色是主场。
// 4. **避开 AI 默认配色。** 原来的 tech-dark 用 #6366F1(靛紫),
//    那是所有 AI 生成页面的同一个紫;warm-trust 用橙配奶油,那是"高端消费品"
//    模板的同一套暖调。两个都换掉了 —— 不是因为难看,是因为撞脸。
export const SKINS: Skin[] = [
  // ① 专业蓝 —— 安全解。绝大多数外贸工厂站选它不会错。
  //    Sora 是几何无衬线,字面偏工程感,配深一档的蓝(不是 Tailwind 那个 #2563EB
  //    到处都是的蓝),读起来像做精密件的,不像做 SaaS 的。
  //    圆角 8 / 间距 cozy:克制但不冷。
  {
    id: 'pro-blue',
    label: '专业蓝(B2B)',
    tokens: {
      primary: '#175CD3',
      bg: '#F7F9FC',
      fontHead: 'sora',
      fontBody: 'inter',
      typeScale: 'normal',
      spacing: 'cozy',
      radius: 8,
    },
    layout: { navLayout: 'split', heroLayout: 'split', cardLayout: 'bordered' },
    variantFamily: { hero: 'split', features: 'stat-row', steps: 'horizontal', testimonials: 'logo-quote', productGrid: 'featured', cta: 'band', logoWall: 'row-grayscale' },
  },

  // ② 极简黑白 —— 内容/案例驱动的站。这是六套里**唯一该用衬线**的:
  //    它本来就是编辑向的(博客、案例长文),Playfair 标题 + Lora 正文
  //    是给人读长文的排版,不是为了显得"高级"而堆衬线。
  //    圆角 0 + tight + compact:密、直、无装饰,像一本印刷品。
  {
    id: 'mono-ink',
    label: '极简黑白(编辑)',
    tokens: {
      primary: '#171614',
      bg: '#FFFFFF',
      fontHead: 'playfair',
      fontBody: 'lora',
      typeScale: 'compact',
      spacing: 'tight',
      radius: 0,
    },
    layout: { navLayout: 'center', heroLayout: 'minimal', cardLayout: 'sharp' },
    variantFamily: { hero: 'minimal', features: 'list-rows', gallery: 'masonry', blogList: 'magazine', cta: 'inline', testimonials: 'single-quote' },
  },

  // ③ 沉稳企业 —— 老牌工厂官网的调子。深青比蓝更"实业"一点,不像互联网公司。
  //    Jakarta 标题偏中性现代,不抢戏。roomy 留白 + 小圆角 6:
  //    气质来自"空",不来自装饰 —— 这一套的重点是让人觉得这家公司有年头。
  {
    id: 'corp-calm',
    label: '沉稳企业(官网)',
    tokens: {
      primary: '#0E6F68',
      bg: '#F6F8F8',
      fontHead: 'jakarta',
      fontBody: 'inter',
      typeScale: 'normal',
      spacing: 'roomy',
      radius: 6,
    },
    layout: { navLayout: 'left', heroLayout: 'centered', cardLayout: 'soft' },
    variantFamily: { hero: 'centered', features: 'grid-3', stats: 'boxed', steps: 'vertical', testimonials: 'cards-3', cta: 'boxed', logoWall: 'grid' },
  },

  // ④ 暖色亲和 —— 纺织/家居/食品这类"手感"重要的品类。
  //    原来是橙配奶油(#C2410C on #FFFBF5),那是"高端手作"模板的标准配色,
  //    满大街都是。改成**赤陶 + 冷灰纸**:暖的只有主色,底色是冷的,
  //    对比出来的暖比整屏发黄的暖更可信,也不再跟别人撞脸。
  //    Lora 标题带人文气,圆角 18 + roomy 让它软下来。
  {
    id: 'warm-trust',
    label: '暖色亲和',
    tokens: {
      primary: '#A8432A',
      bg: '#F4F4F2',
      fontHead: 'lora',
      fontBody: 'inter',
      typeScale: 'relaxed',
      spacing: 'roomy',
      radius: 18,
    },
    layout: { navLayout: 'center', heroLayout: 'card', cardLayout: 'soft' },
    variantFamily: { hero: 'card', features: 'grid-2', gallery: 'grid', testimonials: 'cards-3', cta: 'boxed' },
  },

  // ⑤ 科技深色 —— 六套里唯一的深色。
  //    原来的靛紫 #6366F1 是所有 AI 生成页面的同一个紫,一眼假。
  //    换成**信号琥珀**:仪表盘、机床面板、安全指示灯用的那种橙黄,
  //    压在近黑上,读起来是"工业设备"而不是"AI 创业公司"。
  //    Archivo 超粗标题 + 圆角 2:硬边、机加工感。
  {
    id: 'tech-dark',
    label: '科技深色',
    tokens: {
      primary: '#E8A33D',
      bg: '#0B0C0E',
      fontHead: 'archivo',
      fontBody: 'inter',
      typeScale: 'normal',
      spacing: 'cozy',
      radius: 2,
    },
    layout: { navLayout: 'center', heroLayout: 'fullbleed', cardLayout: 'bordered' },
    variantFamily: { hero: 'fullbleed', features: 'grid-3', stats: 'row', pricing: 'columns-3', cta: 'split-image' },
  },

  // ⑥ 大胆现代 —— 给想跳出"工厂站"长相的客户(自有品牌、DTC 方向)。
  //    洋红压深一档(不是 Tailwind 那个糖果粉),Poppins 圆头标题,
  //    圆角 24 + relaxed:整套往"品牌"靠,而不是往"供应商"靠。
  //    这一套是六套里唯一允许张扬的,别的五套都得端着。
  {
    id: 'bold-studio',
    label: '大胆现代',
    tokens: {
      primary: '#CC1F5E',
      bg: '#FFFFFF',
      fontHead: 'poppins',
      fontBody: 'inter',
      typeScale: 'relaxed',
      spacing: 'roomy',
      radius: 24,
    },
    layout: { navLayout: 'split', heroLayout: 'fullbleed', cardLayout: 'soft' },
    variantFamily: { hero: 'fullbleed', features: 'stat-row', gallery: 'bento', stats: 'boxed', cta: 'band' },
  },
];

// ---------- 3 套行业蓝图 ----------
// ① B2B 定制现货
const B2B: Blueprint = {
  key: 'b2b-classic',
  label: 'B2B 定制现货展示',
  fit: '外贸 / 制造 / 批发,有产品目录与询价流程',
  fitKeywords: ['外贸', '工厂', '制造', '批发', '供应', 'oem', 'odm', 'factory', 'manufactur', 'wholesale', 'supplier', 'export'],
  modules: ['products', 'quote', 'priceTier', 'customerGroup', 'blog', 'portfolio', 'pages', 'forms'],
  defaultSkin: 'pro-blue',
  header: [
    { label: 'Home', url: '/site' },
    { label: 'Products', url: '/site/products' },
    { label: 'Solutions', url: '/site/pages/solutions' },
    { label: 'Blog', url: '/site/blog' },
    { label: 'About', url: '/site/pages/about' },
    { label: 'Contact', url: '/site/pages/contact' },
  ],
  footer: [
    { label: 'Products', url: '/site/products' },
    { label: 'Solutions', url: '/site/pages/solutions' },
    { label: 'About', url: '/site/pages/about' },
    { label: 'Contact', url: '/site/pages/contact' },
  ],
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'split', props: { heading: 'Custom & In-Stock Manufacturing for Global Buyers', subheading: 'Low MOQ, OEM/ODM, and fast lead times — sourced direct from a vetted factory.', ctaLabel: 'Request a Quote', ctaUrl: '/site/pages/contact' } },
        // 这一条原来是「15+ yrs 制造经验 / 99% 准时交付」—— 客户没说过的话,
        // 我们没资格替他印在首页上。改成**能力**声明:对任何套用本蓝图的工厂都成立,
        // 而且客户不必先去改它才敢上线。数字类的留给客户自己填。
        { type: 'features', variant: 'stat-row', props: { heading: 'Why Buyers Choose Us', items: [{ title: 'OEM / ODM', desc: 'Built to your drawing or sample' }, { title: 'Low MOQ', desc: 'Trial quantities before you commit' }, { title: 'In-house QC', desc: 'Inspection report with every shipment' }, { title: 'Global shipping', desc: 'FOB, CIF or DDP as you prefer' }] } },
        { type: 'steps', variant: 'horizontal', props: { heading: 'How It Works', items: [{ title: 'Send Inquiry', desc: 'Share specs & quantity' }, { title: 'Sampling', desc: 'Prototype & approve' }, { title: 'Production', desc: 'Bulk manufacturing' }, { title: 'Delivery', desc: 'Global shipping' }] } },
        { type: 'productGrid', variant: 'featured', props: { heading: 'Featured Products' } },
        { type: 'logoWall', variant: 'row-grayscale', props: { heading: 'Trusted By', logos: [{ image: '', name: 'Client A' }, { image: '', name: 'Client B' }, { image: '', name: 'Client C' }, { image: '', name: 'Client D' }] } },
        { type: 'cta', variant: 'band', props: { heading: 'Ready to source with confidence?', body: 'Tell us what you need — we reply within 24 hours.', buttonLabel: 'Get a Quote', buttonUrl: '/site/pages/contact' } },
      ],
      // 通用蓝图也要有池:行业匹配不上时兜底走的就是它,反而用得最多,
      // 却唯独没有区分度 —— 两家说不清自己属于哪个行业的工厂会拿到一模一样的站。
      // 池里放的是"任何外贸工厂都成立"的加分项,不涉及具体品类。
      pool: [
        { type: 'faq', variant: 'accordion', props: { heading: 'Before You Order', items: [{ q: 'What is your minimum order quantity?', a: 'It depends on the product and whether tooling is involved. Tell us what you need and we quote the smallest run that still makes sense for you.' }, { q: 'Can you produce to our design?', a: 'Yes. Send a drawing, a tech pack or a sample and we work from it. Where something is not manufacturable as drawn we say so before quoting.' }, { q: 'How do samples work?', a: 'We make a sample for your approval before bulk. Once you sign off, that sample is the standard the run is inspected against.' }] } },
        { type: 'features', variant: 'grid-3', props: { heading: 'How We Work', items: [{ title: 'Quote on spec', desc: 'Priced against what you actually asked for, with any assumptions stated.' }, { title: 'Sample first', desc: 'Approved sample becomes the production standard.' }, { title: 'Inspection', desc: 'Report before shipment, not after arrival.' }] } },
        { type: 'imageText', variant: 'image-left', props: { heading: 'Second-source without starting over', body: 'Send the specification you already use with your current supplier. We quote against the same spec so the comparison is like for like.' } },
        { type: 'steps', variant: 'vertical', props: { heading: 'Shipping & Terms', items: [{ title: 'Incoterms', desc: 'FOB, CIF or DDP as you prefer' }, { title: 'Documents', desc: 'Prepared for your customs clearance' }, { title: 'Tracking', desc: 'Shared once the shipment is booked' }] } },
      ],
      poolPick: 2,
    },
    { title: 'Solutions', slug: 'solutions', blocks: [
      { type: 'hero', variant: 'minimal', props: { heading: 'Solutions by Industry', subheading: 'From apparel to accessories — tailored production for your category.' } },
      { type: 'features', variant: 'grid-3', props: { heading: 'Capabilities', items: [{ title: 'Custom OEM', desc: 'Your design, our production line.' }, { title: 'In-Stock', desc: 'Ready inventory for fast reorder.' }, { title: 'Compliance', desc: 'Certifications & QC reports.' }] } },
    ] },
    { title: 'About', slug: 'about', blocks: [
      { type: 'hero', variant: 'minimal', props: { heading: 'About Us', subheading: 'A manufacturer built for overseas buyers.' } },
      { type: 'imageText', variant: 'image-right', props: { heading: 'Factory-direct, buyer-first', body: 'OEM/ODM production, in-house QC, and a sales team that answers in your language and time zone.', image: '' } },
    ] },
    { title: 'Contact', slug: 'contact', blocks: [
      { type: 'hero', variant: 'minimal', props: { heading: 'Contact / Inquiry', subheading: 'Send your inquiry and a dedicated rep will follow up.' } },
      { type: 'contactForm', variant: 'default', props: { heading: 'Tell us what you need', formSlug: 'contact' } },
    ] },
  ],
};

// ③ 博客 · 作品集
const BLOG: Blueprint = {
  key: 'blog-editorial',
  label: '博客 · 作品集',
  fit: '博客 / 内容 / 媒体 / 作品集,以文章和案例为主',
  fitKeywords: ['博客', '资讯', '媒体', '杂志', '作品集', '创作', '自媒体', 'blog', 'portfolio', 'writer', 'magazine', 'journal'],
  modules: ['blog', 'portfolio', 'pages', 'forms'],
  defaultSkin: 'mono-ink',
  header: [
    { label: 'Home', url: '/site' },
    { label: 'Writing', url: '/site/blog' },
    { label: 'Work', url: '/site/pages/work' },
    { label: 'About', url: '/site/pages/about' },
    { label: 'Contact', url: '/site/pages/contact' },
  ],
  footer: [
    { label: 'Writing', url: '/site/blog' },
    { label: 'Work', url: '/site/pages/work' },
    { label: 'About', url: '/site/pages/about' },
  ],
  landingSlug: 'home',
  pages: [
    { title: 'Home', slug: 'home', blocks: [
      { type: 'hero', variant: 'minimal', props: { heading: 'Words & Work', subheading: 'Essays, notes, and selected projects.' } },
      { type: 'blogList', variant: 'magazine', props: { heading: 'Latest Writing', limit: 6 } },
      { type: 'gallery', variant: 'masonry', props: { heading: 'Selected Work', images: [{ url: '' }, { url: '' }, { url: '' }, { url: '' }, { url: '' }, { url: '' }] } },
      { type: 'cta', variant: 'inline', props: { heading: 'Subscribe', body: 'New essays in your inbox.', buttonLabel: 'Subscribe', buttonUrl: '/site/pages/contact' } },
    ] },
    { title: 'Work', slug: 'work', blocks: [
      { type: 'hero', variant: 'minimal', props: { heading: 'Work', subheading: 'A selection of projects.' } },
      { type: 'gallery', variant: 'masonry', props: { images: [{ url: '' }, { url: '' }, { url: '' }, { url: '' }] } },
      { type: 'imageText', variant: 'image-left', props: { heading: 'Case: Brand Refresh', body: 'A short write-up of the project, goals, and outcome.', image: '' } },
    ] },
    { title: 'About', slug: 'about', blocks: [
      { type: 'hero', variant: 'minimal', props: { heading: 'About', subheading: 'Writer & maker.' } },
      { type: 'richText', props: { markdown: '## Hi\n\nI write about craft and ship small projects.' } },
    ] },
    { title: 'Contact', slug: 'contact', blocks: [
      { type: 'hero', variant: 'minimal', props: { heading: 'Say hello' } },
      { type: 'contactForm', variant: 'default', props: { heading: 'Get in touch', formSlug: 'contact' } },
    ] },
  ],
};

// ④ 企业官网
const CORP: Blueprint = {
  key: 'corp-clean',
  label: '企业官网',
  fit: '咨询 / 服务 / 机构官网,重品牌介绍不重产品目录',
  fitKeywords: ['咨询', '服务', '代理', '事务所', '机构', 'consult', 'agency', 'service', 'studio', 'firm'],
  modules: ['pages', 'blog', 'forms'],
  defaultSkin: 'corp-calm',
  header: [
    { label: 'Home', url: '/site' },
    { label: 'Services', url: '/site/pages/services' },
    { label: 'Cases', url: '/site/pages/cases' },
    { label: 'News', url: '/site/blog' },
    { label: 'About', url: '/site/pages/about' },
    { label: 'Contact', url: '/site/pages/contact' },
  ],
  footer: [
    { label: 'Services', url: '/site/pages/services' },
    { label: 'Cases', url: '/site/pages/cases' },
    { label: 'News', url: '/site/blog' },
    { label: 'Contact', url: '/site/pages/contact' },
  ],
  landingSlug: 'home',
  pages: [
    { title: 'Home', slug: 'home', blocks: [
      { type: 'hero', variant: 'centered', props: { heading: 'Reliable Solutions for Growing Businesses', subheading: 'Consulting, delivery, and support — trusted by teams worldwide.', ctaLabel: 'Talk to Us', ctaUrl: '/site/pages/contact' } },
      { type: 'features', variant: 'grid-3', props: { heading: 'What We Do', items: [{ title: 'Consulting', desc: 'Strategy & roadmap.' }, { title: 'Delivery', desc: 'Build & ship.' }, { title: 'Support', desc: 'Ongoing care.' }] } },
      // 数字位留空占位(—),等客户填真实数据。原来写死 200+ 客户 / 15 年,
      // 是替客户编的。留空看着是"待填",填了假数是"在撒谎",前者代价小得多。
      { type: 'stats', variant: 'boxed', props: { heading: 'By the Numbers', items: [{ value: '—', label: 'Clients served' }, { value: '—', label: 'Years in business' }, { value: '—', label: 'Team size' }] } },
      { type: 'imageText', variant: 'image-right', props: { heading: 'About Our Company', body: 'We partner with organizations to deliver measurable outcomes.', image: '' } },
      { type: 'logoWall', variant: 'grid', props: { heading: 'Our Clients', logos: [{ image: '', name: 'Acme' }, { image: '', name: 'Globex' }, { image: '', name: 'Initech' }, { image: '', name: 'Umbrella' }] } },
      { type: 'steps', variant: 'vertical', props: { heading: 'How We Engage', items: [{ title: 'Discovery', desc: 'Understand goals.' }, { title: 'Proposal', desc: 'Scope & plan.' }, { title: 'Delivery', desc: 'Execute & iterate.' }] } },
      { type: 'cta', variant: 'boxed', props: { heading: "Let's work together", body: 'Reach out for a free consultation.', buttonLabel: 'Contact Us', buttonUrl: '/site/pages/contact' } },
    ] },
    { title: 'Services', slug: 'services', blocks: [
      { type: 'hero', variant: 'centered', props: { heading: 'Services', subheading: 'End-to-end capabilities for your business.' } },
      { type: 'features', variant: 'grid-3', props: { items: [{ title: 'Consulting', desc: '' }, { title: 'Delivery', desc: '' }, { title: 'Support', desc: '' }] } },
    ] },
    { title: 'Cases', slug: 'cases', blocks: [
      { type: 'hero', variant: 'centered', props: { heading: 'Case Studies' } },
      { type: 'gallery', variant: 'grid', props: { images: [{ url: '' }, { url: '' }, { url: '' }] } },
    ] },
    { title: 'About', slug: 'about', blocks: [
      { type: 'hero', variant: 'centered', props: { heading: 'About Us', subheading: 'Who we are.' } },
      { type: 'testimonials', variant: 'cards-3', props: { heading: 'What Clients Say', items: [{ quote: 'Great partner.', author: 'CEO, Acme' }, { quote: 'Delivered on time.', author: 'CTO, Globex' }] } },
    ] },
    { title: 'Contact', slug: 'contact', blocks: [
      { type: 'hero', variant: 'centered', props: { heading: 'Contact Us' } },
      { type: 'contactForm', variant: 'default', props: { heading: 'Send a message', formSlug: 'contact' } },
    ] },
  ],
};

// 核心 3 套(通用) + 11 套行业蓝图。
// 行业蓝图放单独文件:本文件是"蓝图这个东西长什么样"的定义,
// 行业库是"有哪些行业"的数据 —— 后者会一直加,不该把前者撑成一千行。
const baseBlueprints = [B2B, BLOG, CORP, ...INDUSTRY_BLUEPRINTS].map(withPresentation);
export const BLUEPRINTS: Blueprint[] = [...baseBlueprints, ...showcasePacks.map((pack): Blueprint => {
  const source = baseBlueprints.find(b => b.key === pack.source);
  if (!source) throw new Error(`Missing showcase source: ${pack.source}`);
  return { ...source, key: pack.key, label: pack.label, fit: pack.fit,
    header: pack.header, footer: pack.header, pages: pack.pages, landingSlug: 'home' };
})];

export function getBlueprint(key: string): Blueprint | undefined {
  return BLUEPRINTS.find((b) => b.key === key);
}
export function getSkin(id: string): Skin | undefined {
  return SKINS.find((s) => s.id === id);
}
