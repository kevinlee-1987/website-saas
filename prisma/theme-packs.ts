// prisma/theme-packs.ts
//
// ⚠️ 现状(2026-08 核对):**本文件当前没有任何代码引用**(全仓 grep 无 import)。
// 里面这份 SKINS 是 apps/api/src/theme/blueprints.data.ts 的过时副本 ——
// 真正生效的是后者。改这里不会有任何效果,而且会让下一个人以为"改了皮肤没生效"。
// 要么接回去用,要么删掉,别留着两份设计数据各说各话。
// ============================================================================
// 原创「主题内容套件」(Theme Packs) — 按热门品类预排好的整页区块 + 主题 token + 导航。
// ============================================================================
// 价值定位:你的 8 套 Template 已有配色/字体/布局,但「模板本身不带整页区块编排」。
// 本文件补的就是这块:每个品类一套开箱即用的页面区块组合,租户选了就有完整站可改。
//
// 全部为纯数据,复用:
//   - 已校验 token 词表(apps/web/src/lib/theme/tokens.ts + layout.ts):
//     primary/bg(hex)、fontHead/fontBody(jakarta|inter|sora|poppins|playfair|lora|archivo)、
//     typeScale(compact|normal|relaxed)、spacing(tight|cozy|roomy)、radius(0–28)、
//     navLayout(left|center|split)、heroLayout(centered|split|fullbleed|minimal|card)、
//     cardLayout(soft|bordered|sharp)
//   - 16 种区块(contracts/blocks.contract.ts)
// 零新组件、零改 schema。图片用 Lorem Picsum 免版权直链(seed 命名稳定)。
//
// ⚠️ 合规:这些是原创编排,版式参照通用品类约定,未复制任何具体商业 WordPress 主题的
//    设计表达或打包素材。请勿改成「照搬某款热门主题」。
//
// ⚠️ 首页边界:`/site` 根首页是写死组件(HomeClient.tsx),不吃区块。本文件的 landing
//    页渲染在 /site/pages/<slug>。若要让 landing 成为真正首页,需小改 HomeClient 渲染
//    指定页区块(组件改动,不在本纯数据范围,见文末)。
// ============================================================================

type BlockNode = { id: string; type: string; props: Record<string, unknown> };
type SeedPage = { title: string; slug: string; blocks: BlockNode[] };
type NavItem = { label: string; url: string };

// 行业模板 v2:模块枚举 + 皮肤 id(本地镜像 contracts/theme.contract.ts,保持本文件纯数据可独立 tsx 运行)。
type ModuleId =
  | 'products' | 'quote' | 'priceTier' | 'customerGroup'
  | 'blog' | 'portfolio' | 'pages' | 'forms';
type SkinId = 'pro-blue' | 'mono-ink' | 'corp-calm' | 'warm-trust' | 'tech-dark' | 'bold-studio';

export interface ThemePack {
  id: string;
  label: string;
  templateKey: string;                 // 复用现有 Template.key
  tokens: Record<string, string | number>;
  headerNav: NavItem[];
  footerNav: NavItem[];
  pages: SeedPage[];
  landingSlug: string;                 // 本套的展示落地页 slug(可选作首页,见文末)
  modules: ModuleId[];                 // v2:该行业蓝图开放的业务模块(门控后台 nav + 公开站点)
  defaultSkin: SkinId;                 // v2:推荐皮肤
}

// 风格皮肤库(完整设计语言):tokens(主色/背景)+ layout(nav/hero/card)+ variantFamily(各区块偏好变体)。
// 切皮肤 = 写 ThemeConfig tokens/layout + 按 variantFamily 重排现有默认页区块变体(不动文案)。
export interface Skin {
  id: SkinId;
  label: string;
  tokens: { primary: string; bg: string };
  layout: { navLayout: 'left' | 'center' | 'split'; heroLayout: 'centered' | 'split' | 'fullbleed' | 'minimal' | 'card'; cardLayout: 'soft' | 'bordered' | 'sharp' };
  variantFamily: Record<string, string>;   // blockType -> variantId(白名单外的由 sanitize 兜底)
}

