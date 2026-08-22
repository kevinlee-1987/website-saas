// 行业蓝图库(11 个品类)。
//
// 为什么要按品类分,而不是多做几套皮肤:
// 皮肤只换颜色和排版,两个站栏目一样、段落顺序一样、只有蓝色深浅不同,
// 人眼读到的就是同一套模板。真正让站点看起来"不是一家出的",是**结构和文案** ——
// 五金采购经理进来先找公差和表面处理,玩具采购先找 EN71 和年龄段,
// 这两件事没法用同一个页面表达。
//
// ── 写文案的一条硬规矩:不替客户编资质 ──
//
// 现有 b2b-classic 的默认文案里写着「15+ yrs 制造经验」「99% 准时交付」。
// 一家刚注册的工厂套上这个蓝图,站上就顶着 15 年经验 —— 这是我们替客户撒的谎,
// 而且客户多半不会注意到要去改。跟本项目「AI 不编造事实」的原则是同一件事,
// 只是没人想到蓝图这条路上也有。
//
// 所以本文件全部遵守:
//   · 只写**能力**(能做什么)和**流程**(怎么合作),不写**资历**(多少年 / 多少 %)
//   · 认证一律写成 "testing to EN71 on request"(可按 X 检测),
//     绝不写 "EN71 certified"(已通过 X)—— 前者描述我们的配合方式,
//     后者是一句客户没授权我们替他说的话
//   · 数字只出现在客户填了才有意义的位置(MOQ / 交期),并且写成明显待填的样子
import type { Blueprint } from './blueprints.data';

const img = (s: string, w = 800, h = 600) => `https://picsum.photos/seed/${s}/${w}/${h}`;

// 各行业共用的联系页(内容一致,不必每套重写)。
const contactPage = (what: string) => ({
  title: 'Contact',
  slug: 'contact',
  blocks: [
    { type: 'hero', variant: 'minimal', props: { heading: 'Contact / Inquiry', subheading: `Tell us ${what} and we will reply with a quote within 24 hours.` } },
    { type: 'contactForm', variant: 'default', props: { heading: 'Send an inquiry', formSlug: 'contact' } },
  ],
});

const nav = (extra: { label: string; url: string }[]) => [
  { label: 'Home', url: '/site' },
  { label: 'Products', url: '/site/products' },
  ...extra,
  { label: 'Contact', url: '/site/contact' },
];

// ① 五金 —— 采购方第一眼看的是材质、公差、表面处理,不是品牌故事。
const HARDWARE: Blueprint = {
  key: 'b2b-hardware',
  label: '五金 / 金属件',
  fit: '五金件、紧固件、金属加工件,按图纸或样品生产',
  fitKeywords: ['五金', '紧固件', '金属', '冲压', '压铸', '机加工', 'cnc', 'hardware', 'fastener', 'metal', 'stamping', 'casting', 'machining'],
  modules: ['products', 'quote', 'priceTier', 'customerGroup', 'portfolio', 'blog', 'pages', 'forms'],
  defaultSkin: 'pro-blue',
  header: nav([{ label: 'Capabilities', url: '/site/pages/capabilities' }, { label: 'Projects', url: '/site/portfolio' }]),
  footer: nav([{ label: 'Capabilities', url: '/site/pages/capabilities' }, { label: 'Projects', url: '/site/portfolio' }]),
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'split', props: { heading: 'Metal Parts Built to Your Drawing', subheading: 'Stamping, CNC machining and die casting — send a drawing or a sample and we quote on spec.', ctaLabel: 'Send a Drawing', ctaUrl: '/site/contact' } },
        { type: 'features', variant: 'grid-2', props: { heading: 'What We Quote On', items: [{ title: 'Material', desc: 'Carbon steel, stainless, aluminium, brass — or the grade named on your drawing.' }, { title: 'Tolerance', desc: 'Tell us the critical dimensions and we confirm what we can hold before you order.' }, { title: 'Surface finish', desc: 'Plating, anodizing, powder coating, passivation — specified per part.' }, { title: 'Tooling', desc: 'Existing tooling reused where possible; new tooling quoted separately and itemised.' }] } },
        { type: 'steps', variant: 'horizontal', props: { heading: 'From Drawing to Shipment', items: [{ title: 'Drawing review', desc: 'We flag anything unmanufacturable before quoting' }, { title: 'Sample', desc: 'First article for your approval' }, { title: 'Production', desc: 'Run against the approved sample' }, { title: 'Inspection', desc: 'Dimensional report before shipment' }] } },
        { type: 'productGrid', variant: 'grid', props: { heading: 'Stock Items' } },
        { type: 'cta', variant: 'band', props: { heading: 'Have a drawing ready?', body: 'Send the file and target quantity — we reply within 24 hours.', buttonLabel: 'Get a Quote', buttonUrl: '/site/contact' } },
      ],
      pool: [
        { type: 'faq', variant: 'bordered-list', props: { heading: 'Before You Send a Drawing', items: [{ q: 'What if my tolerance is tighter than you can hold?', a: 'We say so at quoting, not after the first article. Where a dimension is not achievable we propose the closest we can hold and let you decide.' }, { q: 'Can you suggest a cheaper material?', a: 'Yes, and we show what changes — strength, corrosion resistance and finish — so the substitution is your call, not ours.' }, { q: 'Do you keep our tooling?', a: 'Tooling built for your part is stored and stays yours. Tell us if you want it shipped back.' }] } },
        { type: 'features', variant: 'grid-3', props: { heading: 'Equipment', items: [{ title: 'Presses', desc: 'Progressive and single-hit lines for stamped parts.' }, { title: 'CNC', desc: 'Turning and milling centres for machined parts.' }, { title: 'Inspection', desc: 'CMM and gauges for dimensional reporting.' }] } },
        { type: 'imageText', variant: 'image-left', props: { heading: 'Second-source without redoing the drawing', body: 'Send the drawing you already use with your current supplier. We quote against the same spec so the comparison is like for like.', image: img('hw-second') } },
        { type: 'steps', variant: 'vertical', props: { heading: 'Inspection Workflow', items: [{ title: 'First article', desc: 'Dimensional report before the run' }, { title: 'In-process', desc: 'Sampling against the drawing' }, { title: 'Pre-shipment', desc: 'Full report packed with the goods' }] } },
      ],
      poolPick: 2,
    },
    {
      title: 'Capabilities', slug: 'capabilities',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Manufacturing Capabilities', subheading: 'Processes, equipment and inspection — the things a buyer needs before releasing an order.' } },
        { type: 'features', variant: 'list-rows', props: { heading: 'Processes', items: [{ title: 'Stamping', desc: 'Progressive and single-hit tooling.' }, { title: 'CNC machining', desc: 'Turning and milling for tight-tolerance parts.' }, { title: 'Die casting', desc: 'Aluminium and zinc, with post-machining.' }, { title: 'Finishing', desc: 'In-house and partnered plating lines.' }] } },
        // 认证写"可按 X 检测",不写"已通过 X" —— 后者是替客户说话。
        { type: 'features', variant: 'grid-3', props: { heading: 'Quality & Compliance', items: [{ title: 'Inspection reports', desc: 'Dimensional report with every shipment.' }, { title: 'Material certs', desc: 'Mill certificates supplied on request.' }, { title: 'Third-party testing', desc: 'RoHS / REACH testing arranged when your market requires it.' }] } },
      ],
    },
    contactPage('the part, the drawing and the quantity'),
  ],
};

