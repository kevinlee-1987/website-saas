// 前台站点「外壳」多语言:导航回退项、表单/询价/客服/页脚等硬编码框架文案。
// 与「内容多语言」(产品/文章/页面的 translations)分离——这里只翻译站点外壳 UI。
// 语言来自 SiteLangProvider 当前 lang(?lang= > localStorage > defaultLocale)。
// 字典外的语言码回退到 en(国际默认);字典缺键回退到 en,再退到 key 本身。

type Dict = Record<string, string>;

const ZH: Dict = {
  "nav.products": "产品",
  "nav.blog": "博客",
  "nav.portfolio": "案例",
  "nav.contact": "联系我们",
  // 采购方进站后要找的第一件事就是"怎么联系你"。这个 CTA 全站常驻,
  // 措辞用"获取报价"而不是"联系我们" —— 前者说清了他能得到什么。
  "nav.quote": "获取报价",
  "nav.menu": "菜单",
  "contact.title": "联系我们",
  "contact.lead": "告诉我们你要采购什么、数量多少,我们会在一个工作日内回复报价。",
  "contact.formTitle": "发送询价",
  "contact.noForm": "请通过下方联系方式与我们取得联系。",
  "contact.company": "公司信息",
  "contact.browse": "先看看产品",
  "footer.ctaTitle": "有采购需求?",
  "footer.ctaLead": "把规格和数量发给我们,一个工作日内回复报价。",
  "lang.label": "语言",
  "lang.select": "选择语言",
  "footer.poweredBy": "由 Site Builder 提供支持",

  "common.all": "全部",
  "common.loadError": "加载失败：{error}",
  "common.prev": "上一页",
  "common.next": "下一页",
  "common.pageOf": "第 {page} / {total} 页",

  "home.heroTitle": "{name} · 为全球买家提供工厂直供",
  "home.heroSubtitle": "从打样到批量生产，按你的规格交付。发来图纸或样品，我们在一个工作日内回复报价。",
  "home.browseProducts": "浏览产品",
  "home.readBlog": "阅读博客",
  // 首屏下方的事实条:数字全部来自库里的真实计数,没有内容就整条不出现。
  // 不写"15 年经验""服务 30 国"这类我们无从验证的话 —— 展示站可以朴素,不能撒谎。
  "home.statProducts": "在售产品",
  "home.statPosts": "行业文章",
  "home.featured": "精选产品",
  "home.viewAll": "查看全部 →",
  "home.emptyProducts": "暂无已发布的产品。",
  "home.latestPosts": "最新文章",
  "home.allPosts": "全部文章 →",
  "home.emptyPosts": "暂无已发布的文章。",

  "products.title": "产品目录",
  "products.subtitle": "按分类筛选，点击产品查看详情并发起询价。",
  "products.emptyTitle": "没有匹配的产品",
  "products.emptyFiltered": "试试切换到其他分类或查看全部。",
  "products.emptyNone": "该站点暂未发布任何产品。",

  "blog.title": "博客",
  "blog.subtitle": "行业洞察、采购指南与公司动态。",
  "blog.emptyTitle": "还没有文章",
  "blog.emptyNone": "该站点暂未发布任何文章。",

  "product.notFound": "产品未找到",
  "product.breadcrumb": "产品",
  "product.colImage": "图",
  "product.colAttrs": "属性",
  "product.colPrice": "单价",
  "product.specs": "规格参数",
  "product.documents": "文档 / 规格书",
  "product.moq": "MOQ",
  "product.leadTime": "交期",
  "product.priceFrom": "起订价",
  "product.detail": "查看详情",
  "product.inquiry": "发起询价",
  "product.inquiryHint": "填写联系方式与意向数量，我们会尽快回复正式报价。",

  "gallery.byVariant": "按规格查看",

  "quote.nameRequired": "请填写姓名",
  "quote.emailRequired": "请填写有效邮箱",
  "quote.qtyRequired": "请填写有效数量",
  "quote.submitted": "询价已提交，我们会尽快联系你",
  "quote.submittedTitle": "询价已提交 ✓",
  "quote.submittedThanks": "感谢你的咨询，{name}。我们会通过 {email} 与你联系。",
  "quote.again": "再发起一条",
  "quote.name": "姓名",
  "quote.namePlaceholder": "你的姓名",
  "quote.email": "邮箱",
  "quote.incoterm": "贸易术语 (Incoterm)",
  "quote.qty": "意向数量",
  "quote.qtyPlaceholder": "数量",
  "quote.submit": "提交询价",

  "chat.greeting": "您好！有任何产品、起订量或报价问题，欢迎随时咨询。",
  "chat.received": "已收到您的问题，请直接留言询价，我们会尽快回复。",
  "chat.error": "网络似乎不太稳定，请稍后再试，或直接留言询价。",
  "chat.open": "打开客服",
  "chat.close": "关闭客服",
  "chat.title": "在线客服",
  "chat.closeBtn": "关闭",
  "chat.typing": "正在输入…",
  "chat.placeholder": "输入问题，如：起订量多少？",
  "chat.send": "发送",
  "chat.stop": "停止",

  "form.submitted": "提交成功 ✓",
  "form.submittedHint": "感谢你的提交，我们会尽快与你联系。",
  "form.selectPlaceholder": "请选择…",
  "form.again": "再填一次",
  "form.submitBtn": "提交",
  "form.fieldRequired": "请填写「{label}」",
  "form.emailInvalid": "「{label}」邮箱格式不正确",

  "post.readMore": "阅读全文",
  "post.notFound": "文章未找到",
  "page.notFound": "页面未找到",
};