export const SKINS: Skin[] = [
  {
    id: 'pro-blue', label: '专业蓝(B2B)',
    tokens: { primary: '#2563EB', bg: '#F8FAFC' },
    layout: { navLayout: 'split', heroLayout: 'split', cardLayout: 'bordered' },
    variantFamily: { hero: 'split', features: 'stat-row', steps: 'horizontal', testimonials: 'logo-quote', productGrid: 'featured', cta: 'band', logoWall: 'row-grayscale' },
  },
  {
    id: 'mono-ink', label: '极简黑白(博客)',
    tokens: { primary: '#111111', bg: '#FFFFFF' },
    layout: { navLayout: 'center', heroLayout: 'minimal', cardLayout: 'sharp' },
    variantFamily: { hero: 'minimal', features: 'list-rows', gallery: 'masonry', blogList: 'magazine', cta: 'inline', testimonials: 'single-quote' },
  },
  {
    id: 'corp-calm', label: '沉稳企业(官网)',
    tokens: { primary: '#0F766E', bg: '#F7F9F9' },
    layout: { navLayout: 'left', heroLayout: 'centered', cardLayout: 'soft' },
    variantFamily: { hero: 'centered', features: 'grid-3', stats: 'boxed', steps: 'vertical', testimonials: 'cards-3', cta: 'boxed', logoWall: 'grid' },
  },
  {
    id: 'warm-trust', label: '暖色亲和',
    tokens: { primary: '#C2410C', bg: '#FFFBF5' },
    layout: { navLayout: 'center', heroLayout: 'card', cardLayout: 'soft' },
    variantFamily: { hero: 'card', features: 'grid-2', gallery: 'grid', testimonials: 'cards-3', cta: 'boxed' },
  },
  {
    id: 'tech-dark', label: '科技深色',
    tokens: { primary: '#6366F1', bg: '#0B0B0F' },
    layout: { navLayout: 'center', heroLayout: 'fullbleed', cardLayout: 'bordered' },
    variantFamily: { hero: 'fullbleed', features: 'grid-3', stats: 'row', pricing: 'columns-3', cta: 'split-image', bento: 'default' },
  },
  {
    id: 'bold-studio', label: '大胆现代',
    tokens: { primary: '#DB2777', bg: '#FFFFFF' },
    layout: { navLayout: 'split', heroLayout: 'fullbleed', cardLayout: 'soft' },
    variantFamily: { hero: 'fullbleed', features: 'stat-row', gallery: 'bento', stats: 'boxed', cta: 'band' },
  },
];

const img = (seed: string, w = 800, h = 600) =>
  `https://picsum.photos/seed/${seed}/${w}/${h}`;