// ② 化妆品 —— 买家是品牌方,先问的是配方、合规备案和最小起订。
const COSMETICS: Blueprint = {
  key: 'b2b-cosmetics',
  label: '化妆品 / 个护 OEM',
  fit: '化妆品、护肤、个护代工,配方 + 包材 + 合规备案',
  fitKeywords: ['化妆品', '护肤', '个护', '彩妆', '面膜', '代工', 'cosmetic', 'skincare', 'beauty', 'personal care', 'oem'],
  modules: ['products', 'quote', 'customerGroup', 'portfolio', 'blog', 'pages', 'forms'],
  defaultSkin: 'bold-studio',
  header: nav([{ label: 'Formulas', url: '/site/pages/formulas' }, { label: 'Brands We Serve', url: '/site/portfolio' }]),
  footer: nav([{ label: 'Formulas', url: '/site/pages/formulas' }, { label: 'Brands We Serve', url: '/site/portfolio' }]),
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'card', props: { heading: 'Private Label Skincare, From Formula to Filled Unit', subheading: 'Pick a stock formula or bring your own. We handle filling, packaging and the documents your market asks for.', ctaLabel: 'Request a Sample', ctaUrl: '/site/contact' } },
        { type: 'features', variant: 'grid-2', props: { heading: 'What a Brand Gets', items: [{ title: 'Stock formulas', desc: 'Ready formulas you can sample this week, adjustable on texture and scent.' }, { title: 'Custom development', desc: 'Bring a benchmark product and we work backwards from it.' }, { title: 'Packaging', desc: 'Bottles, jars, tubes and cartons sourced together with the fill.' }, { title: 'Market documents', desc: 'Ingredient lists, safety data and testing arranged for your destination market.' }] } },
        { type: 'steps', variant: 'horizontal', props: { heading: 'How a Private Label Order Runs', items: [{ title: 'Brief', desc: 'Texture, claims, target price' }, { title: 'Lab sample', desc: 'Adjust until you sign off' }, { title: 'Packaging', desc: 'Artwork and component approval' }, { title: 'Filling', desc: 'Batch production and QC' }] } },
        { type: 'productGrid', variant: 'featured', props: { heading: 'Product Categories' } },
        { type: 'cta', variant: 'boxed', props: { heading: 'Starting a line?', body: 'Send your reference product and target quantity.', buttonLabel: 'Talk to Us', buttonUrl: '/site/contact' } },
      ],
      pool: [
        { type: 'faq', variant: 'accordion', props: { heading: 'Before You Commit', items: [{ q: 'How small can a first run be?', a: 'Tell us the category — filling minimums differ a lot between a serum and a pressed powder. We quote the smallest run that still makes sense for you.' }, { q: 'Can we keep our current packaging supplier?', a: 'Yes. Send the component specs and we confirm compatibility with the fill before you order.' }] } },
        { type: 'features', variant: 'grid-3', props: { heading: 'What Moves the Unit Price', items: [{ title: 'Fill size', desc: 'Smaller fills carry more packaging cost per unit.' }, { title: 'Component choice', desc: 'Airless and glass cost more than PET, and change the shipping weight.' }, { title: 'Run quantity', desc: 'Filling setup is amortised over the run.' }] } },
        { type: 'steps', variant: 'vertical', props: { heading: 'Sampling Rounds', items: [{ title: 'Bench sample', desc: 'Texture and scent direction' }, { title: 'Adjusted sample', desc: 'Your feedback applied' }, { title: 'Pre-production sample', desc: 'Sealed as the standard' }] } },
        { type: 'imageText', variant: 'image-right', props: { heading: 'Bring a benchmark, not a brief', body: 'The fastest way to get what you want is to send the product you are trying to match. We work backwards from it.', image: img('cs-bench') } },
      ],
      poolPick: 2,
    },
    {
      title: 'Formulas', slug: 'formulas',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Formulas & Categories', subheading: 'What we can fill, and what is adjustable.' } },
        { type: 'features', variant: 'grid-3', props: { heading: 'Categories', items: [{ title: 'Skincare', desc: 'Cleansers, serums, creams, masks.' }, { title: 'Body & hair', desc: 'Washes, lotions, shampoos, treatments.' }, { title: 'Colour', desc: 'Lip, brow and complexion products.' }] } },
        { type: 'faq', variant: 'accordion', props: { heading: 'What Brands Usually Ask', items: [{ q: 'Can you adjust an existing formula?', a: 'Yes — texture, fragrance and active levels can usually be adjusted. Tell us what you want changed and we sample it.' }, { q: 'What testing do you support?', a: 'We arrange stability, compatibility and third-party safety testing according to the market you are selling into.' }, { q: 'Who owns the formula?', a: 'A custom-developed formula belongs to you. Stock formulas stay ours and can be used by other customers.' }] } },
      ],
    },
    contactPage('the product type, target market and quantity'),
  ],
};

