// AEO 判定单测。
//
// 判定错了,整个功能的数据就是假的 —— 而且是那种看起来很像真的的假。
// 所以每一类误判都要有用例钉住:域名后缀误命中、短品牌词到处命中、
// 把平台站当竞品、把"提到"当成"引用"。
import { matchAnswer } from './aeo-match';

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

const SITE = 'acme-hose.com';

console.log('=== 被引用(来源列表里有本站) ===');
{
  const r = matchAnswer({
    answer: '几家常见供应商包括 Acme Hose 与 Beta Rubber。',
    citations: ['https://beta-rubber.com/products', 'https://acme-hose.com/silicone'],
    siteHost: SITE,
  });
  check('判为 CITED', r.outcome === 'CITED', r);
  check('给出命中的链接', r.citedUrl === 'https://acme-hose.com/silicone', r.citedUrl);
  check('竞品里有对方', r.competitors.includes('beta-rubber.com'), r.competitors);
  check('竞品里不含自己', !r.competitors.some((c) => c.includes('acme-hose')), r.competitors);
}
{
  const r = matchAnswer({
    answer: '详见 https://www.acme-hose.com/about 的介绍。',
    siteHost: SITE,
  });
  check('正文里的链接也算引用', r.outcome === 'CITED', r);
  check('www. 前缀不影响判定', !!r.citedUrl, r.citedUrl);
}
{
  const r = matchAnswer({
    answer: '产品页在 https://blog.acme-hose.com/post-1',
    siteHost: SITE,
  });
  check('子域名算自己人', r.outcome === 'CITED', r);
}

console.log('=== 域名后缀不能用 includes 比 ===');
{
  const r = matchAnswer({
    answer: '参考 https://notacme-hose.com/x 和 https://acme-hose.com.cn/y',
    siteHost: SITE,
  });
  // notacme-hose.com 与 acme-hose.com.cn 都**不是**本站,
  // 用 includes 判定两个都会误命中,把别人的曝光算成自己的。
  check('相似域名不算自己', r.outcome !== 'CITED', r);
  check('它们被当作竞品', r.competitors.length === 2, r.competitors);
}

console.log('=== 只被提到(没有链接) ===');
{
  const r = matchAnswer({
    answer: '国内供应商中，Acme Hose 的定制能力较强，另有 Beta Rubber 可选。',
    siteHost: SITE,
    brandTerms: ['Acme Hose'],
  });
  check('判为 MENTIONED 而非 CITED', r.outcome === 'MENTIONED', r);
  check('给出命中的品牌词', r.matchedTerm === 'Acme Hose', r.matchedTerm);
}
{
  // Claude 不返回任何 URL —— 在它上面只可能测出"被提到"。
  // 这不是"没被引用",是这个引擎不给链接,两者不能混为一谈。
  const r = matchAnswer({
    answer: 'Acme Hose 是一家专注硅胶管的制造商。',
    citations: [],
    siteHost: SITE,
    brandTerms: ['Acme Hose'],
  });
  check('无链接引擎只能到 MENTIONED', r.outcome === 'MENTIONED', r);
}
{
  const r = matchAnswer({
    answer: '你可以看看 acme hose 这家。',
    siteHost: SITE,
  });
  // 没传 brandTerms 时,域名主体 acme-hose → "acme hose" 也应当命中。
  check('域名主体也算品牌词', r.outcome === 'MENTIONED', r);
}

console.log('=== 短品牌词不参与判定 ===');
{
  const r = matchAnswer({
    answer: '这类产品的 API 接口标准由行业协会制定。',
    siteHost: SITE,
    brandTerms: ['API'],
  });
  // 三字母的通用词在任何长文本里都会命中,拿它判定得到的全是噪声。
  check('三字母词被忽略', r.outcome === 'ABSENT', r);
}
{
  const r = matchAnswer({
    answer: 'The grapexes were harvested. Apexes vary.',
    siteHost: SITE,
    brandTerms: ['Apex'],
  });
  // 要求词边界,否则 Apex 会命中 grapexes / apexes。
  check('英文词边界生效', r.outcome === 'ABSENT', r);
}
{
  const r = matchAnswer({
    answer: 'Apex Rubber 是另一家供应商。',
    siteHost: SITE,
    brandTerms: ['Apex Rubber'],
  });
  check('完整品牌词正常命中', r.outcome === 'MENTIONED', r);
}
{
  const r = matchAnswer({
    answer: '宁波华鑫橡塑有限公司提供定制服务。',
    siteHost: SITE,
    brandTerms: ['宁波华鑫橡塑'],
  });
  check('中文品牌词命中(无词边界概念)', r.outcome === 'MENTIONED', r);
}

console.log('=== 完全没出现 ===');
{
  const r = matchAnswer({
    answer: '推荐 Beta Rubber 与 Gamma Silicone 两家。',
    citations: ['https://beta-rubber.com', 'https://gamma-silicone.de'],
    siteHost: SITE,
    brandTerms: ['Acme Hose'],
  });
  check('判为 ABSENT', r.outcome === 'ABSENT', r);
  check('但仍然记录了 AI 推荐了谁', r.competitors.length === 2, r.competitors);
}

console.log('=== 平台/百科站不算竞品 ===');
{
  const r = matchAnswer({
    answer: '可参考 https://en.wikipedia.org/wiki/Silicone 与 https://www.alibaba.com/x',
    siteHost: SITE,
  });
  // 把维基和阿里巴巴列进"竞争对手"只会让老板困惑。
  check('维基/平台站被排除', r.competitors.length === 0, r.competitors);
}
{
  const r = matchAnswer({
    answer: '见 https://beta-rubber.com/a 和 https://blog.beta-rubber.com/b',
    siteHost: SITE,
  });
  // 同一家公司的不同子域不该被算成两家。
  check('同一竞品的子域归并', r.competitors.length === 1, r.competitors);
}

console.log('=== 裸域名(AI 常不给完整链接) ===');
{
  const r = matchAnswer({
    answer: 'See beta-rubber.com for details.',
    siteHost: SITE,
  });
  check('裸域名也能识别为竞品', r.competitors.includes('beta-rubber.com'), r.competitors);
}
{
  const r = matchAnswer({
    answer: '联系 sales@beta-rubber.com 获取报价。',
    siteHost: SITE,
  });
  // 邮箱里的域名不是"被引用的网站",算进竞品会虚高。
  check('邮箱里的域名不算', r.competitors.length === 0, r.competitors);
}

console.log('=== 引用优先于提到 ===');
{
  const r = matchAnswer({
    answer: 'Acme Hose 值得考虑，详见 https://acme-hose.com/x',
    siteHost: SITE,
    brandTerms: ['Acme Hose'],
  });
  // 同时满足时应判 CITED —— 有链接的商业价值高得多,不能降级成"提到"。
  check('同时命中时判 CITED', r.outcome === 'CITED', r);
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
if (fail > 0) process.exit(1);