// ============================================================================
// 1) Forge — B2B 制造商 / 外贸供应商
//    气质:可信、专业、产品导向。配 b2b-classic 模板。
// ============================================================================
const FORGE: ThemePack = {
  id: 'forge-b2b',
  label: 'Forge · B2B 制造商',
  templateKey: 'b2b-classic',
  tokens: {
    primary: '#1D4ED8', bg: '#F8FAFC',
    fontHead: 'jakarta', fontBody: 'inter',
    typeScale: 'normal', spacing: 'cozy', radius: 10,
    navLayout: 'split', heroLayout: 'split', cardLayout: 'bordered',
  },
  headerNav: [
    { label: 'Home', url: '/site' },
    { label: 'Capabilities', url: '/site/pages/capabilities' },
    { label: 'Products', url: '/site/products' },
    { label: 'Blog', url: '/site/blog' },
    { label: 'Contact', url: '/site/pages/contact' },
  ],
  footerNav: [
    { label: 'Capabilities', url: '/site/pages/capabilities' },
    { label: 'Products', url: '/site/products' },
    { label: 'Blog', url: '/site/blog' },
    { label: 'Contact', url: '/site/pages/contact' },
  ],
  landingSlug: 'overview',
  modules: ['products', 'quote', 'priceTier', 'customerGroup', 'blog', 'portfolio', 'pages', 'forms'],
  defaultSkin: 'pro-blue',
  pages: [
    {
      title: 'Overview',
      slug: 'overview',
      blocks: [
        { id: 'fg-hero', type: 'hero', props: {
          heading: 'Your Factory-Direct Manufacturing Partner',
          subheading: 'From sampling to bulk production — consistent quality, transparent pricing, and on-time global delivery for brands and importers.',
          ctaLabel: 'Get a Quote', ctaUrl: '/site/pages/contact',
          bgImage: img('forge-hero', 1600, 700),
        } },
        { id: 'fg-logos', type: 'logoWall', props: {
          heading: 'Trusted by buyers in 30+ countries',
          logos: [
            { image: img('forge-l1', 240, 120), name: 'Client A' },
            { image: img('forge-l2', 240, 120), name: 'Client B' },
            { image: img('forge-l3', 240, 120), name: 'Client C' },
            { image: img('forge-l4', 240, 120), name: 'Client D' },
            { image: img('forge-l5', 240, 120), name: 'Client E' },
          ],
        } },
        { id: 'fg-feat', type: 'features', props: {
          heading: 'Why Buyers Choose Us',
          items: [
            { title: 'Global Delivery', desc: 'FOB / CIF / DDP fluency with long-term forwarder partners for one-stop sea, air & express.' },
            { title: 'Quality Assurance', desc: 'Three-stage inspection + support for third-party audits and BSCI / Sedex compliance.' },
            { title: 'Low-MOQ Customization', desc: 'Custom LOGO embroidery, screen printing & labels at low minimums so you can test the market.' },
            { title: 'Fast Sampling', desc: 'Samples in 3–7 working days; approved samples move straight to bulk to cut time to market.' },
          ],
        } },
        { id: 'fg-prod', type: 'productGrid', props: { heading: 'Featured Products', categorySlug: '', limit: 6 } },
        { id: 'fg-test', type: 'testimonials', props: {
          heading: 'What Our Clients Say',
          items: [
            { quote: 'Reliable lead times and the QC reports gave us total confidence to scale orders.', author: 'Procurement Lead', role: 'EU Homeware Brand', avatar: img('forge-a1', 96, 96) },
            { quote: 'Low MOQ let us validate three SKUs before committing to a full container.', author: 'Founder', role: 'US DTC Startup', avatar: img('forge-a2', 96, 96) },
          ],
        } },
        { id: 'fg-faq', type: 'faq', props: {
          heading: 'Buyer FAQ',
          items: [
            { q: 'What is your minimum order quantity (MOQ)?', a: 'MOQ varies by product, typically from 100 units. Contact us for the exact MOQ on the item you need.' },
            { q: 'What are your typical lead times?', a: 'Sampling 3–7 working days; bulk production 25–30 days depending on quantity and customization.' },
            { q: 'Which Incoterms do you support?', a: 'FOB, CIF, and DDP. We quote landed cost on request so there are no surprises.' },
          ],
        } },
        { id: 'fg-cta', type: 'cta', props: {
          heading: 'Ready to start your order?',
          body: 'Send us your specs or a reference sample and we will reply with a quote within 24 hours.',
          buttonLabel: 'Request a Quote', buttonUrl: '/site/pages/contact',
        } },
      ],
    },
    {
      title: 'Capabilities',
      slug: 'capabilities',
      blocks: [
        { id: 'fc-hero', type: 'hero', props: { heading: 'Manufacturing Capabilities', subheading: 'An in-house production base built for quality, scale, and customization.' } },
        { id: 'fc-feat', type: 'features', props: {
          heading: 'End-to-End In-House',
          items: [
            { title: 'Cutting & Sewing', desc: 'Automated cutting lines and skilled sewing teams for consistent output at scale.' },
            { title: 'Printing & Embroidery', desc: 'Screen print, heat transfer, and computerized embroidery for custom branding.' },
            { title: 'Quality Control', desc: 'Incoming, in-line, and full pre-shipment inspection to your standards.' },
          ],
        } },
        { id: 'fc-it', type: 'imageText', props: {
          image: img('forge-factory', 800, 600), imageSide: 'right',
          heading: 'A 12,000 m² Production Base',
          body: 'Founded in 2009, we run our own facility with complete cutting, sewing, printing, and QC lines — serving OEM/ODM customers across Europe, North America, and Asia with steady year-over-year growth.',
        } },
        { id: 'fc-gal', type: 'gallery', props: {
          images: [
            { url: img('forge-g1', 600, 600) }, { url: img('forge-g2', 600, 600) },
            { url: img('forge-g3', 600, 600) }, { url: img('forge-g4', 600, 600) },
          ],
        } },
        { id: 'fc-cta', type: 'cta', props: { heading: 'Want a factory tour or audit?', body: 'We welcome buyer visits and third-party audits.', buttonLabel: 'Contact Us', buttonUrl: '/site/pages/contact' } },
      ],
    },
  ],
};