// ③ 饰品 —— 视觉先行,但买家真正筛的是材质、电镀层和上新速度。
const JEWELRY: Blueprint = {
  key: 'b2b-jewelry',
  label: '饰品 / 时尚配饰',
  fit: '首饰、时尚配饰,款式更新快、小单快反',
  fitKeywords: ['饰品', '首饰', '配饰', '珠宝', '耳环', '项链', 'jewelry', 'jewellery', 'accessor', 'earring', 'necklace'],
  modules: ['products', 'quote', 'priceTier', 'portfolio', 'blog', 'pages', 'forms'],
  defaultSkin: 'mono-ink',
  header: nav([{ label: 'Lookbook', url: '/site/pages/lookbook' }, { label: 'Materials', url: '/site/pages/materials' }]),
  footer: nav([{ label: 'Lookbook', url: '/site/pages/lookbook' }, { label: 'Materials', url: '/site/pages/materials' }]),
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'New Styles, Small Runs, Fast Turnaround', subheading: 'Stainless steel, sterling silver and plated brass — built for buyers who reorder on short cycles.', ctaLabel: 'See the Lookbook', ctaUrl: '/site/pages/lookbook' } },
        { type: 'gallery', variant: 'masonry', props: { heading: 'Recent Styles', images: [img('jw-1', 600, 800), img('jw-2', 600, 600), img('jw-3', 600, 900), img('jw-4', 600, 700), img('jw-5', 600, 600), img('jw-6', 600, 800)] } },
        { type: 'features', variant: 'list-rows', props: { heading: 'What Buyers Check First', items: [{ title: 'Base material', desc: 'Stainless steel, sterling silver, plated brass or zinc alloy — stated per style.' }, { title: 'Plating', desc: 'Plating thickness and finish specified before sampling, not after.' }, { title: 'Nickel & allergen testing', desc: 'Nickel release and heavy metal testing arranged when your market requires it.' }, { title: 'Reorder cycle', desc: 'Repeat orders on existing styles run without re-sampling.' }] } },
        { type: 'productGrid', variant: 'grid', props: { heading: 'Catalog' } },
        { type: 'cta', variant: 'inline', props: { heading: 'Building a season?', body: 'Send the styles you like and your quantity per style.', buttonLabel: 'Request Pricing', buttonUrl: '/site/contact' } },
      ],
      pool: [
        { type: 'features', variant: 'grid-3', props: { heading: 'Order Rhythm', items: [{ title: 'Sample first', desc: 'One piece per style before you commit.' }, { title: 'Small first run', desc: 'Test the style in your market.' }, { title: 'Fast reorder', desc: 'Repeat runs skip re-sampling.' }] } },
        { type: 'faq', variant: 'two-column', props: { heading: 'What Buyers Ask', items: [{ q: 'Can you copy a style I send?', a: 'We can produce to your design or your sample. If a piece is clearly someone else\u2019s protected design we will tell you rather than take the order.' }, { q: 'How is plating specified?', a: 'By thickness and finish, agreed before sampling — it is the single biggest factor in how long a piece looks new.' }] } },
        { type: 'imageText', variant: 'stacked', props: { heading: 'Packaging as part of the piece', body: 'Pouches, boxes and cards produced with the order, so the unboxing matches the price point.', image: img('jw-pack') } },
        { type: 'banner', variant: 'solid', props: { heading: 'New styles added regularly', body: 'Ask for the latest catalog before you plan a season.' } },
      ],
      poolPick: 2,
    },
    {
      title: 'Lookbook', slug: 'lookbook',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Lookbook', subheading: 'Browse by style. Every piece here can be produced under your own brand.' } },
        { type: 'gallery', variant: 'grid', props: { images: [img('jw-lb1', 700, 700), img('jw-lb2', 700, 700), img('jw-lb3', 700, 700), img('jw-lb4', 700, 700), img('jw-lb5', 700, 700), img('jw-lb6', 700, 700)] } },
      ],
    },
    {
      title: 'Materials', slug: 'materials',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Materials & Plating', subheading: 'What each option costs you in price, durability and compliance.' } },
        { type: 'features', variant: 'grid-2', props: { items: [{ title: 'Stainless steel 316L', desc: 'Holds finish longest, no tarnish, higher unit cost.' }, { title: 'Sterling silver 925', desc: 'Premium positioning, needs anti-tarnish handling.' }, { title: 'Plated brass', desc: 'Best detail for cast shapes, plating spec decides lifespan.' }, { title: 'Zinc alloy', desc: 'Lowest cost for statement pieces, heavier feel.' }] } },
      ],
    },
    contactPage('the styles, materials and quantity per style'),
  ],
};

// ④ 箱包 —— 面料 + 五金配件 + 结构,买家还会问测试(跌落/拉杆)。
const BAGS: Blueprint = {
  key: 'b2b-bags',
  label: '箱包 / 皮具',
  fit: '箱包、背包、皮具,面料与五金配件定制',
  fitKeywords: ['箱包', '背包', '行李箱', '皮具', '手袋', 'bag', 'backpack', 'luggage', 'leather', 'handbag'],
  modules: ['products', 'quote', 'priceTier', 'portfolio', 'blog', 'pages', 'forms'],
  defaultSkin: 'warm-trust',
  header: nav([{ label: 'Materials', url: '/site/pages/materials' }, { label: 'Custom Work', url: '/site/portfolio' }]),
  footer: nav([{ label: 'Materials', url: '/site/pages/materials' }, { label: 'Custom Work', url: '/site/portfolio' }]),
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'split', props: { heading: 'Bags Made to Your Pattern', subheading: 'Send a sample or a tech pack. We work back from it — fabric, hardware, structure and lining.', ctaLabel: 'Send a Sample', ctaUrl: '/site/contact' } },
        { type: 'features', variant: 'grid-2', props: { heading: 'What Goes Into a Quote', items: [{ title: 'Fabric', desc: 'Nylon, polyester, canvas, PU or leather — weight and coating specified per panel.' }, { title: 'Hardware', desc: 'Zippers, buckles and trolley systems named by brand and grade, not left vague.' }, { title: 'Structure', desc: 'Frames, padding and compartment layout built from your pattern.' }, { title: 'Branding', desc: 'Woven labels, embossing, printed lining and custom pullers.' }] } },
        { type: 'steps', variant: 'horizontal', props: { heading: 'Sampling to Bulk', items: [{ title: 'Tech pack', desc: 'Or a physical sample to copy' }, { title: 'Proto sample', desc: 'Adjust fit and structure' }, { title: 'Pre-production sample', desc: 'Sealed as the standard' }, { title: 'Bulk', desc: 'Run against the sealed sample' }] } },
        { type: 'productGrid', variant: 'featured', props: { heading: 'Product Range' } },
        { type: 'cta', variant: 'band', props: { heading: 'Have a sample to copy?', body: 'Send photos and your target quantity.', buttonLabel: 'Get a Quote', buttonUrl: '/site/contact' } },
      ],
      pool: [
        { type: 'features', variant: 'grid-3', props: { heading: 'Branding Options', items: [{ title: 'Woven labels', desc: 'Main and care labels to your artwork.' }, { title: 'Embossing', desc: 'On leather and PU panels.' }, { title: 'Custom hardware', desc: 'Branded zipper pullers and plates.' }] } },
        { type: 'faq', variant: 'accordion', props: { heading: 'Sampling Questions', items: [{ q: 'Can you copy a bag I send?', a: 'We can work from a physical sample. Send it with notes on what you want changed — most buyers change fabric weight or compartment layout.' }, { q: 'How many sample rounds are normal?', a: 'Two is typical: a proto to check structure, then a pre-production sample to seal.' }] } },
        { type: 'imageText', variant: 'image-left', props: { heading: 'Where cost actually sits', body: 'Hardware and lining usually move the price more than the outer fabric. We show the split so you can cut cost without cutting the part buyers touch.', image: img('bg-cost') } },
        { type: 'steps', variant: 'vertical', props: { heading: 'Quality Checks', items: [{ title: 'Material inspection', desc: 'Fabric and hardware on arrival' }, { title: 'In-line', desc: 'Stitching and assembly' }, { title: 'Final', desc: 'Full inspection before packing' }] } },
      ],
      poolPick: 2,
    },
    {
      title: 'Materials', slug: 'materials',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Fabrics & Hardware', subheading: 'The two things that decide whether a bag survives its warranty period.' } },
        { type: 'features', variant: 'alternating', props: { items: [{ title: 'Fabrics', desc: 'Ballistic nylon, 600D/1680D polyester, waxed canvas, PU and split leather — with coating and water resistance stated.' }, { title: 'Hardware', desc: 'Zippers, buckles, trolley tubes and wheels quoted by brand and grade so you can compare like for like.' }, { title: 'Testing', desc: 'Drop, abrasion and trolley fatigue testing arranged when your buyer or market requires it.' }] } },
      ],
    },
    contactPage('the bag type, materials and quantity'),
  ],
};

