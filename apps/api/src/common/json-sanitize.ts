import { BadRequestException } from '@nestjs/common';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// 键名白名单:仅允许字母数字、连字符、下划线、点。防注入 CSS 选择器 / 表达式键。
const KEY_RE = /^[A-Za-z0-9_.-]{1,64}$/;

// CSS 值白名单:颜色 / 字体名 / 数字 / 有限关键字。拒绝 url()、expression()、javascript:、注释、分号、括号等可注入向量。
const SAFE_STRING_RE = /^[#A-Za-z0-9 ,.%()'"_-]{0,256}$/;
const DANGEROUS_SUBSTR = [
  'javascript:',
  'expression',
  'url(',
  '/*',
  '*/',
  '</',
  '<script',
  '\\',
  ';',
  '{',
  '}',
  '@import',
];

function assertSafeKey(key: string) {
  if (FORBIDDEN_KEYS.has(key)) {
    throw new BadRequestException(`非法键名: ${key}`);
  }
  if (!KEY_RE.test(key)) {
    throw new BadRequestException(`键名不符合白名单: ${key}`);
  }
}

// JSON.parse 会把字面量 "__proto__" 当成设置原型而非自有属性,Object.entries 看不到它。
// 用 getOwnPropertyNames(含不可枚举)+ 原型检查,显式拦截原型污染向量。
function assertNoProtoPollution(input: object) {
  if (Object.getPrototypeOf(input) !== Object.prototype) {
    // JSON 里写了 "__proto__": {...} 会改变原型链
    if (Object.getPrototypeOf(input) !== null) {
      throw new BadRequestException('检测到原型污染 (__proto__)');
    }
  }
  for (const key of Object.getOwnPropertyNames(input)) {
    if (FORBIDDEN_KEYS.has(key)) {
      throw new BadRequestException(`非法键名: ${key}`);
    }
  }
}

// 仅取自有可枚举的 string/number/合法键(用 getOwnPropertyNames 防遗漏不可枚举键)
function ownEntries(input: object): [string, unknown][] {
  return Object.getOwnPropertyNames(input).map(
    (k) => [k, (input as Record<string, unknown>)[k]] as [string, unknown],
  );
}

function assertSafeStringValue(value: string) {
  if (!SAFE_STRING_RE.test(value)) {
    throw new BadRequestException('值包含非法字符');
  }
  const lower = value.toLowerCase();
  for (const bad of DANGEROUS_SUBSTR) {
    if (lower.includes(bad)) {
      throw new BadRequestException('值包含潜在注入内容');
    }
  }
}

// tokens: Record<string, string|number> —— 严格扁平结构,仅 string/number 值。
export function sanitizeTokens(
  input: unknown,
): Record<string, string | number> {
  if (input === undefined || input === null) return {};
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('tokens 必须是对象');
  }
  assertNoProtoPollution(input);
  const out: Record<string, string | number> = Object.create(null);
  for (const [key, value] of ownEntries(input)) {
    assertSafeKey(key);
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) {
        throw new BadRequestException(`tokens.${key} 数值非法`);
      }
      out[key] = value;
    } else if (typeof value === 'string') {
      assertSafeStringValue(value);
      out[key] = value;
    } else {
      throw new BadRequestException(`tokens.${key} 仅允许 string/number`);
    }
  }
  return { ...out };
}

// assets: Record<string, string> —— 值为 mediaAssetId / url 字符串。
export function sanitizeAssets(input: unknown): Record<string, string> {
  if (input === undefined || input === null) return {};
  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new BadRequestException('assets 必须是对象');
  }
  assertNoProtoPollution(input);
  const out: Record<string, string> = Object.create(null);
  for (const [key, value] of ownEntries(input)) {
    assertSafeKey(key);
    if (typeof value !== 'string') {
      throw new BadRequestException(`assets.${key} 必须是字符串`);
    }
    assertSafeStringValue(value);
    out[key] = value;
  }
  return { ...out };
}
