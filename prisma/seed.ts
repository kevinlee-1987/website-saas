// prisma/seed.ts
// T0.3 种子数据。运行: npx prisma db seed
// 需在 package.json 配: "prisma": { "seed": "tsx prisma/seed.ts" }
// 依赖: npm i -D tsx ；npm i bcryptjs @prisma/client

import { PrismaClient, Prisma } from '@prisma/client';
// 直接读 contracts 源码(tsx 可编译 .ts):seed 在 CI 里先于 build:contracts 执行,
// 走 apps/api 那份再导出会去找尚不存在的 contracts/dist。
import { entitlementSnapshot } from '../contracts/plans';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const LEGACY_DEMO_IMAGE_MAP: Record<string, string> = {
  'https://picsum.photos/seed/sb-about-hero/1600/700': '/showcase/seed-apparel-hero.webp',
  'https://picsum.photos/seed/sb-about-factory/800/600': '/showcase/seed-oem-guide.webp',
  'https://picsum.photos/seed/sb-about-g1/600/600': '/showcase/seed-apparel-hero.webp',
  'https://picsum.photos/seed/sb-about-g2/600/600': '/showcase/seed-oem-guide.webp',
  'https://picsum.photos/seed/sb-about-g3/600/600': '/showcase/bags-studio.webp',
  'https://picsum.photos/seed/sb-about-g4/600/600': '/showcase/packaging-material.webp',
  'https://picsum.photos/seed/sb-contact-hero/1600/700': '/showcase/seed-oem-guide.webp',
  'https://picsum.photos/seed/home-hero/1600/800': '/showcase/seed-apparel-hero.webp',
  'https://picsum.photos/seed/home-slide-1/1600/700': '/showcase/seed-apparel-hero.webp',
  'https://picsum.photos/seed/home-slide-2/1600/700': '/showcase/seed-oem-guide.webp',
  'https://picsum.photos/seed/home-slide-3/1600/700': '/showcase/bags-studio.webp',
  'https://picsum.photos/seed/hoodie-1/800/800': '/showcase/seed-hoodie-black.webp',
  'https://picsum.photos/seed/hoodie-2/800/800': '/showcase/seed-hoodie-navy.webp',
  'https://picsum.photos/seed/hoodie-blk/800/800': '/showcase/seed-hoodie-black.webp',
  'https://picsum.photos/seed/hoodie-nvy/800/800': '/showcase/seed-hoodie-navy.webp',
  'https://picsum.photos/seed/tote-1/800/800': '/showcase/seed-canvas-tote.webp',
  'https://picsum.photos/seed/tote-2/800/800': '/showcase/seed-canvas-tote.webp',
  'https://picsum.photos/seed/sb-case-nordic/1200/900': '/showcase/bags-studio.webp',
  'https://picsum.photos/seed/sb-case-packaging/1200/900': '/showcase/packaging-box.webp',
  'https://picsum.photos/seed/sb-case-industrial/1200/900': '/showcase/machinery-system.webp',
};

function rewriteLegacyDemoImages(value: unknown): unknown {
  if (typeof value === 'string') return LEGACY_DEMO_IMAGE_MAP[value] ?? value;
  if (Array.isArray(value)) return value.map(rewriteLegacyDemoImages);
  if (!value || typeof value !== 'object') return value;

  const source = value as Record<string, unknown>;
  const output: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(source)) {
    // Random portraits and fake client logos must not survive as endorsements.
    if (key === 'avatar' && typeof item === 'string' && item.includes('picsum.photos/seed/')) continue;
    if (
      key === 'logos' &&
      Array.isArray(item) &&
      item.every((logo) => {
        const image = logo && typeof logo === 'object' ? (logo as Record<string, unknown>).image : undefined;
        return typeof image === 'string' && image.includes('picsum.photos/seed/');
      })
    ) {
      output[key] = [];
      continue;
    }
    output[key] = rewriteLegacyDemoImages(item);
  }
  return output;
}

