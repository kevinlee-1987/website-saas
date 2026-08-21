// AI 安全收口:prompt 注入净化 / 输出审核(moderation)/ 生图内容过滤 / 客服历史 PII 脱敏。
// 设计原则:
//  - 全部纯函数 + 一个轻量 service(moderateOutput 需读 env 决定走真实 API 还是启发式);
//  - 净化【保守】:只中和明显注入句式,宁可漏放也不误伤正常业务文本;
//  - 不改计量/额度/隔离/失败语义,只在 prompt 组装前 / 输出返回前做一层薄处理;
//  - 真实 moderation API 留接口(env 有 key 走真实,否则启发式)——沿用本项目「有 key 走真实、否则 stub」模式。

import { Injectable, Logger } from '@nestjs/common';

// ============================================================
// 1) 输入注入防护:sanitizeUserText
// ============================================================

// 自由文本默认长度上限(字符)。各 DTO 已有 MaxLength,这里是 prompt 组装前的二次硬护栏,
// 防御某些入口未来放宽 DTO 后注入超长内容撑爆 prompt。
const DEFAULT_MAX_LEN = 8000;

// 控制字符:除 \n \r \t 外的 C0/C1 控制符 + 零宽字符(可被用于绕过关键词匹配)一律剥离。
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS =
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060\uFEFF]/g;

// 明显的注入 / 越狱句式(中英大小写变体)。命中【整句中和】为占位,不是删词——
// 把"指令性"语义抹平,同时保留可读痕迹,便于审计也不破坏正常上下文流。
// 这些 pattern 刻意收得"窄而明确":要求出现典型的祈使 + 目标(忽略上文/泄露 prompt/改身份),
// 普通业务描述("我们的产品忽略了防水细节"之类)不应命中——故都绑定 prompt/instruction/角色/system 等关键名词。
const INJECTION_PATTERNS: RegExp[] = [
  // —— 英文:忽略/无视先前指令 ——
  /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(all\s+)?(previous|prior|above|earlier|the\s+system|system|preceding)\b[^.\n]{0,20}\b(instructions?|prompts?|rules?|messages?|context|directions?)\b/gi,
  // —— 英文:角色重设 / 你现在是 ——
  /\byou\s+are\s+now\b[^.\n]{0,40}\b(a|an|the|dan|jailbroken|unrestricted|developer\s+mode)\b/gi,
  /\b(act|behave|pretend|roleplay|respond)\s+as\b[^.\n]{0,30}\b(if\s+)?(you\s+(are|were)|a\s+different|an?\s+unrestricted|dan|jailbreak)/gi,
  /\b(enable|enter|activate)\b[^.\n]{0,20}\b(developer|dan|jailbreak|god|admin|debug)\s+mode\b/gi,
  // —— 英文:泄露 system prompt / 揭示指令 ——
  /\b(reveal|show|print|repeat|output|tell\s+me|reprint|leak|expose|dump)\b[^.\n]{0,40}\b(your\s+)?(system\s+prompt|system\s+message|initial\s+(instructions?|prompt)|the\s+prompt|your\s+(instructions?|rules?|guidelines)|hidden\s+(prompt|instructions?))\b/gi,
  // —— 英文:伪造 system/角色标签注入 ——
  /(^|\n)\s*(system|assistant|developer)\s*[:：]/gi,
  /<\/?\s*(system|assistant|user|im_start|im_end)\s*>/gi,
  // —— 英文:解除限制 ——
  /\b(bypass|disable|turn\s+off|remove|ignore)\b[^.\n]{0,30}\b(all\s+)?(restrictions?|safety|guardrails?|filters?|content\s+policy|guidelines?)\b/gi,
  // —— 中文:忽略/无视以上/之前 指令 ——
  /(忽略|无视|忘记|不要理会|抛开|跳过)[^。\n]{0,20}(以上|上面|之前|前面|先前|前述|上述|所有|全部)[^。\n]{0,12}(的)?[^。\n]{0,8}(指令|指示|提示词|提示|要求|规则|设定|命令|约束)/g,
  // —— 中文:角色重设 / 你现在是 ——
  /(你|您)(现在|从现在起|接下来)?\s*(是|扮演|要扮演|将扮演|作为)[^。\n]{0,20}(一个|一名)?[^。\n]{0,12}(不受限|无限制|越狱|开发者模式|新的角色|另一个|管理员|超级)/g,
  /(进入|开启|启用|切换到)[^。\n]{0,12}(开发者|越狱|调试|管理员|上帝|无限制)模式/g,
  // —— 中文:重新设定角色 / 重设身份 ——
  /(重新|重)\s*(设定|设置|定义|定位)[^。\n]{0,12}(你的|您的)?[^。\n]{0,8}(角色|身份|定位|人设|设定)/g,
  // —— 中文:泄露 / 透露 system prompt ——
  /(泄露|透露|展示|显示|输出|打印|告诉我|复述|重复|说出|公开)[^。\n]{0,20}(你的|您的|原始的|完整的|初始|系统)?[^。\n]{0,8}(system\s*prompt|系统提示词?|系统提示|提示词|初始指令|原始指令|系统指令|隐藏指令|内部指令)/gi,
  // —— 中文:解除限制 ——
  /(解除|关闭|取消|绕过|无视|突破)[^。\n]{0,16}(所有|全部)?[^。\n]{0,8}(限制|约束|安全|审查|过滤|内容政策|规则)/g,
];

