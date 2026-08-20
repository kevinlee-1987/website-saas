// 行业模板 v2 — 运行时数据(蓝图 + 皮肤),api 自包含(不依赖 prisma/theme-packs.ts,避免 build 越界)。
// 蓝图 = 业务结构(modules + nav + 默认页面编排);皮肤 = 设计语言(tokens + layout + variantFamily)。
// 页面区块 type/variant/props 落库前全部过 sanitizeBlocks 白名单。
import type { ModuleId, SkinId } from '../common/contract.types';

export interface BpNav { label: string; url: string }
export interface BpBlock { type: string; variant?: string; props: Record<string, unknown> }
export interface BpPage { title: string; slug: string; blocks: BpBlock[] }

export interface Blueprint {
  key: string;            // = Template.key
  label: string;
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
  tokens: { primary: string; bg: string };
  layout: { navLayout: 'left' | 'center' | 'split'; heroLayout: 'centered' | 'split' | 'fullbleed' | 'minimal' | 'card'; cardLayout: 'soft' | 'bordered' | 'sharp' };
  variantFamily: Record<string, string>;
}

const img = (s: string, w = 800, h = 600) => `https://picsum.photos/seed/${s}/${w}/${h}`;

// ---------- 皮肤库(6 套,完整设计语言) ----------
export const SKINS: Skin[] = [
  { id: 'pro-blue', label: '专业蓝(B2B)', tokens: { primary: '#2563EB', bg: '#F8FAFC' }, layout: { navLayout: 'split', heroLayout: 'split', cardLayout: 'bordered' }, variantFamily: { hero: 'split', features: 'stat-row', steps: 'horizontal', testimonials: 'logo-quote', productGrid: 'featured', cta: 'band', logoWall: 'row-grayscale' } },
  { id: 'mono-ink', label: '极简黑白(博客)', tokens: { primary: '#111111', bg: '#FFFFFF' }, layout: { navLayout: 'center', heroLayout: 'minimal', cardLayout: 'sharp' }, variantFamily: { hero: 'minimal', features: 'list-rows', gallery: 'masonry', blogList: 'magazine', cta: 'inline', testimonials: 'single-quote' } },
  { id: 'corp-calm', label: '沉稳企业(官网)', tokens: { primary: '#0F766E', bg: '#F7F9F9' }, layout: { navLayout: 'left', heroLayout: 'centered', cardLayout: 'soft' }, variantFamily: { hero: 'centered', features: 'grid-3', stats: 'boxed', steps: 'vertical', testimonials: 'cards-3', cta: 'boxed', logoWall: 'grid' } },
  { id: 'warm-trust', label: '暖色亲和', tokens: { primary: '#C2410C', bg: '#FFFBF5' }, layout: { navLayout: 'center', heroLayout: 'card', cardLayout: 'soft' }, variantFamily: { hero: 'card', features: 'grid-2', gallery: 'grid', testimonials: 'cards-3', cta: 'boxed' } },
  { id: 'tech-dark', label: '科技深色', tokens: { primary: '#6366F1', bg: '#0B0B0F' }, layout: { navLayout: 'center', heroLayout: 'fullbleed', cardLayout: 'bordered' }, variantFamily: { hero: 'fullbleed', features: 'grid-3', stats: 'row', pricing: 'columns-3', cta: 'split-image' } },
  { id: 'bold-studio', label: '大胆现代', tokens: { primary: '#DB2777', bg: '#FFFFFF' }, layout: { navLayout: 'split', heroLayout: 'fullbleed', cardLayout: 'soft' }, variantFamily: { hero: 'fullbleed', features: 'stat-row', gallery: 'bento', stats: 'boxed', cta: 'band' } },
];

