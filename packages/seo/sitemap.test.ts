// packages/seo/sitemap.test.ts
// 纯函数单测,不依赖服务器 / DB。运行: npx tsx packages/seo/sitemap.test.ts
// 覆盖:URL 正确包含、PUBLISHED 过滤(noIndex)、XML 转义、hreflang 输出、canonical 防重复、robots。

import {
  generateSitemap,
  generateSitemapIndex,
  generateRobots,
  escapeXml,
} from './index';
import type { SitemapEntry } from './index';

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

const baseUrl = 'https://demo.example.com';

console.log('=== escapeXml ===');
check('转义 &', escapeXml('a&b') === 'a&amp;b');
check('转义 < >', escapeXml('<x>') === '&lt;x&gt;');
check('转义引号', escapeXml(`"'`) === '&quot;&apos;');
check(
  '& 不二次转义',
  escapeXml('a & <b>') === 'a &amp; &lt;b&gt;',
  escapeXml('a & <b>'),
);

console.log('=== generateSitemap / URL 包含 ===');
const entries: SitemapEntry[] = [
  { path: '/blog/hello-world', lastmod: '2026-06-01', changefreq: 'weekly', priority: 0.8 },
  { path: '/products/widget', lastmod: '2026-06-02', priority: 0.9 },
];
const xml = generateSitemap({ site: { baseUrl }, entries });
check('含 declaration', xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'), xml.slice(0, 40));
check('含 urlset', xml.includes('<urlset'));
check('含 xhtml 命名空间', xml.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'));
check(
  '含 post 绝对 URL',
  xml.includes('<loc>https://demo.example.com/blog/hello-world</loc>'),
  xml,
);
check(
  '含 product 绝对 URL',
  xml.includes('<loc>https://demo.example.com/products/widget</loc>'),
);
check('含 lastmod', xml.includes('<lastmod>2026-06-01</lastmod>'));
check('含 changefreq', xml.includes('<changefreq>weekly</changefreq>'));
check('priority 格式化为 0.8', xml.includes('<priority>0.8</priority>'));
check('priority 钳制 0.9', xml.includes('<priority>0.9</priority>'));

console.log('=== noIndex 过滤 (相当于非 PUBLISHED / 不收录) ===');
const xml2 = generateSitemap({
  site: { baseUrl },
  entries: [
    { path: '/blog/visible' },
    { path: '/blog/hidden', noIndex: true },
  ],
});
check('含 visible', xml2.includes('/blog/visible'));
check('排除 noIndex 页', !xml2.includes('/blog/hidden'), xml2);

console.log('=== XML 转义 (slug 含 & / < ) ===');
const xml3 = generateSitemap({
  site: { baseUrl },
  entries: [{ path: '/blog/a&b<c>"d\'e' }],
});
check(
  '特殊字符被转义',
  xml3.includes('<loc>https://demo.example.com/blog/a&amp;b&lt;c&gt;&quot;d&apos;e</loc>'),
  xml3,
);
check('原始 & 不出现在 loc', !xml3.includes('a&b'), xml3);
check('原始 < 不出现', !xml3.includes('b<c'), xml3);

console.log('=== hreflang 输出 (多语言防重复) ===');
const xml4 = generateSitemap({
  site: { baseUrl },
  entries: [
    {
      path: '/blog/multi',
      hreflang: [
        { lang: 'en', url: '/en/blog/multi' },
        { lang: 'zh-CN', url: 'https://demo.example.com/zh/blog/multi' },
        { lang: 'x-default', url: '/blog/multi' },
      ],
    },
  ],
});
check(
  'hreflang en 输出',
  xml4.includes(
    '<xhtml:link rel="alternate" hreflang="en" href="https://demo.example.com/en/blog/multi" />',
  ),
  xml4,
);
check(
  'hreflang zh-CN 绝对 URL 原样',
  xml4.includes('hreflang="zh-CN" href="https://demo.example.com/zh/blog/multi"'),
);
check('hreflang x-default 输出', xml4.includes('hreflang="x-default"'));

console.log('=== canonical 防重复收录 ===');
const xml5 = generateSitemap({
  site: { baseUrl },
  entries: [
    { path: '/blog/dup', canonicalUrl: '/blog/original' }, // canonical 指别处 → 不收录
    { path: '/blog/self', canonicalUrl: '/blog/self' }, // canonical 指自身 → 收录
  ],
});
check('canonical 指他处的页被排除', !xml5.includes('/blog/dup'), xml5);
check('canonical 指自身的页被收录', xml5.includes('/blog/self'));

console.log('=== robots.txt ===');
const robots = generateRobots({
  site: { baseUrl },
  allowIndexing: true,
  disallowPaths: ['/blog/hidden', '/products/secret'],
});
check('robots 含 User-agent', robots.includes('User-agent: *'));
check('robots 含 Allow /', robots.includes('Allow: /'));
check('robots Disallow noIndex 页', robots.includes('Disallow: /blog/hidden'), robots);
check('robots Disallow product', robots.includes('Disallow: /products/secret'));
check(
  'robots 含 sitemap 绝对地址',
  robots.includes('Sitemap: https://demo.example.com/site/sitemap.xml'),
  robots,
);

const robotsBlocked = generateRobots({ site: { baseUrl }, allowIndexing: false });
check('整站不收录时 Disallow /', robotsBlocked.includes('Disallow: /'));
check('整站不收录时无 Allow', !robotsBlocked.includes('Allow: /'), robotsBlocked);

console.log('=== sitemap index(分片) ===');
{
  // 单个 sitemap 有 50000 条 / 50MB 硬上限。以前的做法是每类取前 25000 条
  // 然后**静默截断** —— 内容一多,后面的页面永远不会被收录,而且毫无对外迹象,
  // 客户只会觉得"我发的东西 Google 搜不到",根本查不到原因。
  const idx = generateSitemapIndex({
    sitemaps: [
      { loc: 'https://demo.example.com/site/sitemap-posts-1.xml' },
      { loc: 'https://demo.example.com/site/sitemap-posts-2.xml', lastmod: '2026-08-01' },
    ],
  });
  check('是 sitemapindex 而非 urlset', idx.includes('<sitemapindex'), idx);
  check('不含 urlset', !idx.includes('<urlset'), idx);
  check('列出第一个分片', idx.includes('sitemap-posts-1.xml'), idx);
  check('列出第二个分片', idx.includes('sitemap-posts-2.xml'), idx);
  check('lastmod 可选', idx.includes('<lastmod>2026-08-01</lastmod>'), idx);
  check(
    '声明了命名空间',
    idx.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'),
    idx,
  );
}
{
  // URL 里的 & 必须转义,否则整个 XML 解析失败,搜索引擎会直接丢弃这份 sitemap。
  const idx = generateSitemapIndex({
    sitemaps: [{ loc: 'https://demo.example.com/site/sitemap.xml?a=1&b=2' }],
  });
  check('URL 里的 & 被转义', idx.includes('&amp;b=2'), idx);
  check('不残留裸 &', !/&(?!amp;|lt;|gt;|quot;|apos;|#)/.test(idx), idx);
}
{
  const idx = generateSitemapIndex({ sitemaps: [] });
  check(
    '空分片列表仍是合法 XML',
    idx.includes('<sitemapindex') && idx.includes('</sitemapindex>'),
    idx,
  );
}

console.log('\n========================================');
console.log(`结果: ${pass} 通过, ${fail} 失败`);
console.log('========================================');
if (fail > 0) process.exit(1);
