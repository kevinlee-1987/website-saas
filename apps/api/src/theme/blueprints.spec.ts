// 蓝图数据校验。
//
// 蓝图是纯数据,没有编译期能挡住的错误 —— 写错一个 variant 名、引用一个不存在的页面,
// TypeScript 全都放行,而运行时的表现是**静默降级**:
// sanitizeBlocks 把不认识的 variant 悄悄换掉或整块丢掉,页面照常渲染,只是少了点东西。
// 十几套蓝图靠人眼核对是不现实的,所以这里逐条钉住。
import { BLUEPRINTS } from './blueprints.data';
import { sanitizeBlocks } from '../page/blocks.sanitizer';
import { variantIdsForType } from '../page/blocks.registry';
import { getSkin } from './blueprints.data';
import { ALL_MODULES } from './modules.util';

let pass = 0;
let fail = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}`, extra ?? '');
  }
}

console.log('=== 蓝图基础字段 ===');
{
  const keys = BLUEPRINTS.map((b) => b.key);
  check(`蓝图数量 ${BLUEPRINTS.length}`, BLUEPRINTS.length >= 14, BLUEPRINTS.length);
  check('key 唯一', new Set(keys).size === keys.length, keys);
  for (const b of BLUEPRINTS) {
    // fit / fitKeywords 缺了不会报错,只会让这套蓝图对 AI 永远隐形。
    check(`${b.key} 有 fit 描述`, !!b.fit?.trim());
    check(`${b.key} 有 fitKeywords`, Array.isArray(b.fitKeywords) && b.fitKeywords.length >= 3, b.fitKeywords?.length);
    check(`${b.key} defaultSkin 存在`, !!getSkin(b.defaultSkin), b.defaultSkin);
    check(`${b.key} 模块都在白名单内`, b.modules.every((m) => ALL_MODULES.includes(m)), b.modules);
  }
}

console.log('\n=== 区块与变体(过 sanitizeBlocks 不能掉东西)===');
for (const b of BLUEPRINTS) {
  for (const page of b.pages) {
    const before = page.blocks;
    const after = sanitizeBlocks(before) ?? [];
    // 数量对不上 = 有区块被整块丢掉(type 不认识)。
    check(
      `${b.key}/${page.slug} 区块数不变(${before.length})`,
      after.length === before.length,
      `${before.length} → ${after.length}`,
    );
    before.forEach((blk, i) => {
      if (!blk.variant) return;
      const allowed = variantIdsForType(blk.type);
      // variant 写错不会报错,会被悄悄替换成默认值 —— 版式就跟设计意图对不上了。
      check(
        `${b.key}/${page.slug} #${i} ${blk.type}.${blk.variant} 是合法变体`,
        allowed.includes(blk.variant),
        allowed,
      );
    });
  }
}

console.log('\n=== 导航链接指向真实位置 ===');
{
  // 蓝图自己建的页面 + 平台内置路由。指到别处 = 客户站上一个 404 链接。
  const builtin = new Set([
    '/site', '/site/products', '/site/blog', '/site/portfolio', '/site/contact', '/site/portal',
  ]);
  for (const b of BLUEPRINTS) {
    const own = new Set(b.pages.map((p) => `/site/pages/${p.slug}`));
    for (const item of [...b.header, ...b.footer]) {
      const ok = builtin.has(item.url) || own.has(item.url);
      check(`${b.key} 导航 ${item.label} → ${item.url} 可达`, ok, item.url);
    }
    // 落地页必须真的存在,否则 applyBlueprint 的 landing 预览是空的。
    check(`${b.key} landingSlug 有对应页面`, b.pages.some((p) => p.slug === b.landingSlug), b.landingSlug);
  }
}

console.log('\n=== 不替客户编造资历 ===');
{
  // 蓝图文案会原样出现在**每一个**套用该蓝图的客户站上。
  // "15 年经验""99% 准时"这种话,客户没说过,我们没资格替他说 ——
  // 一家刚注册的工厂套上蓝图就顶着 15 年经验,这是我们造的假。
  // 认证同理:"已通过 EN71"是资质声明,"可按 EN71 检测"是合作方式,只有后者能写。
  const BANNED = [
    /\b\d{1,3}\+?\s*(yrs|years)\b/i,          // 15+ yrs / 20 years
    /\b\d{1,3}(\.\d)?%\s*(on-time|on time)/i, // 99% on-time
    /\b(iso|en\s?71|astm|ce|fcc|rohs|bsci)\s*(certified|approved)\b/i, // XX certified
    /\bwe are (iso|certified)/i,
  ];
  for (const b of BLUEPRINTS) {
    const text = JSON.stringify(b.pages);
    for (const re of BANNED) {
      const m = text.match(re);
      check(`${b.key} 无编造资历(${re.source.slice(0, 24)})`, !m, m?.[0]);
    }
  }
}

console.log('\n========================================');
console.log(`结果: ${pass} 通过, ${fail} 失败`);
console.log('========================================');
if (fail > 0) process.exit(1);
