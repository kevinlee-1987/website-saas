import type { BlockType, BlockNode } from "@/lib/api";

// 新增区块时的初始 props(给出最小可见内容,避免空白预览)。
const DEFAULTS: Record<BlockType, Record<string, unknown>> = {
  hero: { heading: "标题文字", subheading: "" },
  richText: { markdown: "## 小标题\n\n正文内容…" },
  imageText: { heading: "图文标题", body: "", imageSide: "left" },
  features: { heading: "我们的优势", items: [{ title: "特性一", desc: "" }] },
  productGrid: { heading: "热门产品", categorySlug: "", limit: 8 },
  gallery: { images: [] },
  cta: { heading: "准备好了吗？", body: "", buttonLabel: "", buttonUrl: "" },
  contactForm: { heading: "联系我们", formSlug: "" },
  video: { url: "", caption: "" },
  carousel: { slides: [{ image: "", caption: "" }] },
  blogList: { heading: "最新文章", limit: 6 },
  testimonials: {
    heading: "客户评价",
    items: [{ quote: "合作非常顺畅，品质稳定。", author: "客户名", role: "" }],
  },
  faq: {
    heading: "常见问题",
    items: [{ q: "起订量是多少？", a: "" }],
  },
  pricing: {
    heading: "价格方案",
    plans: [
      {
        name: "基础版",
        price: "$0",
        period: "/月",
        features: "功能一\n功能二",
        ctaLabel: "开始",
        ctaUrl: "",
        highlighted: "no",
      },
    ],
  },
  team: {
    heading: "我们的团队",
    members: [{ name: "成员姓名", role: "", avatar: "", bio: "" }],
  },
  logoWall: { heading: "合作伙伴", logos: [{ image: "", name: "" }] },
  stats: {
    heading: "用数字说话",
    items: [
      { value: "10+", label: "年行业经验" },
      { value: "500+", label: "全球客户" },
      { value: "99%", label: "准时交付率" },
    ],
  },
  banner: { heading: "现在就开始合作", body: "", ctaLabel: "立即询价", ctaUrl: "", bgImage: "" },
  steps: {
    heading: "合作流程",
    items: [
      { title: "提交需求", desc: "" },
      { title: "方案报价", desc: "" },
      { title: "生产交付", desc: "" },
    ],
  },
  bento: {
    heading: "核心能力",
    items: [
      { title: "亮点一", desc: "", image: "" },
      { title: "亮点二", desc: "", image: "" },
      { title: "亮点三", desc: "", image: "" },
    ],
  },
};

export function defaultBlockProps(type: BlockType): Record<string, unknown> {
  return structuredClone(DEFAULTS[type] ?? {});
}

export function newBlock(type: BlockType): BlockNode {
  return { id: crypto.randomUUID(), type, props: defaultBlockProps(type) };
}
