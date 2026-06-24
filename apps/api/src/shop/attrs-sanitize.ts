import { BadRequestException } from '@nestjs/common';

// ProductVariant.attrs 专用清洗器。
// 与 common/json-sanitize 的 sanitizeAssets/Tokens 区别:那两个是给「主题 CSS token / 资源」
// 设计的 ASCII 白名单(值要注入 CSS 变量,必须严格 ASCII),不适合产品属性值——
// 中文 B2B 卖家的属性值天然含中文(颜色「黑」、尺码「均码」、材质「304 不锈钢」)。
// 这里放宽到允许 Unicode 文本,但仍硬拦:① 原型污染键 ② XSS/HTML 注入向量 ③ 控制字符 ④ 超长。
// attrs 以 JSON 存储、前端按文本渲染(React 默认转义),不进 CSS,故无需 CSS 注入级别的严格。

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// 键名:允许 Unicode 字母/数字 + 下划线/点/连字符/空格,限长 64。
const KEY_RE = /^[\p{L}\p{N}_.\- ]{1,64}$/u;

// 危险子串(大小写不敏感):HTML/脚本注入向量。允许中文等 Unicode 文本与空格。
const DANGEROUS_SUBSTR = ['<', '>', 'javascript:', 'data:text/html'];

function assertNoProtoPollution(input: object) {
  const proto = Object.getPrototypeOf(input);
  if (proto !== Object.prototype && proto !== null) {
    throw new BadRequestException('检测到原型污染 (__proto__)');
  }
  for (const key of Object.getOwnPropertyNames(input)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new BadRequestException(`非法键名: ${key}`);
    }
  }
}

function assertSafeValue(key: string, value: string) {
  if (value.length > 256) {
    throw new BadRequestException(`attrs.${key} 值超长(<=256)`);
  }
  // 控制字符一律拒
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) {
      throw new BadRequestException(`attrs.${key} 含非法控制字符`);
    }
  }
  const lower = value.toLowerCase();
  for (const bad of DANGEROUS_SUBSTR) {
    if (lower.includes(bad)) {
      throw new BadRequestException(`attrs.${key} 含潜在注入内容`);
    }
  }
}

// attrs: Record<string, string|number> —— 扁平结构,值仅 string/number;允许 Unicode 文本。
export function sanitizeAttrs(
  input: unknown,
): Record<string, string | number> {
  if (input === undefined || input === null) return {};
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('attrs 必须是对象');
  }
  assertNoProtoPollution(input);
  const out: Record<string, string | number> = Object.create(null);
  for (const key of Object.getOwnPropertyNames(input)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new BadRequestException(`非法键名: ${key}`);
    }
    if (!KEY_RE.test(key)) {
      throw new BadRequestException(`attrs 键名不符合白名单: ${key}`);
    }
    const value = (input as Record<string, unknown>)[key];
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        throw new BadRequestException(`attrs.${key} 数值非法`);
      }
      out[key] = value;
    } else if (typeof value === 'string') {
      assertSafeValue(key, value);
      out[key] = value;
    } else {
      throw new BadRequestException(`attrs.${key} 仅允许 string/number`);
    }
  }
  return { ...out };
}
