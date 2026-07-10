import { api, mediaSrc } from "@/lib/api";
import type { ProductDto, PublicPostListItem, FormFieldDef } from "@/lib/api";
import { priceFrom, formatPrice } from "@/lib/site/format";

// 插槽渲染上下文:当前页相对路径(表单回跳)、提交结果态(?sb_sent/?sb_err)、语言。
export interface SlotContext {
  tenantSlug: string;
  pagePath: string; // /site/pages/[slug]
  lang?: string;
  sent?: string; // 提交成功的 formSlug
  err?: string; // 提交失败的 formSlug
}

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

// 表单字段 → 原生 HTML 控件(无 JS)。label/key/options 全转义。
function renderField(f: FormFieldDef): string {
  const key = escapeHtml(f.key);
  const label = escapeHtml(f.label || f.key);
  const req = f.required ? " required" : "";
  const id = `sb-f-${key}`;
  let control: string;
  if (f.type === "textarea") {
    control = `<textarea id="${id}" name="${key}" rows="4"${req}></textarea>`;
  } else if (f.type === "select") {
    const opts = (f.options ?? [])
      .map((o) => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`)
      .join("");
    control = `<select id="${id}" name="${key}"${req}><option value="">—</option>${opts}</select>`;
  } else {
    const t = f.type === "email" ? "email" : f.type === "tel" ? "tel" : "text";
    control = `<input id="${id}" name="${key}" type="${t}"${req}>`;
  }
  return `<label class="sb-form-field" for="${id}"><span class="sb-form-label">${label}${f.required ? " *" : ""}</span>${control}</label>`;
}

// contactForm / quoteForm 插槽:渲染原生 <form>(POST 到 web route handler → PRG)。
// 无 JS;经 ?sb_sent/?sb_err 显示成功/失败态。props.formSlug 指定后台哪个表单。
async function renderContactForm(
  ctx: SlotContext,
  props: Record<string, unknown>,
): Promise<string> {
  const formSlug = typeof props.formSlug === "string" ? props.formSlug.trim() : "";
  if (!formSlug) return "";
  if (ctx.sent === formSlug) {
    return `<section class="sb-slot sb-form">${headingHtml(props)}<div class="sb-form-ok">✓ 提交成功,我们会尽快与你联系。</div></section>`;
  }
  let form;
  try {
    form = await api.getPublicForm(formSlug, ctx.tenantSlug);
  } catch {
    return "";
  }
  const errBanner =
    ctx.err === formSlug
      ? `<div class="sb-form-err">✗ 提交失败,请检查必填项后重试。</div>`
      : "";
  const fieldsHtml = (form.fields ?? []).map(renderField).join("");
  const submitLabel = escapeHtml(
    typeof props.submitLabel === "string" ? props.submitLabel : "提交",
  );
  return (
    `<section class="sb-slot sb-form">${headingHtml(props)}${errBanner}` +
    `<form class="sb-form-el" method="post" action="/site/forms/${escapeHtml(formSlug)}/submit-native">` +
    `<input type="hidden" name="_next" value="${escapeHtml(ctx.pagePath)}">` +
    fieldsHtml +
    `<button type="submit" class="sb-form-submit">${submitLabel}</button>` +
    `</form></section>`
  );
}

async function renderOneSlot(tag: string, ctx: SlotContext): Promise<string> {
  const block = attr(tag, "data-sb-block");
  const props = parseProps(attr(tag, "data-sb-props"));
  switch (block) {
    case "productGrid":
      return renderProductGrid(ctx.tenantSlug, props, ctx.lang);
    case "blogList":
      return renderBlogList(ctx.tenantSlug, props, ctx.lang);
    case "contactForm":
    case "quoteForm": // 均为 formSlug 驱动的原生表单(quoteForm=询价用途,同机制)
      return renderContactForm(ctx, props);
    default:
      return ""; // 未知 → 清空,不报错
  }
}

// custom 页 body HTML 内的插槽占位 → 静态区块 HTML。无插槽原样返回。
export async function renderCustomSlots(
  html: string,
  ctx: SlotContext,
): Promise<string> {
  const matches = [...html.matchAll(SLOT_RE)];
  if (matches.length === 0) return html;
  const rendered = await Promise.all(
    matches.slice(0, MAX_SLOTS).map((m) => renderOneSlot(m[0], ctx)),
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
