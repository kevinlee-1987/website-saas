import { api, mediaSrc } from "@/lib/api";
import type { ProductDto, PublicPostListItem } from "@/lib/api";
import { priceFrom, formatPrice } from "@/lib/site/format";

// 动态区块插槽(P1):custom 页(无 JS 独立文档)里的 <div data-sb-block="..."></div> 占位,
// 服务端渲染成**静态 HTML**(不引入任何 JS,与 CSP script-src 'none' 兼容)嵌入。首批为
// 展示型:productGrid / blogList(取真实数据、全转义)。表单类(quoteForm/contactForm)需
// 原生表单提交 + 后端 PRG,归 P1b。未知/暂不支持的 block → 占位清空(不报错)。
//
// 安全:所有插入的数据一律 escapeHtml;slot 数量封顶 MAX_SLOTS(防单页触发过多取数)。
// 占位识别:仅匹配**空** <div data-sb-block="..."></div>(sanitize-html 已保留 data-sb-*)。

const MAX_SLOTS = 20;
const SLOT_RE = /<div\b[^>]*\bdata-sb-block="[^"]*"[^>]*>\s*<\/div>/gi;

function escapeHtml(s: string): string {
  return String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

// 从占位 div 开标签取某属性值(sanitize-html 输出为双引号)。
function attr(tag: string, name: string): string {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`, "i"));
  return m ? m[1] : "";
}

// data-sb-props 的值经 sanitize-html 后是 HTML 转义的 JSON。解转义 → JSON.parse;
// 失败或非对象 → {}。
function parseProps(raw: string): Record<string, unknown> {
  if (!raw) return {};
  const decoded = raw
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
  try {
    const v = JSON.parse(decoded);
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

function clampInt(v: unknown, def: number, min: number, max: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function headingHtml(props: Record<string, unknown>): string {
  const h = typeof props.heading === "string" ? props.heading.trim() : "";
  return h ? `<h2 class="sb-slot-heading">${escapeHtml(h)}</h2>` : "";
}

async function renderProductGrid(
  tenantSlug: string,
  props: Record<string, unknown>,
  lang?: string,
): Promise<string> {
  const limit = clampInt(props.limit, 8, 1, 24);
  const category =
    typeof props.categorySlug === "string" ? props.categorySlug : undefined;
  let items: ProductDto[] = [];
  try {
    const res = await api.getPublicProducts({ tenantSlug, lang, category, pageSize: limit, page: 1 });
    items = res.items.slice(0, limit);
  } catch {
    items = [];
  }
  if (items.length === 0) return "";
  const cards = items
    .map((p) => {
      const img = mediaSrc(p.images?.[0]);
      const price = priceFrom(p);
      const priceHtml = price != null ? `<div class="sb-product-price">${escapeHtml(formatPrice(price))}</div>` : "";
      const imgHtml = img
        ? `<img class="sb-product-img" src="${escapeHtml(img)}" alt="${escapeHtml(p.title)}" loading="lazy">`
        : "";
      return (
        `<a class="sb-product-card" href="/site/products/${escapeHtml(p.slug)}">` +
        imgHtml +
        `<div class="sb-product-title">${escapeHtml(p.title)}</div>` +
        priceHtml +
        `</a>`
      );
    })
    .join("");
  return `<section class="sb-slot sb-product-grid">${headingHtml(props)}<div class="sb-product-grid-items">${cards}</div></section>`;
}

async function renderBlogList(
  tenantSlug: string,
  props: Record<string, unknown>,
  lang?: string,
): Promise<string> {
  const limit = clampInt(props.limit, 6, 1, 12);
  let items: PublicPostListItem[] = [];
  try {
    const res = await api.getPublicPosts({ tenantSlug, lang, pageSize: limit, page: 1 });
    items = res.items.slice(0, limit);
  } catch {
    items = [];
  }
  if (items.length === 0) return "";
  const cards = items
    .map((p) => {
      const img = mediaSrc(p.coverImage);
      const imgHtml = img
        ? `<img class="sb-post-img" src="${escapeHtml(img)}" alt="${escapeHtml(p.title)}" loading="lazy">`
        : "";
      const excerpt = p.excerpt ? `<p class="sb-post-excerpt">${escapeHtml(p.excerpt)}</p>` : "";
      return (
        `<a class="sb-post-card" href="/site/blog/${escapeHtml(p.slug)}">` +
        imgHtml +
        `<div class="sb-post-title">${escapeHtml(p.title)}</div>` +
        excerpt +
        `</a>`
      );
    })
    .join("");
  return `<section class="sb-slot sb-blog-list">${headingHtml(props)}<div class="sb-blog-list-items">${cards}</div></section>`;
}

async function renderOneSlot(tag: string, tenantSlug: string, lang?: string): Promise<string> {
  const block = attr(tag, "data-sb-block");
  const props = parseProps(attr(tag, "data-sb-props"));
  switch (block) {
    case "productGrid":
      return renderProductGrid(tenantSlug, props, lang);
    case "blogList":
      return renderBlogList(tenantSlug, props, lang);
    // quoteForm / contactForm 等交互块:需原生表单 + 后端 PRG,归 P1b。未知 → 清空。
    default:
      return "";
  }
}

// custom 页 body HTML 内的插槽占位 → 静态区块 HTML。无插槽原样返回。
export async function renderCustomSlots(
  html: string,
  tenantSlug: string,
  lang?: string,
): Promise<string> {
  const matches = [...html.matchAll(SLOT_RE)];
  if (matches.length === 0) return html;
  const rendered = await Promise.all(
    matches.slice(0, MAX_SLOTS).map((m) => renderOneSlot(m[0], tenantSlug, lang)),
  );
  let out = "";
  let last = 0;
  matches.forEach((m, i) => {
    out += html.slice(last, m.index);
    out += i < MAX_SLOTS ? rendered[i] : ""; // 超上限清空
    last = (m.index ?? 0) + m[0].length;
  });
  out += html.slice(last);
  return out;
}