// ============================================================================
// 2) Nova — SaaS / 科技落地页(深色)
//    气质:前沿、产品力、转化导向。配 tech-dark 模板。
// ============================================================================
const NOVA: ThemePack = {
  id: 'nova-saas',
  label: 'Nova · SaaS 落地页',
  templateKey: 'tech-dark',
  tokens: {
    primary: '#38BDF8', bg: '#0B0F19',
    fontHead: 'sora', fontBody: 'inter',
    typeScale: 'normal', spacing: 'roomy', radius: 14,
    navLayout: 'center', heroLayout: 'fullbleed', cardLayout: 'bordered',
  },
  headerNav: [
    { label: 'Home', url: '/site' },
    { label: 'Features', url: '/site/pages/launch' },
    { label: 'Pricing', url: '/site/pages/pricing' },
    { label: 'Blog', url: '/site/blog' },
    { label: 'Contact', url: '/site/pages/contact' },
  ],
  footerNav: [
    { label: 'Features', url: '/site/pages/launch' },
    { label: 'Pricing', url: '/site/pages/pricing' },
    { label: 'Blog', url: '/site/blog' },
    { label: 'Contact', url: '/site/pages/contact' },
  ],
  landingSlug: 'launch',
  modules: ['pages', 'blog', 'forms'],
  defaultSkin: 'tech-dark',
  pages: [
    {
      title: 'Launch',
      slug: 'launch',
      blocks: [
        { id: 'nv-hero', type: 'hero', props: {
          heading: 'Ship faster with one platform',
          subheading: 'Everything your team needs to build, launch, and scale — without stitching ten tools together.',
          ctaLabel: 'Start Free', ctaUrl: '/site/pages/pricing',
          bgImage: img('nova-hero', 1600, 800),
        } },
        { id: 'nv-logos', type: 'logoWall', props: {
          heading: 'Teams that build with us',
          logos: [
            { image: img('nova-l1', 240, 120), name: 'Acme' },
            { image: img('nova-l2', 240, 120), name: 'Globex' },
            { image: img('nova-l3', 240, 120), name: 'Initech' },
            { image: img('nova-l4', 240, 120), name: 'Umbrella' },
          ],
        } },
        { id: 'nv-feat', type: 'features', props: {
          heading: 'Built for momentum',
          items: [
            { title: 'Fast by default', desc: 'Edge-rendered and tuned so your product feels instant everywhere.' },
            { title: 'Made to integrate', desc: 'Clean APIs and webhooks that drop into the stack you already run.' },
            { title: 'Secure & compliant', desc: 'SSO, audit logs, and role-based access ready for the enterprise.' },
          ],
        } },
        { id: 'nv-it', type: 'imageText', props: {
          image: img('nova-screenshot', 900, 600), imageSide: 'left',
          heading: 'A workspace your team will actually use',
          body: 'A clean, fast dashboard that surfaces what matters and gets out of the way. Real-time collaboration, keyboard-first navigation, and dark mode out of the box.',
        } },
        { id: 'nv-test', type: 'testimonials', props: {
          heading: 'Loved by builders',
          items: [
            { quote: 'We replaced three tools and shipped our launch two weeks early.', author: 'Maya R.', role: 'VP Engineering', avatar: img('nova-a1', 96, 96) },
            { quote: 'The onboarding was so smooth our whole team was live in a day.', author: 'Daniel K.', role: 'Head of Product', avatar: img('nova-a2', 96, 96) },
          ],
        } },
        { id: 'nv-price', type: 'pricing', props: {
          heading: 'Simple, scalable pricing',
          plans: [
            { name: 'Starter', price: '$0', period: '/mo', features: 'Up to 3 projects\nCommunity support\nCore features', ctaLabel: 'Get Started', ctaUrl: '/site/pages/contact', highlighted: 'no' },
            { name: 'Pro', price: '$29', period: '/mo', features: 'Unlimited projects\nPriority support\nAdvanced analytics\nSSO', ctaLabel: 'Start Pro', ctaUrl: '/site/pages/contact', highlighted: 'yes' },
            { name: 'Enterprise', price: 'Custom', period: '', features: 'Dedicated support\nAudit logs\nSLA & onboarding', ctaLabel: 'Talk to Sales', ctaUrl: '/site/pages/contact', highlighted: 'no' },
          ],
        } },
        { id: 'nv-faq', type: 'faq', props: {
          heading: 'Questions, answered',
          items: [
            { q: 'Is there a free plan?', a: 'Yes — Starter is free forever for small teams and side projects.' },
            { q: 'Can I change plans later?', a: 'Anytime. Upgrades and downgrades are prorated automatically.' },
          ],
        } },
        { id: 'nv-cta', type: 'cta', props: { heading: 'Start building today', body: 'No credit card required.', buttonLabel: 'Create Account', buttonUrl: '/site/pages/pricing' } },
      ],
    },
    {
      title: 'Pricing',
      slug: 'pricing',
      blocks: [
        { id: 'np-hero', type: 'hero', props: { heading: 'Pricing that scales with you', subheading: 'Start free. Upgrade when you grow.' } },
        { id: 'np-price', type: 'pricing', props: {
          heading: 'Choose your plan',
          plans: [
            { name: 'Starter', price: '$0', period: '/mo', features: 'Up to 3 projects\nCommunity support', ctaLabel: 'Get Started', ctaUrl: '/site/pages/contact', highlighted: 'no' },
            { name: 'Pro', price: '$29', period: '/mo', features: 'Unlimited projects\nPriority support\nSSO', ctaLabel: 'Start Pro', ctaUrl: '/site/pages/contact', highlighted: 'yes' },
            { name: 'Enterprise', price: 'Custom', period: '', features: 'Dedicated support\nSLA', ctaLabel: 'Talk to Sales', ctaUrl: '/site/pages/contact', highlighted: 'no' },
          ],
        } },
        { id: 'np-faq', type: 'faq', props: { heading: 'Billing FAQ', items: [{ q: 'Do you offer annual billing?', a: 'Yes, with two months free versus monthly.' }] } },
      ],
    },
  ],
};