async function refreshExistingDemoImages(tenantId: string): Promise<number> {
  let updated = 0;
  const changed = (before: unknown, after: unknown) => JSON.stringify(before) !== JSON.stringify(after);
  const asInput = (value: unknown) => value as Prisma.InputJsonValue;

  const pages = await prisma.page.findMany({ where: { tenantId }, select: { id: true, blocks: true, publishedSnapshot: true } });
  for (const page of pages) {
    const blocks = rewriteLegacyDemoImages(page.blocks);
    const publishedSnapshot = rewriteLegacyDemoImages(page.publishedSnapshot);
    if (!changed(page.blocks, blocks) && !changed(page.publishedSnapshot, publishedSnapshot)) continue;
    await prisma.page.update({ where: { id: page.id }, data: {
      ...(page.blocks !== null ? { blocks: asInput(blocks) } : {}),
      ...(page.publishedSnapshot !== null ? { publishedSnapshot: asInput(publishedSnapshot) } : {}),
    } });
    updated++;
  }

  const products = await prisma.product.findMany({ where: { tenantId }, select: { id: true, images: true, publishedSnapshot: true } });
  for (const product of products) {
    const images = rewriteLegacyDemoImages(product.images);
    const publishedSnapshot = rewriteLegacyDemoImages(product.publishedSnapshot);
    if (!changed(product.images, images) && !changed(product.publishedSnapshot, publishedSnapshot)) continue;
    await prisma.product.update({ where: { id: product.id }, data: {
      ...(product.images !== null ? { images: asInput(images) } : {}),
      ...(product.publishedSnapshot !== null ? { publishedSnapshot: asInput(publishedSnapshot) } : {}),
    } });
    updated++;
  }

  const variants = await prisma.productVariant.findMany({ where: { product: { tenantId } }, select: { id: true, image: true } });
  for (const variant of variants) {
    const image = rewriteLegacyDemoImages(variant.image);
    if (image === variant.image) continue;
    await prisma.productVariant.update({ where: { id: variant.id }, data: { image: image as string } });
    updated++;
  }

  const posts = await prisma.post.findMany({ where: { tenantId }, select: { id: true, slug: true, coverImage: true, publishedSnapshot: true } });
  for (const post of posts) {
    const coverImage = post.slug === 'low-moq-oem-china'
      ? '/showcase/seed-oem-guide.webp'
      : rewriteLegacyDemoImages(post.coverImage) as string | null;
    const publishedSnapshot = rewriteLegacyDemoImages(post.publishedSnapshot);
    if (post.coverImage === coverImage && !changed(post.publishedSnapshot, publishedSnapshot)) continue;
    await prisma.post.update({ where: { id: post.id }, data: {
      coverImage,
      ...(post.publishedSnapshot !== null ? { publishedSnapshot: asInput(publishedSnapshot) } : {}),
    } });
    updated++;
  }

  const portfolio = await prisma.portfolioItem.findMany({ where: { tenantId }, select: { id: true, coverImage: true, images: true, publishedSnapshot: true } });
  for (const item of portfolio) {
    const coverImage = rewriteLegacyDemoImages(item.coverImage) as string | null;
    const images = rewriteLegacyDemoImages(item.images);
    const publishedSnapshot = rewriteLegacyDemoImages(item.publishedSnapshot);
    if (item.coverImage === coverImage && !changed(item.images, images) && !changed(item.publishedSnapshot, publishedSnapshot)) continue;
    await prisma.portfolioItem.update({ where: { id: item.id }, data: {
      coverImage,
      ...(item.images !== null ? { images: asInput(images) } : {}),
      ...(item.publishedSnapshot !== null ? { publishedSnapshot: asInput(publishedSnapshot) } : {}),
    } });
    updated++;
  }

  return updated;
}