// ⑤ 宠物用品 —— 客户多是亚马逊卖家:上新快、单量小、看重材质安全。
const PET: Blueprint = {
  key: 'b2b-pet',
  label: '宠物用品',
  fit: '宠物用品,品类广、上新快,客户多为电商卖家',
  fitKeywords: ['宠物', '猫', '狗', '牵引', '宠物用品', 'pet', 'dog', 'cat', 'leash', 'kennel', 'grooming'],
  modules: ['products', 'quote', 'priceTier', 'customerGroup', 'blog', 'pages', 'forms'],
  defaultSkin: 'warm-trust',
  header: nav([{ label: 'Categories', url: '/site/pages/categories' }, { label: 'For Sellers', url: '/site/pages/sellers' }]),
  footer: nav([{ label: 'Categories', url: '/site/pages/categories' }, { label: 'For Sellers', url: '/site/pages/sellers' }]),
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'card', props: { heading: 'Pet Products for Sellers Who Launch Often', subheading: 'Wide category coverage, low trial quantities, and packaging built for marketplace listings.', ctaLabel: 'Request the Catalog', ctaUrl: '/site/contact' } },
        { type: 'features', variant: 'grid-2', props: { heading: 'Built Around How You Sell', items: [{ title: 'Trial quantities', desc: 'Test a new SKU without committing to a container.' }, { title: 'Material safety', desc: 'Food-grade and non-toxic material declarations supplied with the quote.' }, { title: 'Listing-ready packaging', desc: 'Retail boxes, barcodes and inserts prepared to your marketplace spec.' }, { title: 'Repeat runs', desc: 'Winning SKUs reorder without re-sampling.' }] } },
        { type: 'productGrid', variant: 'grid', props: { heading: 'Popular Categories' } },
        { type: 'cta', variant: 'boxed', props: { heading: 'Testing a new SKU?', body: 'Tell us the product and trial quantity.', buttonLabel: 'Get Pricing', buttonUrl: '/site/contact' } },
      ],
      pool: [
        { type: 'faq', variant: 'accordion', props: { heading: 'Common Questions', items: [{ q: 'Can you hold stock for me?', a: 'For repeat SKUs we can keep an agreed buffer so your reorder ships faster. Terms agreed in advance.' }, { q: 'Do you do sizing for different breeds?', a: 'Size charts are part of the spec. Send the size range you sell and we build to it.' }] } },
        { type: 'features', variant: 'grid-3', props: { heading: 'Packaging for Marketplaces', items: [{ title: 'Retail box', desc: 'Printed to your artwork.' }, { title: 'Barcodes', desc: 'Applied to your marketplace spec.' }, { title: 'Inserts', desc: 'Instructions and care cards.' }] } },
        { type: 'imageText', variant: 'image-right', props: { heading: 'Launch a SKU without a container', body: 'Trial quantities let you validate a listing before committing to full production.', image: img('pet-trial') } },
        { type: 'steps', variant: 'horizontal', props: { heading: 'From SKU Idea to Listing', items: [{ title: 'Pick product', desc: 'From catalog or your design' }, { title: 'Sample', desc: 'Check fit and finish' }, { title: 'Trial run', desc: 'Small quantity to test' }, { title: 'Reorder', desc: 'Scale what sells' }] } },
      ],
      poolPick: 2,
    },
    {
      title: 'Categories', slug: 'categories',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Product Categories', subheading: 'What we make, grouped the way buyers shop.' } },
        { type: 'features', variant: 'grid-3', props: { items: [{ title: 'Walking & travel', desc: 'Leashes, harnesses, carriers.' }, { title: 'Home & rest', desc: 'Beds, mats, crates, gates.' }, { title: 'Feeding', desc: 'Bowls, feeders, water dispensers.' }, { title: 'Grooming', desc: 'Brushes, clippers, bath tools.' }, { title: 'Toys', desc: 'Chew, plush and interactive.' }, { title: 'Apparel', desc: 'Coats, raincoats, seasonal wear.' }] } },
      ],
    },
    {
      title: 'For Sellers', slug: 'sellers',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Working With Marketplace Sellers', subheading: 'How we handle the parts of sourcing that only matter if you sell online.' } },
        { type: 'faq', variant: 'accordion', props: { items: [{ q: 'Can you ship to a fulfilment warehouse?', a: 'Yes. Send the warehouse requirements — labelling, carton limits and appointment rules — and we prepare shipments to that standard.' }, { q: 'Can you do custom packaging on a small run?', a: 'Yes, though artwork and tooling costs are amortised over the run, so unit price moves with quantity. We show that split in the quote.' }, { q: 'What material documents do you provide?', a: 'Material declarations with the quote, and third-party testing arranged when your marketplace or market requires it.' }] } },
      ],
    },
    contactPage('the product, trial quantity and destination'),
  ],
};