// ---------- 3 套行业蓝图 ----------
// ① B2B 定制现货
const B2B: Blueprint = {
  key: 'b2b-classic',
  label: 'B2B 定制现货展示',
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
        { type: 'features', variant: 'stat-row', props: { heading: 'Why Buyers Choose Us', items: [{ title: '15+ yrs', desc: 'Manufacturing experience' }, { title: 'Low MOQ', desc: 'From 100 units' }, { title: 'OEM/ODM', desc: 'Full customization' }, { title: '99%', desc: 'On-time delivery' }] } },
        { type: 'steps', variant: 'horizontal', props: { heading: 'How It Works', items: [{ title: 'Send Inquiry', desc: 'Share specs & quantity' }, { title: 'Sampling', desc: 'Prototype & approve' }, { title: 'Production', desc: 'Bulk manufacturing' }, { title: 'Delivery', desc: 'Global shipping' }] } },
        { type: 'productGrid', variant: 'featured', props: { heading: 'Featured Products' } },
        { type: 'logoWall', variant: 'row-grayscale', props: { heading: 'Trusted By', logos: [{ image: img('b2b-l1', 240, 120), name: 'Client A' }, { image: img('b2b-l2', 240, 120), name: 'Client B' }, { image: img('b2b-l3', 240, 120), name: 'Client C' }, { image: img('b2b-l4', 240, 120), name: 'Client D' }] } },
        { type: 'cta', variant: 'band', props: { heading: 'Ready to source with confidence?', body: 'Tell us what you need — we reply within one business day.', buttonLabel: 'Get a Quote', buttonUrl: '/site/pages/contact' } },
      ],
    },
    { title: 'Solutions', slug: 'solutions', blocks: [
      { type: 'hero', variant: 'minimal', props: { heading: 'Solutions by Industry', subheading: 'From apparel to accessories — tailored production for your category.' } },
      { type: 'features', variant: 'grid-3', props: { heading: 'Capabilities', items: [{ title: 'Custom OEM', desc: 'Your design, our production line.' }, { title: 'In-Stock', desc: 'Ready inventory for fast reorder.' }, { title: 'Compliance', desc: 'Certifications & QC reports.' }] } },
    ] },
    { title: 'About', slug: 'about', blocks: [
      { type: 'hero', variant: 'minimal', props: { heading: 'About Us', subheading: 'A manufacturer built for overseas buyers.' } },
      { type: 'imageText', variant: 'image-right', props: { heading: 'Factory-direct, buyer-first', body: '15 years of OEM/ODM experience, in-house QC, and a sales team that speaks your language.', image: img('b2b-about') } },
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
      { type: 'gallery', variant: 'masonry', props: { heading: 'Selected Work', images: [{ url: img('blog-w1') }, { url: img('blog-w2') }, { url: img('blog-w3') }, { url: img('blog-w4') }, { url: img('blog-w5') }, { url: img('blog-w6') }] } },
      { type: 'cta', variant: 'inline', props: { heading: 'Subscribe', body: 'New essays in your inbox.', buttonLabel: 'Subscribe', buttonUrl: '/site/pages/contact' } },
    ] },
    { title: 'Work', slug: 'work', blocks: [
      { type: 'hero', variant: 'minimal', props: { heading: 'Work', subheading: 'A selection of projects.' } },
      { type: 'gallery', variant: 'masonry', props: { images: [{ url: img('blog-p1') }, { url: img('blog-p2') }, { url: img('blog-p3') }, { url: img('blog-p4') }] } },
      { type: 'imageText', variant: 'image-left', props: { heading: 'Case: Brand Refresh', body: 'A short write-up of the project, goals, and outcome.', image: img('blog-case') } },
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
      { type: 'stats', variant: 'boxed', props: { heading: 'By the Numbers', items: [{ value: '200+', label: 'Clients' }, { value: '15 yrs', label: 'In business' }, { value: '24/7', label: 'Support' }] } },
      { type: 'imageText', variant: 'image-right', props: { heading: 'About Our Company', body: 'We partner with organizations to deliver measurable outcomes.', image: img('corp-about') } },
      { type: 'logoWall', variant: 'grid', props: { heading: 'Our Clients', logos: [{ image: img('corp-l1', 240, 120), name: 'Acme' }, { image: img('corp-l2', 240, 120), name: 'Globex' }, { image: img('corp-l3', 240, 120), name: 'Initech' }, { image: img('corp-l4', 240, 120), name: 'Umbrella' }] } },
      { type: 'steps', variant: 'vertical', props: { heading: 'How We Engage', items: [{ title: 'Discovery', desc: 'Understand goals.' }, { title: 'Proposal', desc: 'Scope & plan.' }, { title: 'Delivery', desc: 'Execute & iterate.' }] } },
      { type: 'cta', variant: 'boxed', props: { heading: "Let's work together", body: 'Reach out for a free consultation.', buttonLabel: 'Contact Us', buttonUrl: '/site/pages/contact' } },
    ] },
    { title: 'Services', slug: 'services', blocks: [
      { type: 'hero', variant: 'centered', props: { heading: 'Services', subheading: 'End-to-end capabilities for your business.' } },
      { type: 'features', variant: 'grid-3', props: { items: [{ title: 'Consulting', desc: '' }, { title: 'Delivery', desc: '' }, { title: 'Support', desc: '' }] } },
    ] },
    { title: 'Cases', slug: 'cases', blocks: [
      { type: 'hero', variant: 'centered', props: { heading: 'Case Studies' } },
      { type: 'gallery', variant: 'grid', props: { images: [{ url: img('corp-c1') }, { url: img('corp-c2') }, { url: img('corp-c3') }] } },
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

export const BLUEPRINTS: Blueprint[] = [B2B, BLOG, CORP];

export function getBlueprint(key: string): Blueprint | undefined {
  return BLUEPRINTS.find((b) => b.key === key);
}
export function getSkin(id: string): Skin | undefined {
  return SKINS.find((s) => s.id === id);
}