const EN: Dict = {
  "nav.products": "Products",
  "nav.blog": "Blog",
  "nav.portfolio": "Projects",
  "nav.contact": "Contact",
  "nav.quote": "Request a Quote",
  "nav.menu": "Menu",
  "contact.title": "Contact Us",
  "contact.lead": "Tell us what you need and the quantity. We reply with a quote within one business day.",
  "contact.formTitle": "Send an Inquiry",
  "contact.noForm": "Please reach us through the details below.",
  "contact.company": "Company",
  "contact.browse": "Browse products",
  "footer.ctaTitle": "Have a project in mind?",
  "footer.ctaLead": "Send us your specs and quantity — we reply within one business day.",
  "lang.label": "Language",
  "lang.select": "Select language",
  "footer.poweredBy": "Powered by Site Builder",

  "common.all": "All",
  "common.loadError": "Failed to load: {error}",
  "common.prev": "Previous",
  "common.next": "Next",
  "common.pageOf": "Page {page} / {total}",

  "home.heroTitle": "{name} · Factory-direct supply for global buyers",
  "home.heroSubtitle":
    "From sampling to bulk production, built to your spec. Send us a drawing or a sample and we reply with a quote within one business day.",
  "home.browseProducts": "Browse products",
  "home.readBlog": "Read blog",
  "home.statProducts": "Products",
  "home.statPosts": "Articles",
  "home.featured": "Featured products",
  "home.viewAll": "View all →",
  "home.emptyProducts": "No published products yet.",
  "home.latestPosts": "Latest posts",
  "home.allPosts": "All posts →",
  "home.emptyPosts": "No published posts yet.",

  "products.title": "Products",
  "products.subtitle": "Filter by category; click a product for details and to request a quote.",
  "products.emptyTitle": "No matching products",
  "products.emptyFiltered": "Try another category or view all.",
  "products.emptyNone": "This site hasn't published any products yet.",

  "blog.title": "Blog",
  "blog.subtitle": "Industry insights, sourcing guides, and company news.",
  "blog.emptyTitle": "No posts yet",
  "blog.emptyNone": "This site hasn't published any posts yet.",

  "product.notFound": "Product not found",
  "product.breadcrumb": "Products",
  "product.colImage": "Image",
  "product.colAttrs": "Attributes",
  "product.colPrice": "Unit price",
  "product.specs": "Specifications",
  "product.documents": "Documents",
  "product.moq": "MOQ",
  "product.leadTime": "Lead time",
  "product.priceFrom": "From",
  "product.detail": "View details",
  "product.inquiry": "Request a quote",
  "product.inquiryHint":
    "Share your contact and target quantity — we'll reply with a formal quote shortly.",

  "gallery.byVariant": "View by variant",

  "quote.nameRequired": "Please enter your name",
  "quote.emailRequired": "Please enter a valid email",
  "quote.qtyRequired": "Please enter a valid quantity",
  "quote.submitted": "Inquiry submitted — we'll be in touch soon",
  "quote.submittedTitle": "Inquiry submitted ✓",
  "quote.submittedThanks": "Thanks for reaching out, {name}. We'll contact you at {email}.",
  "quote.again": "Send another",
  "quote.name": "Name",
  "quote.namePlaceholder": "Your name",
  "quote.email": "Email",
  "quote.incoterm": "Incoterm",
  "quote.qty": "Target quantity",
  "quote.qtyPlaceholder": "Quantity",
  "quote.submit": "Submit inquiry",

  "chat.greeting": "Hi! Ask us anything about products, MOQ, or quotes.",
  "chat.received": "Got your question — leave an inquiry and we'll reply soon.",
  "chat.error": "Network seems unstable — please try again later, or leave an inquiry.",
  "chat.open": "Open chat",
  "chat.close": "Close chat",
  "chat.title": "Live chat",
  "chat.closeBtn": "Close",
  "chat.typing": "Typing…",
  "chat.placeholder": "Type a question, e.g. What's the MOQ?",
  "chat.send": "Send",
  "chat.stop": "Stop",

  "form.submitted": "Submitted ✓",
  "form.submittedHint": "Thanks for your submission — we'll be in touch soon.",
  "form.selectPlaceholder": "Select…",
  "form.again": "Submit another",
  "form.submitBtn": "Submit",
  "form.fieldRequired": 'Please fill in "{label}"',
  "form.emailInvalid": '"{label}" is not a valid email',

  "post.readMore": "Read more",
  "post.notFound": "Post not found",
  "page.notFound": "Page not found",
};

const STRINGS: Record<string, Dict> = { zh: ZH, en: EN };

// 纯函数:按 lang 取外壳文案。lang 不在字典 → en;键缺失 → en → key 本身。
// vars 用于 {name}/{email} 这类占位替换。
export function st(lang: string | undefined, key: string, vars?: Record<string, string>): string {
  const dict = (lang && STRINGS[lang]) || STRINGS.en;
  let out = dict[key] ?? STRINGS.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) out = out.replace(`{${k}}`, v);
  }
  return out;
}