// ⑥ 电动车 —— 合规是门槛:电池、认证、备件缺一不可。
const EMOBILITY: Blueprint = {
  key: 'b2b-emobility',
  label: '电动车 / 出行',
  fit: '电动自行车、滑板车、出行产品,重认证与售后备件',
  fitKeywords: ['电动车', '电动自行车', '滑板车', '两轮', '锂电', 'e-bike', 'ebike', 'scooter', 'mobility', 'electric bike'],
  modules: ['products', 'quote', 'customerGroup', 'portfolio', 'blog', 'pages', 'forms'],
  defaultSkin: 'tech-dark',
  header: nav([{ label: 'Specs', url: '/site/pages/specs' }, { label: 'Compliance', url: '/site/pages/compliance' }, { label: 'Projects', url: '/site/portfolio' }]),
  footer: nav([{ label: 'Specs', url: '/site/pages/specs' }, { label: 'Compliance', url: '/site/pages/compliance' }]),
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'fullbleed', props: { heading: 'Electric Mobility Built for Regulated Markets', subheading: 'Motor, battery and controller specified per market — with the test reports your importer will ask for.', ctaLabel: 'Request Specs', ctaUrl: '/site/contact', bgImage: img('em-hero', 1600, 900) } },
        { type: 'features', variant: 'grid-2', props: { heading: 'What Decides the Order', items: [{ title: 'Battery', desc: 'Cell brand, capacity and BMS stated openly — this is what your certifier looks at first.' }, { title: 'Motor & controller', desc: 'Rated power matched to the class your market allows.' }, { title: 'Certification path', desc: 'Testing to EN 15194, UL 2849 or your local standard arranged before shipment.' }, { title: 'Spare parts', desc: 'Parts availability agreed up front, so your warranty claims do not stall.' }] } },
        { type: 'stats', variant: 'row', props: { heading: 'Configurable Per Order', items: [{ label: 'Voltage', value: '36V / 48V' }, { label: 'Motor', value: 'Hub / Mid' }, { label: 'Frame', value: 'Alloy / Steel' }, { label: 'Display', value: 'LCD / LED' }] } },
        { type: 'productGrid', variant: 'featured', props: { heading: 'Models' } },
        { type: 'cta', variant: 'split-image', props: { heading: 'Importing into a regulated market?', body: 'Tell us the destination and we map the testing path before you commit.', buttonLabel: 'Talk to Engineering', buttonUrl: '/site/contact', image: img('em-cta') } },
      ],
      pool: [
        { type: 'faq', variant: 'accordion', props: { heading: 'Importer Questions', items: [{ q: 'Who is responsible for certification?', a: 'We arrange testing to the standard you name. The importer of record carries the market obligations — we make sure you know which is which before shipping.' }, { q: 'Can batteries ship with the vehicles?', a: 'Depends on route and packing. We confirm both before booking rather than discovering it at the port.' }] } },
        { type: 'features', variant: 'grid-3', props: { heading: 'After-Sales', items: [{ title: 'Spare parts', desc: 'Availability agreed before launch.' }, { title: 'Service manual', desc: 'In your language.' }, { title: 'Warranty terms', desc: 'Written into the contract.' }] } },
        { type: 'imageText', variant: 'image-left', props: { heading: 'Configure before you certify', body: 'Motor rating and battery capacity decide which class your product falls into. Fixing them first avoids certifying a product you cannot sell.', image: img('em-conf') } },
        { type: 'steps', variant: 'vertical', props: { heading: 'Project Timeline', items: [{ title: 'Spec fixed', desc: 'Class and market confirmed' }, { title: 'Sample', desc: 'Ride and function check' }, { title: 'Certification', desc: 'Testing to your standard' }, { title: 'Production', desc: 'With spare parts package' }] } },
      ],
      poolPick: 2,
    },
    {
      title: 'Specs', slug: 'specs',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Technical Specifications', subheading: 'The configurable parts of every build.' } },
        { type: 'features', variant: 'list-rows', props: { items: [{ title: 'Battery pack', desc: 'Cell brand, capacity, BMS and charger listed per model.' }, { title: 'Drivetrain', desc: 'Hub or mid motor, rated power, torque sensor options.' }, { title: 'Frame & fork', desc: 'Alloy or steel, suspension options, load rating.' }, { title: 'Electronics', desc: 'Display, lighting, connectivity and firmware options.' }] } },
      ],
    },
    {
      title: 'Compliance', slug: 'compliance',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Compliance & Testing', subheading: 'What we prepare, and what stays with you as the importer.' } },
        // 明确区分"我们能配合什么"和"进口方自己要做什么" —— 不含糊其辞地暗示我们全包。
        { type: 'features', variant: 'grid-2', props: { items: [{ title: 'Testing we arrange', desc: 'Battery, electrical safety and vehicle-level testing to the standard your market names.' }, { title: 'Documents we supply', desc: 'Test reports, battery data sheets and packing documentation for customs.' }, { title: 'What stays with you', desc: 'Importer obligations, local registration and market surveillance remain with the importer of record.' }, { title: 'Shipping restrictions', desc: 'Lithium battery shipping is regulated — we confirm the route and packing before booking.' }] } },
      ],
    },
    contactPage('the model, destination market and quantity'),
  ],
};

// ⑦ 玩具 —— 安全认证是准入门槛,年龄段决定整个测试方案。
const TOYS: Blueprint = {
  key: 'b2b-toys',
  label: '玩具 / 童品',
  fit: '玩具、童品,安全认证与年龄分级是核心',
  fitKeywords: ['玩具', '童品', '毛绒', '积木', '益智', 'toy', 'plush', 'kids', 'children', 'game'],
  modules: ['products', 'quote', 'priceTier', 'portfolio', 'blog', 'pages', 'forms'],
  defaultSkin: 'bold-studio',
  header: nav([{ label: 'Safety', url: '/site/pages/safety' }, { label: 'Custom Work', url: '/site/portfolio' }]),
  footer: nav([{ label: 'Safety', url: '/site/pages/safety' }, { label: 'Custom Work', url: '/site/portfolio' }]),
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'fullbleed', props: { heading: 'Toys That Clear Safety Review the First Time', subheading: 'Age grading, material choice and testing planned before tooling — not discovered at inspection.', ctaLabel: 'Start a Project', ctaUrl: '/site/contact', bgImage: img('toy-hero', 1600, 900) } },
        { type: 'features', variant: 'grid-2', props: { heading: 'Where Toy Orders Go Wrong', items: [{ title: 'Age grading decided late', desc: 'Age group drives small-parts and testing rules. We fix it at the brief, not at inspection.' }, { title: 'Material swapped mid-run', desc: 'Materials are locked to the approved sample; any substitution comes back to you for sign-off.' }, { title: 'Testing planned after tooling', desc: 'Testing to EN 71, ASTM F963 or CPSIA is scoped before tooling is cut.' }, { title: 'Packaging fails the warning rules', desc: 'Warning marks and packaging text checked against the destination market.' }] } },
        { type: 'gallery', variant: 'bento', props: { heading: 'Recent Work', images: [img('toy-1', 800, 800), img('toy-2', 600, 800), img('toy-3', 800, 600), img('toy-4', 600, 600), img('toy-5', 800, 700)] } },
        { type: 'productGrid', variant: 'grid', props: { heading: 'Catalog' } },
        { type: 'cta', variant: 'band', props: { heading: 'Have a concept or a sample?', body: 'Send it with your target age group and market.', buttonLabel: 'Get a Quote', buttonUrl: '/site/contact' } },
      ],
      pool: [
        { type: 'features', variant: 'grid-3', props: { heading: 'Packaging & Retail', items: [{ title: 'Retail box', desc: 'Printed with the required warning marks.' }, { title: 'Display units', desc: 'Counter and floor display options.' }, { title: 'Multi-market text', desc: 'Packaging text per destination.' }] } },
        { type: 'imageText', variant: 'image-right', props: { heading: 'From sketch to sample', body: 'Send a drawing, a photo or a competitor product. We come back with a 3D print or a hand sample before any tooling is cut.', image: img('toy-sketch') } },
        { type: 'steps', variant: 'vertical', props: { heading: 'Tooling Workflow', items: [{ title: 'Design freeze', desc: 'Including age grading' }, { title: '3D print', desc: 'Check shape and scale' }, { title: 'Tooling', desc: 'Cut after sign-off' }, { title: 'T1 sample', desc: 'First shots for approval' }] } },
        { type: 'faq', variant: 'two-column', props: { heading: 'Questions Buyers Ask', items: [{ q: 'Can you do audits?', a: 'Third-party factory audits such as BSCI or Sedex can be arranged when your retailer requires one.' }, { q: 'What lead time should I plan?', a: 'Tooling dominates the first order. Tell us your on-shelf date and we work backwards from it.' }] } },
      ],
      poolPick: 2,
    },
    {
      title: 'Safety', slug: 'safety',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Safety & Testing', subheading: 'How testing is scoped, and who signs off on what.' } },
        { type: 'steps', variant: 'vertical', props: { heading: 'Testing Workflow', items: [{ title: 'Age group fixed', desc: 'Determines small parts, sharp edges and mechanical rules' }, { title: 'Materials locked', desc: 'Against the approved sample' }, { title: 'Third-party testing', desc: 'To EN 71 / ASTM F963 / CPSIA as your market requires' }, { title: 'Report issued', desc: 'Before shipment, in your name or ours as agreed' }] } },
        { type: 'faq', variant: 'accordion', props: { items: [{ q: 'Do you hold the test reports?', a: 'Reports can be issued in your name or ours — tell us which, because it affects who can rely on them in your market.' }, { q: 'What if a material has to change?', a: 'Any substitution comes back to you for sign-off, because it can invalidate the existing test report.' }] } },
      ],
    },
    contactPage('the product, target age group and destination market'),
  ],
};

