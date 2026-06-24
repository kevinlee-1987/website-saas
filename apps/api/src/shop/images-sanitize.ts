// 产品图片 URL 清洗:images 是用户可控数组,会渲染到公开站点(主图/画廊)。
// 写入与读出都过一遍,既挡入库脏数据,也防 DB 已有脏数据从公开端点外泄。
// 规则:元素须为字符串且匹配 ^(\/|https?:\/\/)(站内 /uploads 或 http(s) 外链);
// 去空、限长、整体去重、上限 ≤12;非数组 → undefined(不写库 / 读出归一为 undefined)。

const URL_RE = /^(\/|https?:\/\/)/i; // 站内 / 或 http(s)
const MAX_IMAGES = 12;
const MAX_URL_LEN = 2048;

// 入口:把任意输入清洗成安全的 URL 字符串数组。非数组 → undefined。
export function sanitizeImages(input: unknown): string[] | undefined {
  if (!Array.isArray(input)) return undefined;

  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (typeof raw !== 'string') continue;
    const url = raw.trim();
    if (url.length === 0) continue; // 去空
    if (url.length > MAX_URL_LEN) continue; // 超长丢弃
    if (!URL_RE.test(url)) continue; // 非 / 或 http(s) 协议丢弃
    if (seen.has(url)) continue; // 去重
    seen.add(url);
    out.push(url);
    if (out.length >= MAX_IMAGES) break; // 上限
  }
  return out;
}

// 单个 URL 清洗(变体图片用):字符串 + 过 url 白名单 + 限长 → 合法返回归一值,非法/空/非字符串 → null。
export function sanitizeImageUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const url = input.trim();
  if (url.length === 0) return null;
  if (url.length > MAX_URL_LEN) return null;
  if (!URL_RE.test(url)) return null;
  return url;
}