async function main() {
  const hash = (p: string) => bcrypt.hashSync(p, 10);

  // 1) 平台超管
  // 安全:最高权限账号口令不允许静默弱默认。生产 seed 必须显式提供 PLATFORM_ADMIN_PASSWORD
  //（与 JWT_SECRET 的 fail-fast 标准一致);仅本地非生产允许回退到固定开发口令以便联调。
  const adminPassword = process.env.PLATFORM_ADMIN_PASSWORD;
  if (!adminPassword && process.env.NODE_ENV === 'production') {
    throw new Error(
      'PLATFORM_ADMIN_PASSWORD 未设置:生产环境 seed 拒绝使用弱默认口令创建超管账号',
    );
  }
  await prisma.platformAdmin.upsert({
    where: { email: process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com' },
    update: {},
    create: {
      email: process.env.PLATFORM_ADMIN_EMAIL ?? 'admin@yourdomain.com',
      password: hash(adminPassword ?? 'dev-only-change-me'),
      name: 'Platform Admin',
      role: 'SUPER_ADMIN',
    },
  });

  // 2) 两个平台级模板蓝本
  // 6 套各有代表配色的平台模板(画廊预览取 schemaJson.colors 的 primary/bg 默认值)。
  // 注意:b2b-classic 必须保持在数组首位 —— 下方 demo 站点 templateId 关联 createdTemplates[0]。
  const templates = [
    {
      key: 'b2b-classic',
      name: 'B2B 专业蓝',
      category: 'b2b',
      schemaJson: {
        colors: [
          { key: 'primary', label: '主色', default: '#2563EB' },   // 专业 B2B 蓝
          { key: 'bg', label: '背景', default: '#F8FAFC' },          // 浅底
        ],
        fonts: [{ key: 'body', label: '正文字体', options: ['Plus Jakarta Sans', 'Inter'] }],
        radius: [{ key: 'card', label: '卡片圆角', default: 12 }],
        assets: [{ key: 'logo', label: 'Logo', type: 'image' }],
        layout: { nav: 'split', hero: 'centered', card: 'soft' },
      },
      isPublished: true,
    },
    {
      key: 'shop-modern',
      name: 'Shop 现代电商',
      category: 'dtc',
      schemaJson: {
        colors: [
          { key: 'primary', label: '主色', default: '#2A4FDD' },   // Cobalt
          { key: 'bg', label: '背景', default: '#FFFFFF' },
          { key: 'accent', label: '强调色', default: '#22D3EE' },
        ],
        fonts: [{ key: 'body', label: '正文字体', options: ['Poppins', 'Inter'] }],
        radius: [{ key: 'card', label: '卡片圆角', default: 16 }],
        assets: [{ key: 'banner', label: '首页 Banner', type: 'image' }],
        layout: { nav: 'center', hero: 'split', card: 'soft' },
      },
      isPublished: true,
    },
    {
      key: 'mono-editorial',
      name: '极简黑白',
      category: 'corporate',
      schemaJson: {
        colors: [
          { key: 'primary', label: '主色', default: '#111111' },
          { key: 'bg', label: '背景', default: '#FAFAFA' },
        ],
        fonts: [{ key: 'body', label: '正文字体', options: ['Playfair Display', 'Inter'] }],
        radius: [{ key: 'card', label: '卡片圆角', default: 4 }],
        assets: [{ key: 'logo', label: 'Logo', type: 'image' }],
        layout: { nav: 'left', hero: 'minimal', card: 'sharp' },
      },
      isPublished: true,
    },
    {
      key: 'warm-trust',
      name: '暖色信任',
      category: 'b2b',
      schemaJson: {
        colors: [
          { key: 'primary', label: '主色', default: '#C2613F' },   // 陶土橙
          { key: 'bg', label: '背景', default: '#F5EFE6' },          // sand
        ],
        fonts: [{ key: 'body', label: '正文字体', options: ['Poppins', 'Lora'] }],
        radius: [{ key: 'card', label: '卡片圆角', default: 20 }],
        assets: [{ key: 'logo', label: 'Logo', type: 'image' }],
        layout: { nav: 'center', hero: 'centered', card: 'soft' },
      },
      isPublished: true,
    },
    {
      key: 'tech-dark',
      name: '科技深色',
      category: 'landing',
      schemaJson: {
        colors: [
          { key: 'primary', label: '主色', default: '#38BDF8' },   // 电光蓝
          { key: 'bg', label: '背景', default: '#0B0F19' },          // 深底
        ],
        fonts: [{ key: 'body', label: '正文字体', options: ['Sora', 'Inter'] }],
        radius: [{ key: 'card', label: '卡片圆角', default: 14 }],
        assets: [{ key: 'logo', label: 'Logo', type: 'image' }],
        layout: { nav: 'split', hero: 'fullbleed', card: 'bordered' },
      },
      isPublished: true,
    },
    {
      key: 'bold-studio',
      name: '大胆个性',
      category: 'dtc',
      schemaJson: {
        colors: [
          { key: 'primary', label: '主色', default: '#FACC15' },   // 明黄
          { key: 'bg', label: '背景', default: '#FFFFFF' },
        ],
        fonts: [{ key: 'body', label: '正文字体', options: ['Archivo', 'Inter'] }],
        radius: [{ key: 'card', label: '卡片圆角', default: 2 }],
        assets: [{ key: 'logo', label: 'Logo', type: 'image' }],
        layout: { nav: 'left', hero: 'split', card: 'sharp' },
      },
      isPublished: true,
    },
    {
      key: 'blog-editorial',
      name: '博客编辑风',
      category: 'blog',
      schemaJson: {
        colors: [
          { key: 'primary', label: '主色', default: '#0EA5E9' },   // 天蓝
          { key: 'bg', label: '背景', default: '#FFFFFF' },
        ],
        fonts: [{ key: 'body', label: '正文字体', options: ['Lora', 'Inter'] }],
        radius: [{ key: 'card', label: '卡片圆角', default: 10 }],
        assets: [{ key: 'logo', label: 'Logo', type: 'image' }],
        layout: { nav: 'center', hero: 'minimal', card: 'bordered' },
      },
      isPublished: true,
    },
    {
      key: 'corp-clean',
      name: '官网沉稳',
      category: 'corporate',
      schemaJson: {
        colors: [
          { key: 'primary', label: '主色', default: '#1E3A5F' },   // 深蓝灰
          { key: 'bg', label: '背景', default: '#F7F9FC' },
        ],
        fonts: [{ key: 'body', label: '正文字体', options: ['Plus Jakarta Sans', 'Inter'] }],
        radius: [{ key: 'card', label: '卡片圆角', default: 8 }],
        assets: [{ key: 'logo', label: 'Logo', type: 'image' }],
        layout: { nav: 'split', hero: 'centered', card: 'bordered' },
      },
      isPublished: true,
    },
  ];

  const createdTemplates = [];
  for (const t of templates) {
    const tpl = await prisma.template.upsert({
      where: { key: t.key },
      update: {},
      create: t as any,
    });
    createdTemplates.push(tpl);
  }

  // ---- 生产守卫:到此为止 ----
  //
  // 下面全是 **demo 示范站**的内容,其 OWNER 是固定口令的 owner@demo.com / demo1234。
  // 这个口令写死在源码里、也印在 seed 的输出里 —— 一旦进了生产库,就是一个人尽皆知的
  // 弱口令后门账号(而且它是某个租户的 OWNER,能改站点、看该租户的买家 PII)。
  //
  // 但「生产干脆别跑 seed」不成立:上面第 2 步的**模板蓝本是新租户开通的前置依赖**,
  // 没有它就没有模板可选、templateId 关联不上。所以正确做法是 seed 分层 ——
  // 生产只灌平台级数据(超管 + 模板),示范站内容只在非生产环境建。
  //
  // 真要在生产给客户看演示,应当正常开通一个租户并设强口令,而不是复用 demo 账号。
  if (process.env.NODE_ENV === 'production') {
    console.log(
      '✅ Seed done (production): 1 platform admin, 8 templates.\n' +
        '   已跳过 demo 示范站(含固定口令账号 owner@demo.com)—— 生产库不种弱口令后门。',
    );
    return;
  }

  // 3) 示例租户 + OWNER 用户 + 默认站点 + 默认主题
  const owner = await prisma.user.upsert({
    where: { email: 'owner@demo.com' },
    update: {},
    create: { email: 'owner@demo.com', password: hash('demo1234'), name: 'Demo Owner' },
  });

  // 老库守卫:demo 租户已存在时,后面的裸 create 会撞唯一约束/造重复数据。
  // 保留现有内容，只做幂等的主题与旧图片素材升级。
  const demoExisted = await prisma.tenant.findUnique({ where: { slug: 'demo' } });
  if (demoExisted) {
    await prisma.themeConfig.updateMany({
      where: { tenantId: demoExisted.id, isDefault: true },
      data: { tokens: { primary: '#2A4FDD', bg: '#0F172A' } },
    });
    const refreshed = await refreshExistingDemoImages(demoExisted.id);
    console.log(`demo 租户已存在:刷新默认主题与 ${refreshed} 条图片记录,跳过内容重建`);
    return;
  }

  const tenant = await prisma.tenant.upsert({
    where: { slug: 'demo' },
    update: {},
    create: {
      slug: 'demo',
      name: 'Demo Company',
      status: 'ACTIVE',
      plan: 'pro',
      aiCredits: 2000, // 预充 AI 额度,开箱即可试用 AI 功能
      memberships: { create: { userId: owner.id, role: 'OWNER' } },
    },
  });

  // 订阅与权益。**没有这一步,demo 虽然写着 plan:'pro' 却按 free 限额跑** ——
  // 权益读的是 Subscription 而不是 Tenant.plan,两者是分开的。
  // 以前没暴露是因为 demo 被历次 e2e 升过级;一旦重置 demo(或在干净库上部署),
  // 邀请成员立刻 402、绑域名也绑不上,而 tenant.plan 明明写着 pro。
  // 限额从 PLAN_CATALOG 取,不在这里手抄一份。
  await prisma.subscription.create({
    data: {
      tenantId: tenant.id,
      planKey: 'pro',
      status: 'ACTIVE',
      entitlements: entitlementSnapshot('pro') as unknown as Prisma.InputJsonValue,
    },
  });

  const theme = await prisma.themeConfig.create({
    data: {
      tenantId: tenant.id,
      name: 'Default Theme',
      templateKey: 'b2b-classic',
      tokens: { primary: '#2A4FDD', bg: '#0F172A' },
      version: 1,
      isDefault: true,
    },
  });

  await prisma.site.create({
    data: {
      tenantId: tenant.id,
      name: 'Demo Site',
      templateId: createdTemplates[0].id,
      activeThemeId: theme.id,
      // demo 示范站显式锁定英文,作为全英文 B2B 外贸展示站,不受默认语言变化的影响。
      defaultLocale: 'en',
      locales: ['en'],
      // 导航范本:头部 5 项 / 底部 5 项(含隐私政策),作为标准示范站的信息架构。
      // 导航里必须有案例:模块开着、库里也有内容,漏在导航外等于白做。
      // (询价 CTA 不在这里 —— 它由 SiteShell 常驻渲染,不受这份配置影响。)
      //
      // Contact 指向内置的 /site/contact 而不是 /site/pages/contact:
      // 内置路由每个租户都有、不依赖运营有没有建那个页面,是唯一保证存在的询价入口。
      // 示范用的 pages/contact 仍然留着(它演示 contactForm 区块),只是不再进导航 ——
      // 同一个站上两个联系页会分散链接权重,也让访客不知道该填哪个。
      headerNav: [
        { label: 'Home', url: '/site' },
        { label: 'About Us', url: '/site/pages/about' },
        { label: 'Products', url: '/site/products' },
        { label: 'Projects', url: '/site/portfolio' },
        { label: 'Blog', url: '/site/blog' },
        { label: 'Contact', url: '/site/contact' },
      ],
      footerNav: [
        { label: 'About Us', url: '/site/pages/about' },
        { label: 'Products', url: '/site/products' },
        { label: 'Projects', url: '/site/portfolio' },
        { label: 'Blog', url: '/site/blog' },
        { label: 'Contact', url: '/site/contact' },
        { label: 'Privacy Policy', url: '/site/pages/privacy' },
      ],
    },
  });

  // 4.0) 联系表单(供 contact 页的 contactForm 区块引用)
  await prisma.form.create({
    data: {
      tenantId: tenant.id,
      name: 'Contact Us',
      slug: 'contact',
      fields: [
        { key: 'name', label: 'Name', type: 'text', required: true },
        { key: 'email', label: 'Email', type: 'email', required: true },
        { key: 'company', label: 'Company', type: 'text', required: false },
        { key: 'message', label: 'Message', type: 'textarea', required: false },
      ],
    },
  });

  // 4.1) 示范站标准页面(关于 / 联系 / 隐私),均已发布并带区块。
  // 图片统一使用应用自带素材，避免演示站依赖随机外链。
  await prisma.page.create({
    data: {
      tenantId: tenant.id,
      title: 'About Us',
      slug: 'about',
      status: 'PUBLISHED',
      publishedAt: new Date(),
      content: 'We are a factory-direct supplier specializing in cross-border B2B manufacturing and export.',
      blocks: [
        {
          id: 'about-hero',
          type: 'hero',
          props: {
            heading: 'Fifteen Years of China Manufacturing Global Buyers Trust',
            subheading: 'From sampling to bulk production, we serve global brands and buyers with consistent quality, transparent pricing, and on-time delivery.',
            ctaLabel: 'Get a Quote',
            ctaUrl: '/site/contact',
            bgImage: '/showcase/seed-apparel-hero.webp',
          },
        },
        {
          id: 'about-intro',
          type: 'imageText',
          props: {
            image: '/showcase/seed-oem-guide.webp',
            heading: 'A Factory Built on Quality',
            body: 'Founded in 2009, we operate our own production base of over 12,000 square meters, with complete cutting, sewing, printing/embroidery, and quality-control lines. We have long provided OEM/ODM services to customers across Europe, North America, Japan, Korea, and Southeast Asia, with steady year-over-year growth in export volume.\n\nWe believe lasting business is built on dependable delivery—every shipment is inspected and released to the customer\'s standards, and every conversation is backed by data and samples.',
            imageSide: 'right',
          },
        },
        {
          id: 'about-features',
          type: 'features',
          props: {
            heading: 'Why Choose Us',
            items: [
              { title: 'Global Delivery', desc: 'Well-versed in FOB/CIF/DDP and other Incoterms, with long-term forwarder partnerships for one-stop sea, air, and express shipping.' },
              { title: 'Quality Assurance', desc: 'Three-stage inspection covering incoming materials, in-line checks, and full pre-shipment inspection, with support for third-party audits and BSCI/Sedex compliance.' },
              { title: 'Low-MOQ Customization', desc: 'Low minimum order quantities with custom LOGO embroidery, screen printing, heat-transfer labels, and more, so you can test the market fast.' },
              { title: 'Fast Sampling', desc: 'A dedicated sampling team delivers samples in 3-7 working days; once approved, bulk production starts right away to shorten your time to market.' },
            ],
          },
        },
        {
          id: 'about-gallery',
          type: 'gallery',
          props: {
            images: [
              { url: '/showcase/seed-apparel-hero.webp' },
              { url: '/showcase/seed-oem-guide.webp' },
              { url: '/showcase/bags-studio.webp' },
              { url: '/showcase/packaging-material.webp' },
            ],
          },
        },
        {
          id: 'about-team',
          type: 'team',
          props: {
            heading: 'Meet the Team',
            members: [
              { name: 'Emma Zhang', role: 'Sales Director', bio: '10+ years in foreign-trade apparel.' },
              { name: 'David Wu', role: 'Production Manager', bio: 'Runs cut-make-trim and QC.' },
              { name: 'Lily Chen', role: 'Merchandiser', bio: 'Your day-to-day contact.' },
              { name: 'Tom Han', role: 'QC Lead', bio: 'Three-stage inspection.' },
            ],
          },
        },
        {
          id: 'about-testimonials',
          type: 'testimonials',
          props: {
            heading: 'What Our Clients Say',
            items: [
              { quote: 'Stable quality and transparent communication. Every shipment passed our inspection.', author: 'Sarah Lin', role: 'Sourcing Manager, EU Retailer' },
              { quote: 'Fast sampling and smooth scale-up to bulk. A reliable long-term partner.', author: 'Marco Rossi', role: 'Founder, DTC Apparel Brand' },
              { quote: 'Honest pricing and dependable lead times. Highly recommended.', author: 'James Carter', role: 'Procurement Lead, Wholesale' },
            ],
          },
        },
        {
          id: 'about-logos',
          type: 'logoWall',
          props: {
            heading: 'Brands We Have Worked With',
            logos: [],
          },
        },
        {
          id: 'about-cta',
          type: 'cta',
          props: {
            heading: 'Let Us Build Your Next Product',
            body: 'Share your design or samples and we will get back to you with a quote within 24 hours.',
            buttonLabel: 'Get a Quote',
            buttonUrl: '/site/contact',
          },
        },
      ],
    },
  });

  await prisma.page.create({
    data: {
      tenantId: tenant.id,
      title: 'Contact Us',
      slug: 'contact',
      status: 'PUBLISHED',
      publishedAt: new Date(),
      content: 'Get in touch anytime—we reply to every inquiry within 24 hours.',
      blocks: [
        {
          id: 'contact-hero',
          type: 'hero',
          props: {
            heading: 'Contact Us',
            subheading: 'Whether it is a quote, a sample request, or a factory visit, our export team is here to help.',
            ctaLabel: 'Learn More',
            ctaUrl: '/site/products',
            bgImage: '/showcase/seed-oem-guide.webp',
          },
        },
        {
          id: 'contact-info',
          type: 'richText',
          props: {
            markdown:
              '## Get in Touch\n\n- **Address**: 8/F, Tower A, Wanbo Center, Nancun Town, Panyu District, Guangzhou, Guangdong, China\n- **Phone**: +86 20 1234 5678\n- **Email**: sales@demo-company.com\n- **Business Hours**: Monday to Saturday, 09:00 - 18:00 (GMT+8)\n\n> Overseas buyers are welcome to email us their inquiry directly, or fill out the form below and we will assign a dedicated sales representative to follow up.',
          },
        },
        {
          id: 'contact-form',
          type: 'contactForm',
          props: {
            heading: 'Send an Inquiry',
            formSlug: 'contact',
          },
        },
        {
          id: 'contact-faq',
          type: 'faq',
          props: {
            heading: 'Before You Reach Out',
            items: [
              { q: 'What information should I include in my inquiry?', a: 'Product type, target quantity, any reference images or tech packs, and your preferred Incoterm. The more detail, the faster we can quote.' },
              { q: 'How soon will I get a reply?', a: 'We reply to every inquiry within 24 hours (GMT+8).' },
              { q: 'Do you support factory visits?', a: 'Yes. Overseas buyers are welcome to schedule an on-site visit or a video walkthrough of our production lines.' },
            ],
          },
        },
      ],
    },
  });

  await prisma.page.create({
    data: {
      tenantId: tenant.id,
      title: 'Privacy Policy',
      slug: 'privacy',
      status: 'PUBLISHED',
      publishedAt: new Date(),
      content: 'This Privacy Policy explains how we collect, use, and protect your personal information.',
      blocks: [
        {
          id: 'privacy-body',
          type: 'richText',
          props: {
            markdown:
              '# Privacy Policy\n\nLast updated: January 1, 2025\n\nWe value and respect your privacy. This Privacy Policy explains how we collect, use, store, and protect your personal information when you visit this website or communicate with us about business.\n\n## 1. Information We Collect\n\nWhen you submit an inquiry form, subscribe to updates, or exchange emails with us, we may collect your name, company name, email address, phone number, and the content of your message. We may also use cookies to collect anonymous visit statistics in order to improve your browsing experience.\n\n## 2. How We Use Information\n\nWe use your information only to respond to your inquiries and quote requests, provide pre-sales and after-sales support, send product updates you have actively subscribed to, and fulfill obligations required by applicable laws and regulations. We never sell your personal information to any third party.\n\n## 3. How We Protect Information\n\nWe take reasonable technical and organizational measures to protect your personal information against unauthorized access, disclosure, or alteration. Only authorized staff may access your information, and only when it is necessary to provide you with our services.\n\n## 4. Your Rights\n\nYou have the right to request access to, correction of, or deletion of the personal information we hold about you at any time. To exercise these rights, please contact us through the methods listed on our "Contact Us" page.\n\n## 5. Updates to This Policy\n\nWe may update this Privacy Policy from time to time. Any material changes will be posted on this page, so please check back periodically to stay informed of the latest version.',
          },
        },
      ],
    },
  });

  // 4.2) 首页(slug='home'):用可视化区块搭的范例首页,展示全部新模块。
  // /site 路由检测到已发布的 'home' 页即用 BlockRenderer 渲染其区块(否则回退自动首页)。
  await prisma.page.create({
    data: {
      tenantId: tenant.id,
      title: 'Home',
      slug: 'home',
      status: 'PUBLISHED',
      publishedAt: new Date(),
      content: '',
      blocks: [
        {
          id: 'home-hero',
          type: 'hero',
          props: {
            heading: 'Your trusted manufacturing partner in China',
            subheading:
              'Factory-direct OEM/ODM production with stable quality, transparent pricing, and on-time global delivery for brands and wholesale buyers.',
            ctaLabel: 'Get a quote',
            ctaUrl: '/site/contact',
            bgImage: '/showcase/seed-apparel-hero.webp',
          },
        },
        {
          id: 'home-logos',
          type: 'logoWall',
          props: {
            heading: 'Trusted by buyers worldwide',
            logos: [],
          },
        },
        {
          id: 'home-carousel',
          type: 'carousel',
          props: {
            slides: [
              {
                image: '/showcase/seed-apparel-hero.webp',
                caption: '12,000 m² in-house production base',
                ctaLabel: 'Browse products',
                ctaUrl: '/site/products',
              },
              {
                image: '/showcase/seed-oem-guide.webp',
                caption: 'Full cut-make-trim, printing and QC lines',
              },
              {
                image: '/showcase/bags-studio.webp',
                caption: 'Low-MOQ custom orders with fast sampling',
              },
            ],
          },
        },
        {
          id: 'home-features',
          type: 'features',
          props: {
            heading: 'Why work with us',
            items: [
              { title: 'Global delivery', desc: 'Familiar with FOB/CIF/DDP terms; sea, air and express arranged end to end with trusted forwarders.' },
              { title: 'Quality assurance', desc: 'Incoming material, in-line and final inspection; supports third-party audits and BSCI/Sedex.' },
              { title: 'Low-MOQ customization', desc: 'Low minimums with embroidery, screen printing and woven labels to help you test the market fast.' },
              { title: 'Fast sampling', desc: 'A dedicated sampling team delivers in 3-7 working days, shortening your launch cycle.' },
            ],
          },
        },
        { id: 'home-products', type: 'productGrid', props: { heading: 'Featured products', limit: 4 } },
        {
          id: 'home-testimonials',
          type: 'testimonials',
          props: {
            heading: 'What our clients say',
            items: [
              { quote: 'Stable quality and transparent communication. Every shipment passed our inspection.', author: 'Sarah Lin', role: 'Sourcing Manager, EU Retailer' },
              { quote: 'They turned our samples around in days and scaled to bulk without a hitch.', author: 'Marco Rossi', role: 'Founder, DTC Apparel Brand' },
              { quote: 'Reliable lead times and honest pricing. A partner we keep coming back to.', author: 'James Carter', role: 'Procurement Lead, Wholesale' },
            ],
          },
        },
        {
          id: 'home-pricing',
          type: 'pricing',
          props: {
            heading: 'Service tiers',
            plans: [
              { name: 'Sampling', price: 'From $30', period: '/sample', features: 'Custom sample in 3-7 days\nMaterial and color matching\nTech-pack review', ctaLabel: 'Request sample', ctaUrl: '/site/contact', highlighted: 'no' },
              { name: 'Standard', price: 'MOQ 100', period: '/style', features: 'Low-MOQ production\nIn-line and final QC\nFOB/CIF/DDP shipping', ctaLabel: 'Get a quote', ctaUrl: '/site/contact', highlighted: 'yes' },
              { name: 'Enterprise', price: 'Custom', period: '', features: 'Dedicated account manager\nThird-party audit support\nPriority production capacity', ctaLabel: 'Talk to sales', ctaUrl: '/site/contact', highlighted: 'no' },
            ],
          },
        },
        {
          id: 'home-faq',
          type: 'faq',
          props: {
            heading: 'Frequently asked questions',
            items: [
              { q: 'What is the minimum order quantity (MOQ)?', a: 'Most styles start at 100 units. Sampling is available before bulk production.' },
              { q: 'How long does sampling take?', a: 'Custom samples are typically ready in 3-7 working days after the tech pack is confirmed.' },
              { q: 'Which shipping terms do you support?', a: 'We work with FOB, CIF and DDP, and arrange sea, air and express through trusted forwarders.' },
              { q: 'Can you support custom branding?', a: 'Yes. Embroidery, screen printing, woven labels and custom packaging are all available.' },
            ],
          },
        },
        {
          id: 'home-team',
          type: 'team',
          props: {
            heading: 'Meet the team',
            members: [
              { name: 'Emma Zhang', role: 'Sales Director', bio: '10+ years in foreign-trade apparel.' },
              { name: 'David Wu', role: 'Production Manager', bio: 'Runs cut-make-trim and QC.' },
              { name: 'Lily Chen', role: 'Merchandiser', bio: 'Your day-to-day contact.' },
              { name: 'Tom Han', role: 'QC Lead', bio: 'Three-stage inspection.' },
            ],
          },
        },
        { id: 'home-blog', type: 'blogList', props: { heading: 'From our blog', limit: 3 } },
        {
          id: 'home-cta',
          type: 'cta',
          props: {
            heading: 'Ready to start your next order?',
            body: 'Tell us about your product and target quantity. We will reply with a formal quote within 24 hours.',
            buttonLabel: 'Get a quote',
            buttonUrl: '/site/contact',
          },
        },
      ],
    },
  });

  // 4) 样例已发布内容(让公开前台 /site 开箱即有可浏览的产品与文章)
  const apparel = await prisma.category.create({
    data: { tenantId: tenant.id, name: 'Apparel', slug: 'apparel' },
  });
  const accessory = await prisma.category.create({
    data: { tenantId: tenant.id, name: 'Accessories', slug: 'accessory' },
  });

  await prisma.product.create({
    data: {
      tenantId: tenant.id,
      categoryId: apparel.id,
      title: 'Heavyweight Cotton Pullover Hoodie',
      slug: 'heavyweight-hoodie',
      description: '380gsm heavyweight cotton with custom LOGO embroidery available, ideal for branded teamwear and cross-border wholesale.',
      status: 'PUBLISHED',
      moq: 100,
      leadTime: '25-30 days',
      images: [
        '/showcase/seed-hoodie-black.webp',
        '/showcase/seed-hoodie-navy.webp',
      ],
      publishedAt: new Date(),
      variants: {
        create: [
          {
            sku: 'HD-BLK-M',
            attrs: { Color: 'Black', Size: 'M' },
            basePrice: '12.50',
            image: '/showcase/seed-hoodie-black.webp',
          },
          {
            sku: 'HD-NVY-L',
            attrs: { Color: 'Navy', Size: 'L' },
            basePrice: '12.80',
            image: '/showcase/seed-hoodie-navy.webp',
          },
        ],
      },
    },
  });

  await prisma.product.create({
    data: {
      tenantId: tenant.id,
      categoryId: accessory.id,
      title: '12oz Heavy Canvas Tote Bag',
      slug: 'canvas-tote-bag',
      description: '12oz heavy canvas with custom screen printing—eco-friendly, durable, and available in small batches.',
      status: 'PUBLISHED',
      moq: 200,
      leadTime: '15-20 days',
      images: ['/showcase/seed-canvas-tote.webp'],
      publishedAt: new Date(),
      variants: {
        create: [{ sku: 'TT-NAT', attrs: { Color: 'Natural' }, basePrice: '3.20' }],
      },
    },
  });

  const guide = await prisma.postCategory.create({
    data: { tenantId: tenant.id, name: 'Sourcing Guides', slug: 'guides' },
  });

  await prisma.post.create({
    data: {
      tenantId: tenant.id,
      title: 'How to Place a Low-MOQ OEM Order with a Chinese Factory',
      slug: 'low-moq-oem-china',
      excerpt: 'From sampling to bulk production—a practical checklist for overseas buyers.',
      coverImage: '/showcase/seed-oem-guide.webp',
      content:
        '# How to Place a Low-MOQ OEM Order with a Chinese Factory\n\nFor many overseas buyers, the biggest worries about placing a first order with a Chinese factory are "the minimum order quantity is too high" and "miscommunication." In reality, as long as you pick the right factory and get the process right, a low-MOQ OEM order can run smoothly. The checklist below is a useful reference for first-time brand owners and cross-border sellers.\n\n## Step 1: Define Specifications and Materials\n\nBefore you send an inquiry, write out your product specs clearly: material composition, fabric weight, dimensions, colors, processes (embroidery / screen printing / heat-transfer labels), and packaging requirements. The more specific your specs, the more accurate the factory\'s quote and the less rework later. If you do not yet have complete specs, provide a reference sample or images so the factory can make a sample based on them.\n\n## Step 2: Request and Approve a Sample\n\nAlways approve a sample before bulk production. A proper sample helps you catch color deviations, fit issues, and workmanship defects early. We recommend asking the factory for a Pre-production Sample; once both parties sign off and seal it, the bulk order is accepted against that standard.\n\n## Step 3: Confirm Incoterms and Lead Time\n\nClearly agreeing on the trade terms (FOB / CIF / DDP) directly determines who is responsible for freight, insurance, and customs clearance. At the same time, write the sampling lead time, bulk production time, and shipping date into the PI to avoid delays and disputes caused by verbal promises.\n\n## Step 4: Start with a Small Trial Order, Then Scale Up\n\nFor a first cooperation, we recommend starting with a small trial order—use one or two styles to verify the factory\'s quality consistency, on-time delivery, and communication responsiveness. Once the trial goes well, scale up gradually; this controls risk and builds the trust you need to negotiate better pricing later.\n\n> Tip: Verify quality with a sample first, then move to bulk production once confirmed—this is the single most effective way to reduce cross-border sourcing risk.',
      status: 'PUBLISHED',
      publishedAt: new Date(),
      categories: { connect: { id: guide.id } },
    },
  });

  // 4.4) 案例(portfolio)。
  // demo 站开着案例模块,库里却一条案例都没有 —— 导航上挂着"案例"点进去是空的,
  // 这是拿去给客户看的演示站,不该有死链接。
  const portfolioSeed = [
    {
      title: 'Outdoor Jacket Line for a Nordic Retail Chain',
      slug: 'nordic-outdoor-jacket-line',
      summary:
        'Full OEM run from pattern development to shipment, delivered across two seasons.',
      client: 'Nordic outdoor retailer',
      industry: 'Apparel',
      location: 'Sweden',
      year: 2024,
      scale: '42,000 pcs / 2 seasons',
      coverImage: '/showcase/bags-studio.webp',
      content:
        '## Background\n\nThe customer needed a supplier able to handle pattern development, bulk production, and export documentation for a two-season outdoor jacket program.\n\n## What we did\n\n- Pattern development and three rounds of fit samples\n- Bulk production across two seasons, 42,000 pcs total\n- Full pre-shipment inspection on every batch\n\n## Result\n\nBoth seasons shipped on the agreed dates, with a defect rate below the customer threshold across all inspected batches.',
    },
    {
      title: 'Custom Packaging Program for a US E-commerce Brand',
      slug: 'us-ecommerce-packaging-program',
      summary: 'Low-MOQ custom packaging with a four-week repeat cycle.',
      client: undefined,
      industry: 'Accessories',
      location: 'United States',
      year: 2025,
      scale: '18,000 sets / year',
      coverImage: '/showcase/packaging-box.webp',
      content:
        '## Background\n\nA fast-moving e-commerce brand needed custom packaging in small, frequent batches rather than one large annual run.\n\n## What we did\n\n- Reworked the tooling so a batch could run at 1,500 sets\n- Set up a rolling four-week production and shipping cycle\n\n## Result\n\nThe brand cut packaging inventory while keeping restock lead time inside four weeks.',
    },
    {
      title: 'Industrial Components for a German Machinery Supplier',
      slug: 'german-machinery-components',
      summary: 'Drawing-based manufacturing with third-party inspection on every lot.',
      client: undefined,
      industry: 'Industrial',
      location: 'Germany',
      year: 2023,
      scale: '6 part numbers',
      coverImage: '/showcase/machinery-system.webp',
      content:
        '## Background\n\nThe customer supplied technical drawings for six part numbers and required third-party inspection before each shipment.\n\n## What we did\n\n- First-article inspection reports for all six part numbers\n- Third-party inspection arranged on every lot\n\n## Result\n\nAll lots passed third-party inspection on first submission.',
    },
  ];
  for (const [i, c] of portfolioSeed.entries()) {
    await prisma.portfolioItem.create({
      data: {
        tenantId: tenant.id,
        title: c.title,
        slug: c.slug,
        summary: c.summary,
        client: c.client,
        industry: c.industry,
        location: c.location,
        year: c.year,
        scale: c.scale,
        coverImage: c.coverImage,
        content: c.content,
        status: 'PUBLISHED',
        publishedAt: new Date(),
        sortOrder: portfolioSeed.length - i,
      },
    });
  }

  // 5) 把上面这些内容真正"发布"出去。
  //
  // 四类可发布内容(页面/产品/文章/案例)的公开**详情**读取匹配的都是 publishedSlug,
  // 而"发布"是一个动作 —— 走 status 接口时才会把 slug 冻进 publishedSlug 并存快照。
  // seed 直接 create 出 status:'PUBLISHED' 的行,publishedSlug 是 null,结果是:
  //   · /site/pages/about|contact|privacy 全部 404
  //   · 首页找不到 'home' 页,一直回退到自动首页(精心搭的示范首页从没人看见过)
  //   · 产品和文章的**详情页**打不开,列表却正常 —— 因为列表只按 status 过滤
  //
  // 症状极具迷惑性:后台显示"已发布",库里 status 也确实是 PUBLISHED,只有前台是空的。
  // 这里补上这一步,让 seed 的产物和走接口发布的结果一致。
  for (const model of ['page', 'product', 'post', 'portfolioItem'] as const) {
    const delegate = prisma[model] as unknown as {
      findMany(args: unknown): Promise<{ id: string; slug: string }[]>;
      update(args: unknown): Promise<unknown>;
    };
    const rows = await delegate.findMany({
      where: { tenantId: tenant.id, status: 'PUBLISHED', publishedSlug: null },
      select: { id: true, slug: true },
    });
    for (const r of rows) {
      await delegate.update({ where: { id: r.id }, data: { publishedSlug: r.slug } });
    }
  }

  console.log(
    '✅ Seed done (dev): 1 platform admin, 8 templates, 1 tenant (demo, owner@demo.com/demo1234), ' +
      '2 categories + 2 published products + 1 published post + 3 cases + 4 pages + 1 form\n' +
      '   注意:demo 账号是固定弱口令,仅供本地/CI;生产环境(NODE_ENV=production)会自动跳过这一段。',
  );
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