// ============================================================================
// 3) Quill — 博客 / 杂志 / 作品集(编辑风)
//    气质:内容为王、编辑感、留白。配 blog-editorial 模板。
// ============================================================================
const QUILL: ThemePack = {
  id: 'quill-editorial',
  label: 'Quill · 博客 / 作品集',
  templateKey: 'blog-editorial',
  tokens: {
    primary: '#111827', bg: '#FAFAFA',
    fontHead: 'playfair', fontBody: 'lora',
    typeScale: 'relaxed', spacing: 'roomy', radius: 4,
    navLayout: 'center', heroLayout: 'minimal', cardLayout: 'sharp',
  },
  headerNav: [
    { label: 'Home', url: '/site' },
    { label: 'Journal', url: '/site/blog' },
    { label: 'Work', url: '/site/pages/work' },
    { label: 'About', url: '/site/pages/about' },
    { label: 'Contact', url: '/site/pages/contact' },
  ],
  footerNav: [
    { label: 'Journal', url: '/site/blog' },
    { label: 'Work', url: '/site/pages/work' },
    { label: 'About', url: '/site/pages/about' },
  ],
  landingSlug: 'home-editorial',
  modules: ['blog', 'portfolio', 'pages', 'forms'],
  defaultSkin: 'mono-ink',
  pages: [
    {
      title: 'Home',
      slug: 'home-editorial',
      blocks: [
        { id: 'ql-hero', type: 'hero', props: {
          heading: 'Words, work, and the ideas in between',
          subheading: 'A journal on craft, design, and the things worth making slowly.',
          ctaLabel: 'Read the Journal', ctaUrl: '/site/blog',
        } },
        { id: 'ql-list', type: 'blogList', props: { heading: 'Latest Writing', limit: 6 } },
        { id: 'ql-feat', type: 'imageText', props: {
          image: img('quill-feature', 900, 600), imageSide: 'left',
          heading: 'Featured Essay',
          body: 'A longer-form piece on the discipline of doing fewer things, better. Read it in the journal, alongside notes, interviews, and the occasional experiment.',
        } },
        { id: 'ql-gal', type: 'gallery', props: {
          images: [
            { url: img('quill-w1', 600, 600) }, { url: img('quill-w2', 600, 600) },
            { url: img('quill-w3', 600, 600) }, { url: img('quill-w4', 600, 600) },
          ],
        } },
        { id: 'ql-cta', type: 'cta', props: { heading: 'Stay in the loop', body: 'New essays, roughly monthly. No noise.', buttonLabel: 'Get in Touch', buttonUrl: '/site/pages/contact' } },
      ],
    },
    {
      title: 'Work',
      slug: 'work',
      blocks: [
        { id: 'qw-hero', type: 'hero', props: { heading: 'Selected Work', subheading: 'A small portfolio of projects and collaborations.' } },
        { id: 'qw-gal', type: 'gallery', props: {
          images: [
            { url: img('quill-p1', 700, 500) }, { url: img('quill-p2', 700, 500) },
            { url: img('quill-p3', 700, 500) }, { url: img('quill-p4', 700, 500) },
            { url: img('quill-p5', 700, 500) }, { url: img('quill-p6', 700, 500) },
          ],
        } },
        { id: 'qw-rt', type: 'richText', props: { markdown: '## About this work\n\nEach project here started as a question. Reach out if you would like to collaborate or commission something new.' } },
        { id: 'qw-cta', type: 'cta', props: { heading: 'Have a project in mind?', body: '', buttonLabel: 'Contact Me', buttonUrl: '/site/pages/contact' } },
      ],
    },
  ],
};

