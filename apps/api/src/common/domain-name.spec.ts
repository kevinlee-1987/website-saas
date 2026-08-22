// 域名结构判定单测。
//
// 判错的后果不是崩溃,是**给客户一条他加不上的记录**然后让他自己卡在那里 ——
// 这类错误没有报错、没有日志,只会变成一句"你们这个域名怎么绑不上"。
import { registrableDomain, isApexHost, wwwVariant, normalizeHost } from './domain-name';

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

console.log('=== 可注册主域 ===');
{
  check('acme.com', registrableDomain('acme.com') === 'acme.com');
  check('shop.acme.com → acme.com', registrableDomain('shop.acme.com') === 'acme.com');
  check('a.b.c.acme.com → acme.com', registrableDomain('a.b.c.acme.com') === 'acme.com');
}
{
  // 复合后缀是最容易错的一类:按"取后两段"会算出 com.cn 这种不是域名的东西。
  check('acme.com.cn', registrableDomain('acme.com.cn') === 'acme.com.cn');
  check('shop.acme.com.cn → acme.com.cn', registrableDomain('shop.acme.com.cn') === 'acme.com.cn');
  check('acme.co.uk', registrableDomain('acme.co.uk') === 'acme.co.uk');
  check('www.acme.co.uk → acme.co.uk', registrableDomain('www.acme.co.uk') === 'acme.co.uk');
}

console.log('=== 是不是根域 ===');
{
  // 根域不能用普通 CNAME —— 这是 DNS 规范限制,多数面板会直接拒绝。
  // 判错就等于让客户去加一条加不上的记录。
  check('acme.com 是根域', isApexHost('acme.com') === true);
  check('www.acme.com 不是', isApexHost('www.acme.com') === false);
  check('shop.acme.com 不是', isApexHost('shop.acme.com') === false);
  check('acme.com.cn 是根域', isApexHost('acme.com.cn') === true);
  check('www.acme.com.cn 不是', isApexHost('www.acme.com.cn') === false);
  check('acme.co.uk 是根域', isApexHost('acme.co.uk') === true);
}
{
  // 尾点是合法 FQDN 写法,不该因此判成不同的域名。
  check('尾点不影响判定', isApexHost('acme.com.') === true);
  check('大写不影响判定', isApexHost('ACME.COM') === true);
}

console.log('=== www 备选 ===');
{
  check('acme.com → www.acme.com', wwwVariant('acme.com') === 'www.acme.com');
  check('已是 www 则不重复加', wwwVariant('www.acme.com') === 'www.acme.com');
  check('acme.com.cn → www.acme.com.cn', wwwVariant('acme.com.cn') === 'www.acme.com.cn');
}

console.log('=== 归一化 ===');
{
  check('去尾点', normalizeHost('acme.com.') === 'acme.com');
  check('去 www 前缀', normalizeHost('www.acme.com') === 'acme.com');
  check('转小写', normalizeHost('ACME.com') === 'acme.com');
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
if (fail > 0) process.exit(1);
