import sanitizeHtml from 'sanitize-html';

// custom 页(整页自定义 HTML/CSS)消毒。作者虽为受信 ADMIN+,消毒仍强制 —— 纵深防御:
// 防手滑、防运营账号被盗后注入平台级 XSS、统一安全姿态。配合响应头 CSP `script-src 'none'` 双保险。
//
// 硬口径(对齐 Commander 审批 + theme token 白名单同等严格):
//  - 禁 <script>/<iframe>/<object>/<embed>/<base>/<meta>/<link>/<style> 及内联事件属性(on*)。
//  - 只允许 http/https/mailto/tel 协议(img 额外允许 data:);禁 javascript:/可执行 data:。
//  - form action 强制相对路径(防钓鱼外跳)。
//  - 保留插槽属性 data-sb-block/variant/props(供动态区块 SSR;否则消毒会顺手删掉致插槽失效)。
//  - CSS 剔除 @import / expression() / behavior / -moz-binding,外链 url() 中和为 about:blank(防外泄/追踪)。

const SLOT_ATTRS = ['data-sb-block', 'data-sb-variant', 'data-sb-props'];

// 版面/结构标签白名单(不含 script/style/iframe/link/meta/base/object/embed)。
// source 必须在这里列出:下面 allowedAttributes 给了它属性白名单,但标签不在本表里的话
// disallowedTagsMode:'discard' 会**静默**丢掉整个 <source> —— 仿站常见的
// <picture><source srcset=…webp><img></picture> 会在保存时无声无息地失去全部响应式图源。
const ALLOWED_TAGS = [
  'section', 'div', 'span', 'p', 'a', 'img', 'picture', 'source',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'colgroup', 'col',
  'header', 'footer', 'nav', 'main', 'article', 'aside', 'figure', 'figcaption',
  'blockquote', 'pre', 'code', 'strong', 'em', 'b', 'i', 'u', 's', 'small', 'sub', 'sup', 'mark',
  'br', 'hr', 'label', 'button', 'form', 'input', 'textarea', 'select', 'option',
];

// 内联 style 属性:保留(仿站需要)但中和危险构造。
function neutralizeInlineStyle(style: string): string {
  return style
    .replace(/expression\s*\(/gi, 'x-blocked(')
    .replace(/javascript\s*:/gi, 'blocked:')
    .replace(/behavior\s*:/gi, 'x-behavior:')
    .replace(/-moz-binding\s*:/gi, 'x-binding:')
    .replace(/@import[^;]*;?/gi, '');
}

export function sanitizeCustomHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    disallowedTagsMode: 'discard',
    allowedAttributes: {
      '*': ['class', 'id', 'style', 'title', 'role', 'lang', 'dir', ...SLOT_ATTRS],
      a: ['href', 'target', 'rel', 'name'],
      img: ['src', 'srcset', 'sizes', 'alt', 'width', 'height', 'loading', 'decoding'],
      source: ['src', 'srcset', 'sizes', 'type', 'media'],
      form: ['action', 'method'],
      input: ['type', 'name', 'placeholder', 'value', 'required', 'min', 'max', 'maxlength', 'pattern', 'checked'],
      textarea: ['name', 'placeholder', 'rows', 'cols', 'required', 'maxlength'],
      select: ['name', 'required', 'multiple'],
      option: ['value', 'selected'],
      button: ['type'],
      label: ['for'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'] },
    allowProtocolRelative: false,
    // aria-* 允许(a11y);data-sb-* 已在上方显式白名单,其余 data-* 一律剔除。
    allowedStyles: {},
    transformTags: {
      // form action 强制相对(仅 / 或 # 开头);外链 action 清空 → 提交回本页,防钓鱼外跳。
      form: (tagName, attribs) => {
        const action = attribs.action ?? '';
        const safe = /^[/#]/.test(action) ? action : '';
        return { tagName, attribs: { ...attribs, action: safe } };
      },
    },
    // 中和内联 style。
    exclusiveFilter: () => false,
    parser: { lowerCaseAttributeNames: true },
  }).replace(/style="([^"]*)"/gi, (_m, s: string) => `style="${neutralizeInlineStyle(s)}"`);
}

// CSS 消毒:剔除 @import / expression()/behavior/binding,外链 url() 中和为 about:blank。
export function sanitizeCustomCss(css: string): string {
  if (!css || typeof css !== 'string') return '';
  let out = css;
  // 🔴 关键(存储型 XSS 防线):customCss 会被注入进公开页的 <style> 原始文本上下文,
  // 一旦含 `</style` 即闭合标签逃逸 → 后续可注入 <script> 执行。合法 CSS 从不含 `</`,
  // 循环剔除所有 `</` 直到稳定(防 `<<//style` 之类的单次替换重构绕过)+ 剔注释定界。
  let prev: string;
  do {
    prev = out;
    out = out.replace(/<\//g, '');
  } while (out !== prev);
  out = out.replace(/<!--|-->/g, '');
  out = out.replace(/@import[^;]*;?/gi, ''); // 禁外部样式引入
  out = out.replace(/expression\s*\(/gi, 'x-blocked(');
  out = out.replace(/behavior\s*:/gi, 'x-behavior:');
  out = out.replace(/-moz-binding\s*:/gi, 'x-binding:');
  out = out.replace(/javascript\s*:/gi, 'blocked:');
  // 外链/协议相对 url() → about:blank(阻断数据外泄/追踪);相对与 data: 保留。
  out = out.replace(/url\(\s*(['"]?)\s*((?:https?:)?\/\/)[^)'"]*\1\s*\)/gi, 'url(about:blank)');
  return out;
}