// ⑧ 包装 —— 几乎全定制:结构、工艺、起订量、打样。
const PACKAGING: Blueprint = {
  key: 'b2b-packaging',
  label: '包装 / 印刷',
  fit: '纸盒、软包装、印刷品,以结构与工艺定制为主',
  fitKeywords: ['包装', '纸盒', '印刷', '彩盒', '标签', '软包装', 'packaging', 'carton', 'printing', 'label', 'box'],
  modules: ['products', 'quote', 'priceTier', 'portfolio', 'blog', 'pages', 'forms'],
  defaultSkin: 'corp-calm',
  header: nav([{ label: 'Processes', url: '/site/pages/processes' }, { label: 'Custom Work', url: '/site/portfolio' }]),
  footer: nav([{ label: 'Processes', url: '/site/pages/processes' }, { label: 'Custom Work', url: '/site/portfolio' }]),
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'centered', props: { heading: 'Packaging Built Around Your Product', subheading: 'Structure, material and print finish quoted together — send dimensions or the product itself.', ctaLabel: 'Request a Dieline', ctaUrl: '/site/contact' } },
        { type: 'features', variant: 'grid-3', props: { heading: 'What We Quote', items: [{ title: 'Structure', desc: 'Dieline designed or adapted from your existing pack.' }, { title: 'Material', desc: 'Board grade, corrugation and film specified per use case.' }, { title: 'Finish', desc: 'Offset, digital, foil, emboss, spot UV and soft-touch.' }] } },
        { type: 'steps', variant: 'horizontal', props: { heading: 'From Dimensions to Delivery', items: [{ title: 'Dimensions', desc: 'Or the product to measure' }, { title: 'Dieline', desc: 'Structure proof for approval' }, { title: 'Print proof', desc: 'Colour sign-off before the run' }, { title: 'Production', desc: 'Run and flat-pack shipping' }] } },
        { type: 'gallery', variant: 'grid', props: { heading: 'Work Samples', images: [img('pk-1', 700, 700), img('pk-2', 700, 700), img('pk-3', 700, 700), img('pk-4', 700, 700)] } },
        { type: 'cta', variant: 'boxed', props: { heading: 'Know your dimensions?', body: 'Send them with your run quantity and we come back with a dieline and price.', buttonLabel: 'Get a Quote', buttonUrl: '/site/contact' } },
      ],
      pool: [
        { type: 'faq', variant: 'accordion', props: { heading: 'Before You Order', items: [{ q: 'Can you match a colour exactly?', a: 'We match to Pantone with a printed proof. Screen colours are not a reliable reference — always sign off on the physical proof.' }, { q: 'What is the minimum run?', a: 'It depends on print method: digital runs go far lower than offset. We quote both so you can see the crossover.' }] } },
        { type: 'features', variant: 'grid-3', props: { heading: 'Prototyping', items: [{ title: 'White mock-up', desc: 'Check structure and fit.' }, { title: 'Printed proof', desc: 'Check colour and finish.' }, { title: 'Drop test', desc: 'Check it survives shipping.' }] } },
        { type: 'imageText', variant: 'image-left', props: { heading: 'Send the product, not just the dimensions', body: 'Fit problems usually come from what the drawing left out. If you can send a unit, we design around the real thing.', image: img('pk-fit') } },
        { type: 'steps', variant: 'vertical', props: { heading: 'Colour Approval', items: [{ title: 'Digital proof', desc: 'Layout and text check' }, { title: 'Printed proof', desc: 'Colour sign-off' }, { title: 'Press check', desc: 'Optional, on long runs' }] } },
      ],
      poolPick: 2,
    },
    {
      title: 'Processes', slug: 'processes',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Materials & Print Processes', subheading: 'What each choice does to unit cost and lead time.' } },
        { type: 'features', variant: 'alternating', props: { items: [{ title: 'Board & corrugation', desc: 'Grade and flute chosen for stacking strength and shipping method, not just appearance.' }, { title: 'Print method', desc: 'Offset for long runs, digital for short runs and versioning — the crossover point depends on your quantity.' }, { title: 'Finishes', desc: 'Foil, emboss, spot UV and soft-touch, each with its own tooling and minimum.' }, { title: 'Recycled & FSC stock', desc: 'Recycled and certified stock available; certification passes through the mill, and we supply the chain of custody documents.' }] } },
      ],
    },
    contactPage('the dimensions, material and run quantity'),
  ],
};