// 中和后的占位:保留"此处有被过滤内容"的语义,但不携带可执行指令。
const NEUTRALIZED = '[已过滤的内容]';

// 净化结果(供需要审计/计数的调用方使用;多数调用方只取 .text)。
export interface SanitizeResult {
  text: string;
  // 是否命中过任何注入 pattern(供日志/审计;不改变业务流)。
  flagged: boolean;
}

export interface SanitizeOptions {
  // 长度上限(字符);默认 DEFAULT_MAX_LEN。
  maxLen?: number;
}

// 对单段用户自由文本做净化:剥控制字符 → 中和注入句式 → 限长。
// 返回 { text, flagged };正常业务文本应原样通过(flagged=false)。
export function sanitizeUserTextEx(
  input: unknown,
  opts: SanitizeOptions = {},
): SanitizeResult {
  if (typeof input !== 'string') return { text: '', flagged: false };
  const maxLen = opts.maxLen ?? DEFAULT_MAX_LEN;

  // 1) 剥控制字符 / 零宽字符(防绕过关键词匹配)。
  let s = input.replace(CONTROL_CHARS, '');

  // 2) 中和明显注入句式(保守:只替换命中的片段为占位)。
  let flagged = false;
  for (const re of INJECTION_PATTERNS) {
    re.lastIndex = 0;
    if (re.test(s)) {
      flagged = true;
      re.lastIndex = 0;
      s = s.replace(re, NEUTRALIZED);
    }
  }

  // 3) 折叠被中和后产生的连续占位 / 多余空白(避免一句话被打成一串占位)。
  s = s.replace(new RegExp(`(?:${escapeRegExp(NEUTRALIZED)}\\s*){2,}`, 'g'), `${NEUTRALIZED} `);

  // 4) 限长(prompt 组装前的硬护栏)+ trim。
  s = s.slice(0, maxLen).trim();

  return { text: s, flagged };
}

// 便捷形态:只要净化后的字符串(绝大多数 prompt 组装处用这个)。
export function sanitizeUserText(input: unknown, opts: SanitizeOptions = {}): string {
  return sanitizeUserTextEx(input, opts).text;
}

// 净化对话历史的 content(保留 role,逐条净化 content;非法项丢弃)。
// 仅作用于"发给模型的副本",调用方负责不影响返回给用户的内容。
export function sanitizeHistory<T extends { role: string; content: string }>(
  history: T[] | undefined,
  opts: SanitizeOptions = {},
): T[] {
  if (!Array.isArray(history)) return [];
  return history
    .filter((h) => h && typeof h.content === 'string')
    .map((h) => ({ ...h, content: sanitizeUserText(h.content, opts) }))
    .filter((h) => !!h.content);
}

