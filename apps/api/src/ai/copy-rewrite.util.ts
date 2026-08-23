// 蓝图文案本地化:保留行业结构,只把文字换成这家工厂自己的。
//
// 解决的是区块池解决不了的那一半:十家玩具厂现在页面**组成**不同了,
// 但首屏标题还是同一句 "Toys That Clear Safety Review the First Time" ——
// 那是页面上最大的一行字,一眼就能看出是同一套模板出来的。
//
// ── 两条不能破的规矩 ──
//
// 1. **只改文字,绝不动结构。** 区块类型、顺序、变体、图片、链接、formSlug 一律不碰。
//    动了结构就等于把行业蓝图的价值抵消掉了 —— 蓝图的意义正是"玩具站该长这样",
//    而 LLM 对"该长这样"的判断远不如我们事先编排好的。
//    实现上不是靠提示词请求,是靠**结构**保证:只把文本槽位抽出去改,原地填回来。
//
// 2. **绝不编造资质。** 这是全项目一以贯之的红线,蓝图文案里已经清过一遍
//    (见 blueprints.industry.ts 的说明)。LLM 更容易犯 ——
//    你给它"我们是浙江玩具厂",它很自然会写出"20 年出口经验、通过 EN71 认证"。
//    客户没说过的话,我们没资格替他印在首页上。这里做**运行时拦截**:
//    命中就整条回退到蓝图原文,而不是让它上线。

// 可以改写的文本键。白名单而非黑名单:
// 漏掉一个键只是少改一句文案(无害),多放一个键可能改掉 URL / slug / formSlug(致命)。
const TEXT_KEYS = new Set([
  'heading',
  'subheading',
  'title',
  'desc',
  'body',
  'caption',
  'label',
  'name',
  'q',
  'a',
  'ctaLabel',
  'buttonLabel',
]);

// 单槽长度上限:防止 LLM 把一句标题写成一段文章,把版式撑坏。
const MAX_SLOT_LEN = 400;
// 槽位总数上限:控制 prompt 体积与费用。超出的部分保留蓝图原文。
const MAX_SLOTS = 80;

export interface TextSlot {
  path: (string | number)[];
  text: string;
}

// 递归收集可改写的文本槽位。顺序即遍历顺序,回填时按同一顺序对齐。
export function collectTextSlots(blocks: unknown): TextSlot[] {
  const out: TextSlot[] = [];
  const walk = (node: unknown, path: (string | number)[], keyName?: string) => {
    if (out.length >= MAX_SLOTS) return;
    if (typeof node === 'string') {
      // 只收白名单键下的字符串,且必须是"像文案"的:
      // 空串没什么可改,URL / 路径不该碰(即便键名恰好在白名单里)。
      if (!keyName || !TEXT_KEYS.has(keyName)) return;
      const t = node.trim();
      if (!t) return;
      if (/^https?:\/\//i.test(t) || t.startsWith('/')) return;
      out.push({ path: [...path], text: node });
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, [...path, i], undefined));
      return;
    }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        walk(v, [...path, k], k);
      }
    }
  };
  walk(blocks, [], undefined);
  return out;
}

// 按路径写回。深拷贝后改,不改动入参。
export function applyTextSlots(blocks: unknown, slots: TextSlot[], texts: string[]): unknown {
  const next = JSON.parse(JSON.stringify(blocks));
  slots.forEach((slot, i) => {
    const value = texts[i];
    if (typeof value !== 'string') return;
    const t = value.trim();
    if (!t) return; // 空串保留原文,不制造空标题
    let cur: any = next;
    for (let j = 0; j < slot.path.length - 1; j++) cur = cur?.[slot.path[j]];
    const last = slot.path[slot.path.length - 1];
    if (cur && last !== undefined) cur[last] = t.slice(0, MAX_SLOT_LEN);
  });
  return next;
}

// 编造资质检测。与 blueprints.spec 的规则同源 ——
// 蓝图文案靠测试挡,LLM 文案靠运行时挡,标准必须一致,
// 否则会出现"我们自己不敢写的话,让 AI 写出来了"。
const FABRICATION = [
  /\b\d{1,3}\s*\+?\s*(yrs|years?)\b/i,                     // 15 years / 20+ yrs
  /\b\d{1,3}(\.\d)?\s*%\s*(on-?time|satisfaction|pass)/i,  // 99% on-time
  /\b\d{2,}\s*\+?\s*(clients?|customers?|partners?)\b/i,   // 200+ clients
  /\b(iso\s?\d*|en\s?71|astm[\s\w-]*|ce|fcc|rohs|reach|bsci|sedex|gmpc?)\s*[-–]?\s*(certified|approved|compliant|accredited)\b/i,
  /\bwe are\s+(iso|ce|fcc|rohs|certified|accredited)/i,
  /\b(certified|accredited)\s+(manufacturer|factory|supplier)\b/i,
  /\b\d{3,}\s*(m2|m²|sqm|square met)/i,                    // 12,000 m² 厂房
];

export function hasFabricatedCredential(text: string): boolean {
  return FABRICATION.some((re) => re.test(text));
}

// 整批校验:任何一条命中就整批作废,回退蓝图原文。
//
// 为什么是"整批作废"而不是"逐条剔除":LLM 的文案是一个整体,
// 剔掉其中一句会让上下文对不上(比如小标题还在吹 20 年经验,正文却换了)。
// 而且这条路的兜底代价极低 —— 回退到的是我们自己写好的行业文案,本来就能用。
export function rewriteIsSafe(texts: string[]): boolean {
  return !texts.some((t) => typeof t === 'string' && hasFabricatedCredential(t));
}
