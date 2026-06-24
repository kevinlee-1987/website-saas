// 产品规格表 + 文档清洗:specs/documents 是用户可控数组,会渲染到公开产品详情页。
// 写入与读出都过一遍,既挡入库脏数据,也防 DB 已有脏数据从公开端点外泄。
//
// specs(规格参数行):元素须为 { label, value } 且均为字符串;trim;label 空则丢该行;
//   label/value 各限长;数组上限 ≤30。
// documents(文档/规格书,如 PDF):元素须为 { name, url };url 必须匹配 ^(\/|https?:\/\/)
//   (站内 /uploads 或 http(s) 外链),非法丢该项;name trim 限长,name 空则用 url 文件名兜底;
//   数组上限 ≤20。
// 两者非数组 → undefined(不写库 / 读出归一为 undefined)。

import type { ProductSpec, ProductDocument } from './shop.types';

const DOC_URL_RE = /^(\/|https?:\/\/)/i; // 站内 / 或 http(s)

const MAX_SPECS = 30;
const SPEC_LABEL_MAX = 60;
const SPEC_VALUE_MAX = 300;

const MAX_DOCS = 20;
const DOC_NAME_MAX = 120;
const DOC_URL_MAX = 2048;

function cap(s: string, max: number): string {
  return s.length > max ? s.slice(0, max) : s;
}

// 从 url 末段提取文件名兜底 name(去掉 query/hash)。取不到则给通用名。
function fileNameFromUrl(url: string): string {
  const noQuery = url.split(/[?#]/)[0];
  const seg = noQuery.split('/').filter(Boolean).pop() ?? '';
  const name = seg.trim();
  return name.length > 0 ? cap(name, DOC_NAME_MAX) : '文档';
}

// 规格参数表清洗。非数组 → undefined。
export function sanitizeSpecs(input: unknown): ProductSpec[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const out: ProductSpec[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const rawLabel = (raw as Record<string, unknown>).label;
    const rawValue = (raw as Record<string, unknown>).value;
    if (typeof rawLabel !== 'string') continue;
    const label = rawLabel.trim();
    if (label.length === 0) continue; // label 空 → 丢该行
    const value = typeof rawValue === 'string' ? rawValue.trim() : '';
    out.push({ label: cap(label, SPEC_LABEL_MAX), value: cap(value, SPEC_VALUE_MAX) });
    if (out.length >= MAX_SPECS) break;
  }
  return out;
}

// 文档/规格书清洗。非数组 → undefined。
export function sanitizeDocuments(input: unknown): ProductDocument[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const out: ProductDocument[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const rawUrl = (raw as Record<string, unknown>).url;
    const rawName = (raw as Record<string, unknown>).name;
    if (typeof rawUrl !== 'string') continue;
    const url = rawUrl.trim();
    if (url.length === 0 || url.length > DOC_URL_MAX) continue; // 去空 / 超长
    if (!DOC_URL_RE.test(url)) continue; // 非 / 或 http(s) → 丢该项
    const name =
      typeof rawName === 'string' && rawName.trim().length > 0
        ? cap(rawName.trim(), DOC_NAME_MAX)
        : fileNameFromUrl(url); // name 空 → url 文件名兜底
    out.push({ name, url });
    if (out.length >= MAX_DOCS) break;
  }
  return out;
}