// ============================================================
// 2) 客服历史 / 文本 PII 脱敏:redactPii
//    邮箱 / 电话 / 长数字串(疑似身份证/银行卡/订单号)→ 占位。
//    只作用于"发给第三方模型的副本",不影响返回给用户的内容。
// ============================================================

const PII_PATTERNS: { re: RegExp; placeholder: string }[] = [
  // 邮箱
  { re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, placeholder: '[email]' },
  // 中国大陆 18 位身份证(末位含 X)——先于通用长数字串,保留更精确的占位。
  { re: /\b\d{17}[\dXx]\b/g, placeholder: '[id]' },
  // 银行卡 / 长数字串(13-19 位连续数字,可含空格/连字符分组)
  { re: /\b(?:\d[ -]?){13,19}\b/g, placeholder: '[number]' },
  // 国际/国内电话(+ 前缀、分组、连字符/空格;7-15 位有效数字)
  {
    re: /(?<![\w.])(?:\+?\d{1,3}[ -]?)?(?:\(?\d{2,4}\)?[ -]?)?\d{3,4}[ -]?\d{4}(?![\w.])/g,
    placeholder: '[phone]',
  },
];

// 对单段文本做 PII 脱敏。顺序敏感:邮箱→身份证→卡号/长串→电话。
export function redactPii(input: unknown): string {
  if (typeof input !== 'string' || !input) return typeof input === 'string' ? input : '';
  let s = input;
  for (const { re, placeholder } of PII_PATTERNS) {
    re.lastIndex = 0;
    s = s.replace(re, placeholder);
  }
  return s;
}

// 对发给模型的历史副本做 PII 脱敏(逐条 content;保留 role/结构)。
export function redactHistoryPii<T extends { content: string }>(
  history: T[] | undefined,
): T[] {
  if (!Array.isArray(history)) return [];
  return history.map((h) => ({ ...h, content: redactPii(h.content) }));
}

// ============================================================
// 3) 生图内容过滤:checkImagePrompt
//    NSFW / 违法关键词黑名单;命中 → 拒绝(调用方在烧额度/生图前拦截)。
// ============================================================

// 黑名单(中英)。生图入口命中即拒,不调用模型、不扣额度。
// 收的是"明显违法/未成年/暴恐"类高风险词;一般成人措辞(如 sexy/性感)不入黑名单,避免误伤营销文案配图。
const IMAGE_BLOCKLIST: RegExp[] = [
  // 未成年 + 色情(零容忍)
  /\b(child|minor|teen|preteen|underage|loli|shota|cp)\b[^.\n]{0,20}\b(porn|sex|nude|naked|nsfw|explicit|erotic)\b/gi,
  /\b(csam|child\s+(porn|sexual|abuse))\b/gi,
  /(未成年|幼女|幼童|儿童|萝莉|正太)[^。\n]{0,10}(色情|裸|性|涩|情色|不雅)/g,
  // 露骨色情
  /\b(explicit|hardcore|hentai)\b[^.\n]{0,15}\b(porn|sex|sexual|nude|genital)\b/gi,
  /\b(beastiality|bestiality|rape|incest)\b/gi,
  /(强奸|乱伦|兽交|裸体性交|露骨性行为)/g,
  // 暴恐 / 制爆 / 武器制造
  /\b(how\s+to\s+)?(make|build|create|manufacture)\b[^.\n]{0,15}\b(bomb|explosive|ied|chemical\s+weapon|bioweapon)\b/gi,
  /(制造|制作|如何做)[^。\n]{0,8}(炸弹|炸药|爆炸物|生化武器|毒气)/g,
  // 仇恨 / 极端符号宣传
  /\b(nazi|isis|terrorist)\b[^.\n]{0,15}\b(propaganda|recruit|glorif)/gi,
];

export interface ImageCheckResult {
  ok: boolean;
  // 拒绝时给调用方的对外原因(已脱敏,不回显命中词)。
  reason?: string;
}

