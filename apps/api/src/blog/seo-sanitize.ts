import { BadRequestException } from '@nestjs/common';

// SeoMeta.jsonLd / hreflang 是用户可控 JSON,写库前必须白名单清洗:
//   - 防原型污染(__proto__ / constructor / prototype 键)
//   - 防 XSS:字符串值剥离 < > 防注入 <script>(JSON-LD 最终会被渲染进 <script type="application/ld+json">)
//   - 限制深度 / 节点数,防 DoS
// 与主题 token 同套路,但 jsonLd 需支持嵌套对象/数组,故用递归深清洗。

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEPTH = 8;
const MAX_NODES = 500;
const MAX_KEY_LEN = 128;
const MAX_STRING_LEN = 4096;
// 键名白名单:JSON-LD 常用 @context / @type,故放行 @ 与字母数字、下划线、连字符、点。
const KEY_RE = /^[@A-Za-z0-9_.:-]{1,128}$/;

function assertSafeKey(key: string) {
  if (FORBIDDEN_KEYS.has(key)) {
    throw new BadRequestException(`SEO 数据非法键名: ${key}`);
  }
  if (key.length > MAX_KEY_LEN || !KEY_RE.test(key)) {
    throw new BadRequestException(`SEO 数据键名不符合白名单: ${key}`);
  }
}

// 字符串值清洗:剥离尖括号,阻断 </script> 闭合与标签注入。
function sanitizeStringValue(value: string): string {
  if (value.length > MAX_STRING_LEN) {
    throw new BadRequestException('SEO 字符串值过长');
  }
  return value.replace(/[<>]/g, '');
}

interface Counter {
  n: number;
}

function deepSanitize(input: unknown, depth: number, counter: Counter): unknown {
  if (depth > MAX_DEPTH) {
    throw new BadRequestException('SEO 数据嵌套过深');
  }
  if (++counter.n > MAX_NODES) {
    throw new BadRequestException('SEO 数据节点过多');
  }

  if (input === null) return null;

  const t = typeof input;
  if (t === 'string') return sanitizeStringValue(input as string);
  if (t === 'number') {
    if (!Number.isFinite(input as number)) {
      throw new BadRequestException('SEO 数据数值非法');
    }
    return input;
  }
  if (t === 'boolean') return input;

  if (Array.isArray(input)) {
    return input.map((item) => deepSanitize(item, depth + 1, counter));
  }

  if (t === 'object') {
    // 原型污染防护:JSON.parse 出来的 "__proto__" 会改原型链,Object.entries 看不到。
    const proto = Object.getPrototypeOf(input);
    if (proto !== Object.prototype && proto !== null) {
      throw new BadRequestException('检测到原型污染 (__proto__)');
    }
    const out: Record<string, unknown> = Object.create(null);
    for (const key of Object.getOwnPropertyNames(input as object)) {
      assertSafeKey(key);
      out[key] = deepSanitize(
        (input as Record<string, unknown>)[key],
        depth + 1,
        counter,
      );
    }
    // 转回普通对象(去掉 null 原型,Prisma JSON 序列化更稳妥)
    return { ...out };
  }

  throw new BadRequestException('SEO 数据含不支持的值类型');
}

// P1-4:SeoMeta 标量文本字段(metaTitle/metaDesc)清洗。这些值最终渲染进
// <title> / <meta content="..."> 等位置,剥离 < > " 防标签注入与属性逃逸,并限长。
export function sanitizeSeoText(
  value: unknown,
  maxLen: number,
): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw new BadRequestException('SEO 文本字段必须是字符串');
  }
  if (value.length > maxLen) {
    throw new BadRequestException(`SEO 文本字段过长(<=${maxLen})`);
  }
  return value.replace(/[<>"]/g, '');
}

// P1-4:SeoMeta URL 字段(ogImage/canonicalUrl)。剥尖括号/引号,限长,
// 且必须是 http(s) 绝对地址或以 / 开头的相对路径(防 javascript:/data: 等)。
export function sanitizeSeoUrl(
  value: unknown,
  maxLen = 2048,
): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw new BadRequestException('SEO URL 字段必须是字符串');
  }
  if (value.length > maxLen) {
    throw new BadRequestException(`SEO URL 字段过长(<=${maxLen})`);
  }
  const clean = value.replace(/[<>"]/g, '').trim();
  if (clean === '') return undefined;
  if (!/^https?:\/\//i.test(clean) && !clean.startsWith('/')) {
    throw new BadRequestException(
      'SEO URL 必须是 http(s) 或以 / 开头的相对路径',
    );
  }
  return clean;
}

// jsonLd: 任意嵌套 JSON(对象/数组/string/number/boolean/null)。
export function sanitizeJsonLd(input: unknown): Record<string, unknown> | null {
  if (input === undefined || input === null) return null;
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('jsonLd 必须是对象');
  }
  return deepSanitize(input, 0, { n: 0 }) as Record<string, unknown>;
}

// hreflang: { lang, url }[];lang 受限字符集,url 剥离尖括号 + 必须是 http(s)/ 相对路径。
export function sanitizeHreflang(
  input: unknown,
): { lang: string; url: string }[] | null {
  if (input === undefined || input === null) return null;
  if (!Array.isArray(input)) {
    throw new BadRequestException('hreflang 必须是数组');
  }
  if (input.length > 64) {
    throw new BadRequestException('hreflang 条目过多');
  }
  const LANG_RE = /^[A-Za-z]{1,8}(-[A-Za-z0-9]{1,8})*$/; // BCP-47 或 x-default
  const out: { lang: string; url: string }[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') {
      throw new BadRequestException('hreflang 条目必须是对象');
    }
    const lang = (item as any).lang;
    const url = (item as any).url;
    if (typeof lang !== 'string' || typeof url !== 'string') {
      throw new BadRequestException('hreflang 条目需含 lang 与 url 字符串');
    }
    if (lang !== 'x-default' && !LANG_RE.test(lang)) {
      throw new BadRequestException(`hreflang.lang 非法: ${lang}`);
    }
    if (url.length > 2048) {
      throw new BadRequestException('hreflang.url 过长');
    }
    // 只允许 http(s) 绝对地址或站内相对路径,剥离尖括号防注入。
    const cleanUrl = url.replace(/[<>]/g, '');
    if (!/^https?:\/\//i.test(cleanUrl) && !cleanUrl.startsWith('/')) {
      throw new BadRequestException('hreflang.url 必须是 http(s) 或以 / 开头的相对路径');
    }
    out.push({ lang, url: cleanUrl });
  }
  return out;
}