// ⑨ 机械 —— 大额低频:参数、案例、售后决定成交,不是价格。
const MACHINERY: Blueprint = {
  key: 'b2b-machinery',
  label: '机械 / 设备',
  fit: '机械设备,大额低频,重参数、案例与售后',
  fitKeywords: ['机械', '设备', '生产线', '自动化', '数控', 'machine', 'machinery', 'equipment', 'production line', 'automation'],
  modules: ['products', 'quote', 'portfolio', 'blog', 'pages', 'forms'],
  defaultSkin: 'pro-blue',
  header: nav([{ label: 'Projects', url: '/site/portfolio' }, { label: 'Service', url: '/site/pages/service' }]),
  footer: nav([{ label: 'Projects', url: '/site/portfolio' }, { label: 'Service', url: '/site/pages/service' }]),
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'split', props: { heading: 'Production Equipment, Installed and Supported', subheading: 'Tell us your throughput and material. We size the machine, then show you where it already runs.', ctaLabel: 'Discuss Requirements', ctaUrl: '/site/contact' } },
        { type: 'features', variant: 'grid-2', props: { heading: 'What a Buyer Needs Before Signing', items: [{ title: 'Sized to your output', desc: 'Throughput, material and shift pattern drive the configuration.' }, { title: 'Seen it running', desc: 'Video of the machine on your material, or a visit to a running installation.' }, { title: 'Installation & training', desc: 'Commissioning and operator training scoped in the quotation, not added later.' }, { title: 'Spare parts', desc: 'Wear-part list and lead times agreed before purchase.' }] } },
        { type: 'video', variant: 'default', props: { url: '', caption: 'Machine running on customer material — replace with your own footage.' } },
        { type: 'productGrid', variant: 'featured', props: { heading: 'Equipment Range' } },
        { type: 'cta', variant: 'band', props: { heading: 'Know your target output?', body: 'Send throughput, material and available floor space.', buttonLabel: 'Request Sizing', buttonUrl: '/site/contact' } },
      ],
      pool: [
        { type: 'faq', variant: 'accordion', props: { heading: 'Before Purchase', items: [{ q: 'Can we see it running on our material?', a: 'Send a material sample and we run it before shipment, on video or with you present. This is the single best way to avoid a mismatch.' }, { q: 'What voltage and standards do you build to?', a: 'Tell us the destination — voltage, frequency and safety standard are set before build, not adapted after arrival.' }] } },
        { type: 'features', variant: 'grid-3', props: { heading: 'Documentation', items: [{ title: 'Manuals', desc: 'Operation and maintenance in your language.' }, { title: 'Electrical drawings', desc: 'For your maintenance team.' }, { title: 'Parts list', desc: 'With wear intervals.' }] } },
        { type: 'imageText', variant: 'image-right', props: { heading: 'Sized to your throughput, not our catalog', body: 'Give us target output per shift and the material spec. We size the machine to that instead of selling you the model we have in stock.', image: img('mc-size') } },
        { type: 'stats', variant: 'boxed', props: { heading: 'Configurable', items: [{ label: 'Output', value: 'Per your spec' }, { label: 'Voltage', value: 'Per market' }, { label: 'Automation', value: 'Manual to inline' }, { label: 'Footprint', value: 'Layout planned' }] } },
      ],
      poolPick: 2,
    },
    {
      title: 'Service', slug: 'service',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Installation & After-Sales', subheading: 'The part of a machine purchase that decides whether you buy again.' } },
        { type: 'steps', variant: 'vertical', props: { items: [{ title: 'Pre-shipment run-off', desc: 'Machine tested on your material before it ships' }, { title: 'Installation', desc: 'On-site or remote commissioning as agreed' }, { title: 'Operator training', desc: 'Handover with documentation in your language' }, { title: 'Parts & support', desc: 'Wear parts stocked, response time agreed in writing' }] } },
      ],
    },
    contactPage('your throughput, material and floor space'),
  ],
};

// ⑩ 电动工具 —— 贴牌为主:电池平台、认证、售后备件。
const POWERTOOLS: Blueprint = {
  key: 'b2b-powertools',
  label: '电动工具',
  fit: '电动工具,贴牌为主,重电池平台与认证',
  fitKeywords: ['电动工具', '电钻', '角磨', '锂电工具', 'power tool', 'drill', 'grinder', 'cordless', 'toolkit'],
  modules: ['products', 'quote', 'customerGroup', 'priceTier', 'blog', 'pages', 'forms'],
  defaultSkin: 'tech-dark',
  header: nav([{ label: 'Platforms', url: '/site/pages/platforms' }, { label: 'Private Label', url: '/site/pages/private-label' }]),
  footer: nav([{ label: 'Platforms', url: '/site/pages/platforms' }, { label: 'Private Label', url: '/site/pages/private-label' }]),
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'fullbleed', props: { heading: 'Cordless Tools Under Your Own Brand', subheading: 'One battery platform across the range, certified for your market, with parts you can still buy in three years.', ctaLabel: 'Request the Range', ctaUrl: '/site/contact', bgImage: img('pt-hero', 1600, 900) } },
        { type: 'features', variant: 'grid-2', props: { heading: 'What Makes a Tool Range Sell', items: [{ title: 'One battery platform', desc: 'Shared batteries across the range — the reason customers buy the second tool from you.' }, { title: 'Brushless options', desc: 'Brushed and brushless versions of the same tool, priced separately.' }, { title: 'Market certification', desc: 'Testing to CE, GS or UL arranged for the market you sell into.' }, { title: 'Service parts', desc: 'Carbon brushes, chucks and switches available after launch.' }] } },
        { type: 'stats', variant: 'boxed', props: { heading: 'Range at a Glance', items: [{ label: 'Voltage', value: '12V / 20V' }, { label: 'Motor', value: 'Brushed / Brushless' }, { label: 'Battery', value: '2.0–5.0Ah' }, { label: 'Branding', value: 'Full private label' }] } },
        { type: 'productGrid', variant: 'grid', props: { heading: 'Tool Range' } },
        { type: 'cta', variant: 'band', props: { heading: 'Launching a tool line?', body: 'Tell us the market and the tools you want in the first wave.', buttonLabel: 'Get a Quote', buttonUrl: '/site/contact' } },
      ],
      pool: [
        { type: 'faq', variant: 'accordion', props: { heading: 'Private Label Questions', items: [{ q: 'How many tools should a first range have?', a: 'Enough to make the battery platform worth buying into — usually a drill, an impact driver and one saw. We can advise based on your channel.' }, { q: 'Can we add tools later?', a: 'Yes, as long as they share the battery platform. That is the main reason to fix the platform before the first order.' }] } },
        { type: 'features', variant: 'grid-3', props: { heading: 'Packaging Options', items: [{ title: 'Blow-moulded case', desc: 'Retail-ready presentation.' }, { title: 'Tool bag', desc: 'Lower cost, lighter shipping.' }, { title: 'Bare tool', desc: 'For battery-platform upsell.' }] } },
        { type: 'imageText', variant: 'image-left', props: { heading: 'Certification in whose name?', body: 'Decide early whether test certificates are issued to you or to us. It determines who can legally place the product on the market.', image: img('pt-cert') } },
        { type: 'steps', variant: 'vertical', props: { heading: 'Launch Sequence', items: [{ title: 'Platform chosen', desc: 'Voltage and battery' }, { title: 'Range selected', desc: 'First-wave tools' }, { title: 'Branding', desc: 'Colour, logo, packaging' }, { title: 'Certification', desc: 'For your market' }] } },
      ],
      poolPick: 2,
    },
    {
      title: 'Platforms', slug: 'platforms',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Battery Platforms', subheading: 'Pick the platform first — it decides what the range can become.' } },
        { type: 'features', variant: 'grid-2', props: { items: [{ title: '12V platform', desc: 'Compact tools, lighter duty, lower price point.' }, { title: '20V platform', desc: 'Full range coverage, the volume seller in most markets.' }, { title: 'Battery & charger', desc: 'Cell brand and charger spec stated openly — this is what your certifier examines.' }, { title: 'Cross-compatibility', desc: 'Batteries shared across the range, which is what drives repeat purchase.' }] } },
      ],
    },
    {
      title: 'Private Label', slug: 'private-label',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Private Label Programme', subheading: 'What is yours, what is ours, and what it costs to change.' } },
        { type: 'faq', variant: 'accordion', props: { items: [{ q: 'Can we change the housing colour and logo?', a: 'Yes. Colour and logo are standard private-label changes. Mould changes to the housing shape are a separate tooling cost, quoted up front.' }, { q: 'Who owns the certification?', a: 'Tell us whether the certificate should be issued in your name or ours — it affects who can place the product on the market.' }, { q: 'How long are service parts available?', a: 'Agree a parts availability period in writing at the start; it is easier to secure before the range launches than after.' }] } },
      ],
    },
    contactPage('the tools, target market and first-order quantity'),
  ],
};

