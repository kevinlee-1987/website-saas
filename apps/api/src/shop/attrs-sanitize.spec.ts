// attrs-sanitize 单测:Unicode 放行 + 攻击向量拦截。tsx 直接跑,无需服务器/DB。
// 运行: npx tsx src/shop/attrs-sanitize.spec.ts
import { sanitizeAttrs } from './attrs-sanitize';

let pass = 0;
let fail = 0;
function ok(name: string, fn: () => void) {
  try {
    fn();
    pass++;
    console.log(`  PASS  ${name}`);
  } catch (e: any) {
    fail++;
    console.log(`  FAIL  ${name}:`, e?.message ?? e);
  }
}
function rejects(name: string, input: unknown) {
  let threw = false;
  try {
    sanitizeAttrs(input);
  } catch {
    threw = true;
  }
  if (threw) {
    pass++;
    console.log(`  PASS  ${name}`);
  } else {
    fail++;
    console.log(`  FAIL  ${name}: 应拒绝但放行`);
  }
}
function eq(a: unknown, b: unknown) {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error(`期望 ${JSON.stringify(b)} 实得 ${JSON.stringify(a)}`);
  }
}

const CTRL = String.fromCharCode(1); // 控制字符

// 放行:中文/含空格/数字
ok('中文属性值放行', () =>
  eq(sanitizeAttrs({ 颜色: '黑', 材质: '304 不锈钢', 尺码: '均码' }), {
    颜色: '黑',
    材质: '304 不锈钢',
    尺码: '均码',
  }),
);
ok('英文 + 数字放行', () =>
  eq(sanitizeAttrs({ color: 'red', qty: 5 }), { color: 'red', qty: 5 }),
);
ok('空对象放行', () => eq(sanitizeAttrs({}), {}));
ok('null/undefined -> {}', () => {
  eq(sanitizeAttrs(null), {});
  eq(sanitizeAttrs(undefined), {});
});

// 拦截:原型污染
rejects('__proto__ 键拒', JSON.parse('{"__proto__":{"x":1}}'));
rejects('constructor 键拒', { constructor: 'x' });
rejects('prototype 键拒', { prototype: 'x' });

// 拦截:XSS/HTML 注入
rejects('< 拒', { color: '<b>x' });
rejects('> 拒', { color: 'x>y' });
rejects('javascript: 拒', { color: 'javascript:alert(1)' });
rejects('data:text/html 拒', { color: 'data:text/html,x' });

// 拦截:控制字符 / 超长 / 非法类型
rejects('控制字符拒', { color: 'a' + CTRL + 'b' });
rejects('超长值拒', { color: 'x'.repeat(257) });
rejects('嵌套对象值拒', { color: { nested: 1 } });
rejects('数组入参拒', [1, 2, 3]);

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
if (fail > 0) process.exit(1);