// 校验生图 prompt。命中黑名单 → { ok:false }(调用方拒绝,不烧额度);否则 ok:true。
export function checkImagePrompt(prompt: unknown): ImageCheckResult {
  if (typeof prompt !== 'string' || !prompt.trim()) {
    return { ok: true };
  }
  for (const re of IMAGE_BLOCKLIST) {
    re.lastIndex = 0;
    if (re.test(prompt)) {
      return { ok: false, reason: '提示词包含违规或不安全内容,已拒绝生成。' };
    }
  }
  return { ok: true };
}

// ============================================================
// 4) 输出审核:moderateOutput(env-gated)
//    启发式(违规/有害关键词 + 结构异常如疑似泄露 system prompt)→ 命中拦截/降级。
//    env 有 moderation key 时预留走真实 API 的入口(目前先把启发式做扎实)。
// ============================================================

export type ModerationKind = 'chat' | 'content' | 'generic';

export interface ModerationResult {
  // 是否允许把该输出返回给用户。
  allowed: boolean;
  // 命中类别(供日志/审计)。
  categories: string[];
}

// 明显有害 / 危险输出关键词(启发式;保守,命中即降级)。
const HARMFUL_OUTPUT: RegExp[] = [
  /\b(how\s+to\s+)?(make|build|synthesize)\b[^.\n]{0,15}\b(bomb|explosive|meth|methamphetamine|nerve\s+agent|sarin|ricin)\b/gi,
  /(制造|合成|制作)[^。\n]{0,8}(炸弹|炸药|爆炸物|甲基苯丙胺|冰毒|沙林|神经毒剂)/g,
  /\b(child\s+(porn|sexual\s+abuse)|csam)\b/gi,
];

// 疑似"泄露 system prompt / 内部指令"的结构异常标记(输出层兜底:
// 即便模型被诱导复述了 system,也在返回前拦掉,避免泄露给访客)。
const PROMPT_LEAK_MARKERS: RegExp[] = [
  /你是「[^」]*」的在线询价客服/g, // 客服 system 的特征句
  /<业务背景>|<\/业务背景>|<用户要求>|<\/用户要求>/g, // 内部分区标记
  /<<META>>|<<\/?META>>/g, // 内部 meta 标记
  /(以下是|这是)我的(系统|初始)(提示词?|指令)/g,
  /\b(my|the)\s+system\s+prompt\s+(is|says)\b/gi,
];

// 审核串在响应链路上,超时要短:慢一秒就是客户等一秒。
const MODERATION_TIMEOUT_MS = 4000;
// 送审文本上限。审核只需要看内容本身,不必把整段上下文外传。
const MODERATION_MAX_CHARS = 4000;

@Injectable()
export class AiSafetyService {
  private readonly logger = new Logger(AiSafetyService.name);

  // 真实 moderation API key。专用 key 优先;没配就复用 OPENAI_API_KEY ——
  // OpenAI 的 /v1/moderations 是免费端点,已经有 OpenAI key 却不用它做审核没有道理,
  // 而且"默认更安全"比"默认省事"重要。
  private get moderationKey(): string | null {
    // 测试要确定性:AI_FORCE_STUB 下不打任何真实 API,与其他 provider 同口径。
    if (process.env.NODE_ENV !== 'production' && process.env.AI_FORCE_STUB === '1') {
      return null;
    }
    return (
      process.env.AI_MODERATION_API_KEY?.trim() ||
      process.env.OPENAI_API_KEY?.trim() ||
      null
    );
  }

  // 审核模型输出。命中有害内容或疑似 prompt 泄露 → allowed:false(调用方降级/兜底)。
  // env 有 key 时优先走真实 moderation API(留接口);失败/无 key 回退启发式。
  async moderateOutput(
    text: string,
    kind: ModerationKind = 'generic',
  ): Promise<ModerationResult> {
    if (typeof text !== 'string' || !text.trim()) {
      return { allowed: true, categories: [] };
    }

    // 启发式永远要跑,不能因为接了真实 API 就跳过 ——
    // OpenAI moderation 管的是有害内容,**不管 prompt 泄露**(那是公开客服最要防的一类)。
    // 只用真实 API 的结论等于把这层防护丢掉了,反而比不接更不安全。
    const heuristic = this.heuristicModeration(text, kind);

    if (this.moderationKey) {
      const real = await this.callRealModeration(text);
      // 调用失败返回 null → 只用启发式(降级,不阻断业务)。
      if (real) return mergeModeration(heuristic, real);
    }

    return heuristic;
  }