// ⑪ 3C 电子 —— 方案 + 认证 + 量产周期,买家常带 BOM 来。
const ELECTRONICS: Blueprint = {
  key: 'b2b-electronics',
  label: '3C / 消费电子',
  fit: '消费电子与配件,方案、认证与量产周期是关键',
  fitKeywords: ['3c', '电子', '数码', '配件', '充电', '音频', 'electronic', 'consumer electronic', 'charger', 'audio', 'gadget', 'pcba'],
  modules: ['products', 'quote', 'customerGroup', 'portfolio', 'blog', 'pages', 'forms'],
  defaultSkin: 'tech-dark',
  header: nav([{ label: 'Solutions', url: '/site/pages/solutions' }, { label: 'Compliance', url: '/site/pages/compliance' }, { label: 'Projects', url: '/site/portfolio' }]),
  footer: nav([{ label: 'Solutions', url: '/site/pages/solutions' }, { label: 'Compliance', url: '/site/pages/compliance' }]),
  landingSlug: 'home',
  pages: [
    {
      title: 'Home', slug: 'home',
      blocks: [
        { type: 'hero', variant: 'split', props: { heading: 'Consumer Electronics From Reference Design to Retail Box', subheading: 'Bring a spec, a BOM or a competitor product. We come back with a build plan, a certification path and a price.', ctaLabel: 'Send Your Spec', ctaUrl: '/site/contact' } },
        { type: 'features', variant: 'grid-2', props: { heading: 'How Projects Start', items: [{ title: 'From a reference design', desc: 'Fastest route to market when the function is standard.' }, { title: 'From your BOM', desc: 'We quote against your component list and flag anything with supply risk.' }, { title: 'From a benchmark product', desc: 'Send the product you want to match and we work backwards.' }, { title: 'Certification path first', desc: 'CE, FCC and RoHS testing scoped before tooling, not after the first container.' }] } },
        { type: 'steps', variant: 'horizontal', props: { heading: 'To Mass Production', items: [{ title: 'Spec & BOM', desc: 'Locked and quoted' }, { title: 'EVT / DVT sample', desc: 'Function and reliability' }, { title: 'Certification', desc: 'Testing for your market' }, { title: 'Mass production', desc: 'With packaging and retail box' }] } },
        { type: 'productGrid', variant: 'featured', props: { heading: 'Product Lines' } },
        { type: 'cta', variant: 'split-image', props: { heading: 'Have a spec or a sample?', body: 'Send it with your target market and volume.', buttonLabel: 'Start a Project', buttonUrl: '/site/contact', image: img('el-cta') } },
      ],
      pool: [
        { type: 'faq', variant: 'accordion', props: { heading: 'Project Questions', items: [{ q: 'Can you quote from our BOM?', a: 'Yes. We also flag components with long lead times or single-source risk, because that is what usually delays a launch.' }, { q: 'Who owns the tooling and firmware?', a: 'Agree it in writing at the start. Custom tooling and custom firmware can belong to you; reference designs stay ours.' }] } },
        { type: 'features', variant: 'grid-3', props: { heading: 'Packaging & Retail', items: [{ title: 'Retail box', desc: 'Printed to your artwork.' }, { title: 'Manuals', desc: 'Multi-language inserts.' }, { title: 'Accessories', desc: 'Cables and adapters bundled.' }] } },
        { type: 'imageText', variant: 'image-right', props: { heading: 'Component risk is the real schedule risk', body: 'We review your BOM for parts with long lead times or a single source, and propose alternates before the schedule depends on them.', image: img('el-bom') } },
        { type: 'steps', variant: 'vertical', props: { heading: 'Build Stages', items: [{ title: 'EVT', desc: 'Function proven' }, { title: 'DVT', desc: 'Design and reliability' }, { title: 'PVT', desc: 'Process proven at volume' }, { title: 'MP', desc: 'Mass production' }] } },
      ],
      poolPick: 2,
    },
    {
      title: 'Solutions', slug: 'solutions',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'What We Build', subheading: 'Categories where we already have working reference designs.' } },
        { type: 'features', variant: 'grid-3', props: { items: [{ title: 'Power & charging', desc: 'Chargers, power banks, cables and hubs.' }, { title: 'Audio', desc: 'Earbuds, speakers, headsets.' }, { title: 'Smart devices', desc: 'Connected accessories and sensors.' }] } },
      ],
    },
    {
      title: 'Compliance', slug: 'compliance',
      blocks: [
        { type: 'hero', variant: 'minimal', props: { heading: 'Certification & Testing', subheading: 'Scoped at the start of the project, because it decides tooling and BOM.' } },
        { type: 'features', variant: 'grid-2', props: { items: [{ title: 'Testing we arrange', desc: 'CE, FCC, RoHS and battery testing to the standard your market names.' }, { title: 'Documents supplied', desc: 'Test reports, declarations and technical files handed over with the shipment.' }, { title: 'Battery shipping', desc: 'Lithium cells are regulated in transit — we confirm packing and route before booking.' }, { title: 'What stays with you', desc: 'Importer obligations and market registration remain with the importer of record.' }] } },
      ],
    },
    contactPage('the product, target market and volume'),
  ],
};

export const INDUSTRY_BLUEPRINTS: Blueprint[] = [
  HARDWARE,
  COSMETICS,
  JEWELRY,
  BAGS,
  PET,
  EMOBILITY,
  TOYS,
  PACKAGING,
  MACHINERY,
  POWERTOOLS,
  ELECTRONICS,
];
