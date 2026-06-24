import { randomUUID } from 'crypto';
import {
  BLOCK_REGISTRY,
  type BlockDef,
  type BlockFieldDef,
  type BlockNode,
} from './blocks.registry';

// 区块清洗:blocks 是用户可控 JSON 且会渲染到公开站点,这里是唯一可信收口。
// 防 XSS/注入/超大:白名单 type + 白名单字段键 + url/image 协议校验 + 限长/限项。
// 由 BLOCK_REGISTRY(只读)驱动,registry 改了校验自动跟随。

const MAX_BLOCKS = 50;
const TEXT_FALLBACK_MAX = 400; // 字段未声明 maxLength 时的兜底截断
const URL_RE = /^(\/|https?:\/\/)/i; // 站内 / 或 http(s)

// video 块 url 在通用 URL_RE 之上进一步收口:只认已知视频源,防 XSS/SSRF。
// 允许:YouTube(youtube.com / youtu.be)、Vimeo(vimeo.com / player.vimeo.com)、
//   直链 .mp4、站内 /uploads 本地资源。其余(如 evil.com)一律丢该 url(=video 块 url 字段无效)。
const VIDEO_URL_RE =
  /^(?:\/uploads\/[^\s]+|https?:\/\/(?:[\w-]+\.)*(?:youtube\.com|youtu\.be|vimeo\.com|player\.vimeo\.com)\/[^\s]*|https?:\/\/[^\s]+\.mp4(?:[?#][^\s]*)?)$/i;

// type → BlockDef 索引(只读)
const REGISTRY_BY_TYPE = new Map<string, BlockDef>(
  BLOCK_REGISTRY.map((def) => [def.type, def]),
);

// 入口:把任意输入清洗成安全的 BlockNode[]。非数组 → undefined(不写库)。
export function sanitizeBlocks(input: unknown): BlockNode[] | undefined {
  if (!Array.isArray(input)) return undefined;

  const out: BlockNode[] = [];
  for (const raw of input.slice(0, MAX_BLOCKS)) {
    const node = sanitizeNode(raw);
    if (node) out.push(node);
  }
  return out;
}

function sanitizeNode(raw: unknown): BlockNode | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const type = obj.type;
  if (typeof type !== 'string') return null;
  const def = REGISTRY_BY_TYPE.get(type);
  if (!def) return null; // 未知 type 整块丢弃

  const id =
    typeof obj.id === 'string' && obj.id.length > 0 ? obj.id : randomUUID();

  const props = sanitizeFields(
    def.fields,
    obj.props && typeof obj.props === 'object' && !Array.isArray(obj.props)
      ? (obj.props as Record<string, unknown>)
      : {},
  );

  // video.url 二次收口:通用 url 校验之上再过视频源白名单,非已知源则丢该 url 字段。
  if (def.type === 'video') {
    if (typeof props.url !== 'string' || !VIDEO_URL_RE.test(props.url)) {
      delete props.url;
    }
  }

  // 变体:仅当输入提供了该类型白名单内的合法 variant 才保留;非法/缺省 → 不写
  // (留 undefined,渲染端回退默认变体)。绝不把任意串注入,且不强写默认(避免改变旧页面 hero 的主题级布局)。
  let variant: string | undefined;
  if (
    typeof obj.variant === 'string' &&
    def.variants.some((v) => v.id === obj.variant)
  ) {
    variant = obj.variant;
  }

  return variant
    ? { id, type: def.type, variant, props }
    : { id, type: def.type, props };
}

// 按字段定义只保留白名单键,逐字段按 type 校验/清洗。
function sanitizeFields(
  fields: BlockFieldDef[],
  src: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    if (!(field.key in src)) continue;
    const cleaned = sanitizeField(field, src[field.key]);
    if (cleaned !== undefined) out[field.key] = cleaned;
  }
  return out;
}

// 单字段清洗:返回 undefined 表示该字段被丢弃(不写入 props)。
function sanitizeField(field: BlockFieldDef, value: unknown): unknown {
  switch (field.type) {
    case 'text':
    case 'textarea':
    case 'markdown': {
      // 富文本 markdown 原样存(仅限长),不解析 HTML(渲染由前端 markdown 安全处理)。
      if (typeof value !== 'string') return undefined;
      const max = field.maxLength ?? TEXT_FALLBACK_MAX;
      return value.length > max ? value.slice(0, max) : value;
    }

    case 'url':
    case 'image': {
      if (typeof value !== 'string') return undefined;
      if (!URL_RE.test(value)) return undefined; // 非 / 或 http(s) → 丢弃该字段
      const max = field.maxLength ?? TEXT_FALLBACK_MAX;
      return value.length > max ? value.slice(0, max) : value;
    }

    case 'number': {
      const n = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(n)) return undefined;
      let v = n;
      if (v < 0) v = 0; // 负数钳 0
      if (typeof field.max === 'number' && v > field.max) v = field.max; // 钳上限
      return v;
    }

    case 'select': {
      const options = field.options ?? [];
      if (typeof value === 'string' && options.includes(value)) return value;
      // 不在 options 内:取第一个(无 options 则丢弃)
      return options.length > 0 ? options[0] : undefined;
    }

    case 'list': {
      if (!Array.isArray(value)) return undefined;
      const itemFields = field.itemFields ?? [];
      const max = typeof field.max === 'number' ? field.max : value.length;
      const items: Record<string, unknown>[] = [];
      for (const item of value.slice(0, max)) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        items.push(
          sanitizeFields(itemFields, item as Record<string, unknown>),
        );
      }
      return items;
    }

    default:
      return undefined;
  }
}
