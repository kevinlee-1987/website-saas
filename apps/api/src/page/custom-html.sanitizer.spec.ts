// custom-html 消毒单测:攻击向量拦截 + 版面/插槽保留。tsx 直接跑,无需服务器/DB。
// 运行: npx tsx src/page/custom-html.sanitizer.spec.ts
import { sanitizeCustomHtml, sanitizeCustomCss } from './custom-html.sanitizer';

let pass = 0;
let fail = 0;
function ok(name: string, cond: boolean, extra?: unknown) {
  if (cond) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}`, extra ?? '');
  }
}

console.log('=== custom-html sanitizer:HTML 攻击向量 ===');
{
  const h = sanitizeCustomHtml('<div>hi<script>alert(1)</script></div>');
  ok('剔除 <script>', !/script/i.test(h) && h.includes('hi'), h);
}
{
  const h = sanitizeCustomHtml('<div onclick="steal()">x</div>');
  ok('剔除 on* 事件属性', !/onclick/i.test(h), h);
}
{
  const h = sanitizeCustomHtml('<a href="javascript:alert(1)">x</a>');
  ok('剔除 javascript: 协议', !/javascript:/i.test(h), h);
}
{
  const h = sanitizeCustomHtml('<iframe src="//evil"></iframe><object></object><embed>');
  ok('剔除 iframe/object/embed', !/iframe|object|embed/i.test(h), h);
}
{
  const h = sanitizeCustomHtml('<base href="//evil"><meta http-equiv="refresh"><link rel="import"><style>*{}</style>');
  ok('剔除 base/meta/link/style', !/base|meta|link|<style/i.test(h), h);
}
{
  const h = sanitizeCustomHtml('<svg><script>alert(1)</script></svg>');
  ok('剔除 svg 内联脚本', !/script/i.test(h), h);
}
{
  const h = sanitizeCustomHtml('<div style="color:red; background:url(javascript:alert(1)); x:expression(alert(1))">y</div>');
  ok('内联 style 中和 expression/javascript', !/expression\(/i.test(h) && !/javascript:/i.test(h), h);
}
{
  const h = sanitizeCustomHtml('<form action="https://evil.com/steal" method="post"><input name="a"></form>');
  // 外链 action 被清空(空串 attr 会被 sanitize-html 顺手删掉)→ 无外链 action,提交回本页,安全。
  ok('form 外链 action 清空(防钓鱼外跳)', !/evil\.com/.test(h) && !/action="https/.test(h) && h.includes('<input'), h);
}
{
  const h = sanitizeCustomHtml('<form action="/site/forms/contact"><input name="a"></form>');
  ok('form 相对 action 保留', /action="\/site\/forms\/contact"/.test(h), h);
}

console.log('=== custom-html sanitizer:版面 + 插槽保留 ===');
{
  const h = sanitizeCustomHtml('<section class="hero"><h1>Title</h1><p>body</p><img src="https://x/a.png" alt="a"></section>');
  ok('保留版面标签 + class + 安全 img', h.includes('<section') && h.includes('class="hero"') && h.includes('<h1>Title') && h.includes('src="https://x/a.png"'), h);
}
{
  const h = sanitizeCustomHtml('<img src="data:image/png;base64,iVBOR">');
  ok('img 允许 data: 协议', /data:image\/png/.test(h), h);
}
{
  const h = sanitizeCustomHtml('<div data-sb-block="quoteForm" data-sb-variant="grid-3" data-sb-props=\'{"heading":"x"}\'></div>');
  ok('保留插槽属性 data-sb-*', /data-sb-block="quoteForm"/.test(h) && /data-sb-variant="grid-3"/.test(h) && /data-sb-props/.test(h), h);
}

console.log('=== custom-css sanitizer ===');
{
  const c = sanitizeCustomCss('@import url("//evil/x.css"); body{color:red}');
  ok('CSS 剔除 @import', !/@import/i.test(c) && /color:red/.test(c), c);
}
{
  const c = sanitizeCustomCss('.a{width:expression(alert(1)); behavior:url(x.htc)}');
  // 中和后:expression(→x-blocked( ; behavior:→x-behavior: 。断言原始危险构造不再出现。
  ok('CSS 中和 expression/behavior', !/expression\(/i.test(c) && !/(^|[\s;{])behavior\s*:/i.test(c), c);
}
{
  const c = sanitizeCustomCss('.a{background:url(https://evil/track.gif)}');
  ok('CSS 外链 url() 中和为 about:blank', /url\(about:blank\)/.test(c) && !/evil/.test(c), c);
}
{
  const c = sanitizeCustomCss('.a{background:url("/uploads/t/bg.jpg")}');
  ok('CSS 相对 url() 保留', /\/uploads\/t\/bg\.jpg/.test(c), c);
}
{
  // 🔴 存储型 XSS 防线:<style> 逃逸。安全属性=无 `</`(无法闭合 <style> rawtext);
  // 残留的裸 <script 无害(<style> 内只有 </style 能闭合,无 </ 即无法逃逸)。
  const c = sanitizeCustomCss('x{}</style><script>alert(1)</script><style>');
  ok('CSS </style> 逃逸被剔除(无 </)', !/<\//.test(c), c);
}
{
  // 单次替换重构绕过:<<//style → 循环剔除后不应残留 </。
  const c = sanitizeCustomCss('a{}<<//style><script>alert(1)</script>');
  ok('CSS 重构绕过 <<//style 被循环剔除', !/<\//.test(c), c);
}

{
  // <picture><source> 是仿站里最常见的响应式图写法。source 有属性白名单却不在
  // ALLOWED_TAGS 里的时候,discard 模式会**静默**丢掉整个 <source> —— 保存后图源全没了,
  // 页面还照常渲染,没有任何报错。这条钉住"属性白名单和标签白名单必须同时存在"。
  const h = sanitizeCustomHtml(
    '<picture><source srcset="/uploads/t/a.webp" type="image/webp"><img src="/uploads/t/a.jpg" alt="a"></picture>',
  );
  ok(
    '<picture><source> 保留(响应式图源不被静默丢弃)',
    /<source[^>]*srcset="\/uploads\/t\/a\.webp"/.test(h) && /<img[^>]*a\.jpg/.test(h),
    h,
  );
}
{
  // 但 source 不能成为新的绕过口:危险协议照样要被清掉。
  const h = sanitizeCustomHtml('<picture><source srcset="javascript:alert(1)"></picture>');
  ok('<source> 上的 javascript: 被剔除', !/javascript:/i.test(h), h);
}

console.log(`\n=== 结果: ${pass} PASS / ${fail} FAIL ===`);
if (fail > 0) process.exit(1);