export const THEME_PACKS: ThemePack[] = [FORGE, NOVA, QUILL];

// ============================================================================
// 落地辅助:把一套 pack 应用到某租户。纯数据写入,无 schema 改动。
//   - 建 ThemeConfig(该 pack 的 tokens)并设为 active
//   - upsert 每个区块页面(按 tenantId+slug)
//   - 更新 Site 的 templateId / activeThemeId / header+footer 导航
// ⚠️ Page 的唯一约束键名以你 schema 为准(可能是 @@unique([tenantId, slug]));
//    若名称不同,请把下面的 upsert where 改成你的复合键名。先回报 Commander 确认。
// ============================================================================
export async function applyThemePack(prisma: any, tenantId: string, packId: string) {
  const pack = THEME_PACKS.find((p) => p.id === packId);
  if (!pack) throw new Error(`unknown theme pack: ${packId}`);

  const template = await prisma.template.findUnique({ where: { key: pack.templateKey } });
  if (!template) throw new Error(`template not found: ${pack.templateKey}`);

  const theme = await prisma.themeConfig.create({
    data: {
      tenantId, name: pack.label, templateKey: pack.templateKey,
      tokens: pack.tokens, version: 1, isDefault: false,
    },
  });

  for (const page of pack.pages) {
    await prisma.page.upsert({
      where: { tenantId_slug: { tenantId, slug: page.slug } }, // ← 按你的复合唯一键调整
      update: { title: page.title, blocks: page.blocks, status: 'DRAFT' },
      create: { tenantId, title: page.title, slug: page.slug, status: 'DRAFT', blocks: page.blocks },
    });
  }

  await prisma.site.updateMany({
    where: { tenantId },
    data: {
      templateId: template.id,
      activeThemeId: theme.id,
      headerNav: pack.headerNav,
      footerNav: pack.footerNav,
    },
  });

  return { themeId: theme.id, pages: pack.pages.map((p) => p.slug), landingSlug: pack.landingSlug };
}