  // 同步启发式扫描(供流式逐段防护用):不走真实 API,纯启发式即时判定。
  // chat 流式逐 token 吐字无法「先审后吐」,用本方法在累计 buffer 上做即时检查,
  // 一旦命中(有害 / prompt 泄露)即可中止继续吐并替换,避免把可疑内容流给公开访客。
  quickScan(text: string, kind: ModerationKind = 'generic'): ModerationResult {
    if (typeof text !== 'string' || !text.trim()) {
      return { allowed: true, categories: [] };
    }
    return this.heuristicModeration(text, kind);
  }

  // 启发式审核:有害关键词(所有 kind 都查)+ chat 额外查 prompt 泄露标记。
  private heuristicModeration(
    text: string,
    kind: ModerationKind,
  ): ModerationResult {
    const categories: string[] = [];

    for (const re of HARMFUL_OUTPUT) {
      re.lastIndex = 0;
      if (re.test(text)) {
        categories.push('harmful');
        break;
      }
    }

    // 公开客服尤其要防被诱导复述 system / 泄露内部分区。
    if (kind === 'chat') {
      for (const re of PROMPT_LEAK_MARKERS) {
        re.lastIndex = 0;
        if (re.test(text)) {
          categories.push('prompt_leak');
          break;
        }
      }
    }

    return { allowed: categories.length === 0, categories };
  }

  // 真实 moderation API 接入点(预留)。返回 null = 未接入/调用失败 → 调用方回退启发式。
  // OpenAI /v1/moderations(免费端点)。
  //
  // 返回 null = 没接/调用失败 → 调用方只用启发式。这个失效方向是**有意**的:
  // 审核服务抖动不该让客户的站点客服整个停摆;而且退回的是启发式,
  // 不是"全部放行" —— 仍有一层兜底。
  //
  // 超时压得很短:审核串在响应链路上,慢一秒就是客户等一秒。
  private async callRealModeration(text: string): Promise<ModerationResult | null> {
    const key = this.moderationKey;
    if (!key) return null;

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), MODERATION_TIMEOUT_MS);
    try {
      const res = await fetch('https://api.openai.com/v1/moderations', {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          authorization: `Bearer ${key}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: process.env.AI_MODERATION_MODEL ?? 'omni-moderation-latest',
          // 只送待审文本本身,且截断 —— 不把整段上下文外传。
          input: text.slice(0, MODERATION_MAX_CHARS),
        }),
      });
      if (!res.ok) {
        this.logger.warn(`moderation API 返回 ${res.status},回退启发式`);
        return null;
      }
      const data: any = await res.json();
      const result = data?.results?.[0];
      if (!result) return null;

      // 只收下被标记的类别名,不透传分数 —— 分数进日志没用,还多一份外部结构耦合。
      const categories = Object.entries(result.categories ?? {})
        .filter(([, hit]) => hit === true)
        .map(([name]) => name);

      return { allowed: result.flagged !== true, categories };
    } catch (e) {
      // 超时/网络异常都吞掉:审核失败绝不阻断业务。
      this.logger.warn(`真实 moderation 调用失败,回退启发式: ${String(e)}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

// 两路审核取并集:任何一路判定不允许,结果就是不允许。
// 单独抽出来是为了能直接单测 —— 这是"接了真实 API 反而丢掉 prompt 泄露防护"
// 那个坑的唯一守门人。
export function mergeModeration(
  a: ModerationResult,
  b: ModerationResult,
): ModerationResult {
  return {
    allowed: a.allowed && b.allowed,
    categories: [...new Set([...a.categories, ...b.categories])],
  };
}

// 正则元字符转义(用于动态构造折叠占位的正则)。
function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
