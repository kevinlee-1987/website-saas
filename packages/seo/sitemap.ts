// packages/seo/sitemap.ts
// 纯函数 sitemap.xml / robots.txt 生成器。
// 输入:站点信息 + 归一化条目数组;输出:字符串。不触 DB / 网络 / NestJS。

import type {
  HreflangAlternate,
  RobotsInput,
  SitemapEntry,
  SitemapInput,
} from './types';

// ---------- 安全:XML 转义 ----------
// 防 slug / title / url 里的 & < > " ' 破坏 XML 结构或注入。
// 顺序重要:& 必须先转,否则会二次转义后续实体。
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// 去掉尾斜杠,保证拼接不出现双斜杠。
function trimTrailingSlash(s: string): string {
  return s.replace(/\/+$/, '');
}

// 把相对 path 拼成绝对 URL;已是 http(s) 绝对地址则原样返回。
function toAbsoluteUrl(baseUrl: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const base = trimTrailingSlash(baseUrl);
  const path = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${path}`;
}

// canonical 落到 sitemap 的过滤:noIndex 不收录;canonical 指向他处(非自身)也不收录,防重复。
function isIndexable(baseUrl: string, e: SitemapEntry): boolean {
  if (e.noIndex) return false;
  if (e.canonicalUrl) {
    const self = toAbsoluteUrl(baseUrl, e.path);
    const canon = toAbsoluteUrl(baseUrl, e.canonicalUrl);
    if (trimTrailingSlash(canon) !== trimTrailingSlash(self)) return false;
  }
  return true;
}

function renderHreflang(
  baseUrl: string,
  alts: HreflangAlternate[] | undefined,
): string {
  if (!alts || alts.length === 0) return '';
  return alts
    .filter((a) => a && typeof a.lang === 'string' && typeof a.url === 'string')
    .map((a) => {
      const href = escapeXml(toAbsoluteUrl(baseUrl, a.url));
      const lang = escapeXml(a.lang);
      return `    <xhtml:link rel="alternate" hreflang="${lang}" href="${href}" />`;
    })
    .join('\n');
}

function renderUrlNode(baseUrl: string, e: SitemapEntry): string {
  const loc = escapeXml(toAbsoluteUrl(baseUrl, e.path));
  const lines: string[] = ['  <url>', `    <loc>${loc}</loc>`];
  if (e.lastmod) lines.push(`    <lastmod>${escapeXml(e.lastmod)}</lastmod>`);
  if (e.changefreq)
    lines.push(`    <changefreq>${escapeXml(e.changefreq)}</changefreq>`);
  if (typeof e.priority === 'number' && Number.isFinite(e.priority)) {
    const p = Math.min(1, Math.max(0, e.priority));
    lines.push(`    <priority>${p.toFixed(1)}</priority>`);
  }
  const hreflang = renderHreflang(baseUrl, e.hreflang);
  if (hreflang) lines.push(hreflang);
  lines.push('  </url>');
  return lines.join('\n');
}

// ---------- sitemap.xml ----------
export function generateSitemap(input: SitemapInput): string {
  const { site, entries } = input;
  const baseUrl = site.baseUrl;
  const nodes = entries
    .filter((e) => isIndexable(baseUrl, e))
    .map((e) => renderUrlNode(baseUrl, e))
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    nodes,
    '</urlset>',
    '',
  ]
    .filter((l) => l !== '')
    .join('\n')
    .concat('\n');
}

// ---------- sitemap index ----------
// 单个 sitemap 有 50000 条 URL / 50MB 的硬上限,超了搜索引擎直接不收。
// 内容一多就必须拆成多个分片 + 一个索引文件指向它们。
//
// 之前的做法是每类取前 25000 条然后**静默截断**(只打一条 warn):
// 站点内容一多,后面的页面就永远不会被收录,而且没有任何对外迹象 ——
// 客户只会觉得"我发的东西 Google 搜不到",查不到原因。
export function generateSitemapIndex(input: {
  /** 各分片的完整 URL */
  sitemaps: { loc: string; lastmod?: string }[];
}): string {
  const nodes = input.sitemaps
    .map((s) => {
      const bits = [`    <loc>${escapeXml(s.loc)}</loc>`];
      if (s.lastmod) bits.push(`    <lastmod>${escapeXml(s.lastmod)}</lastmod>`);
      return ['  <sitemap>', ...bits, '  </sitemap>'].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    nodes,
    '</sitemapindex>',
  ]
    .filter((l) => l !== '')
    .join('\n')
    .concat('\n');
}

// ---------- robots.txt ----------
export function generateRobots(input: RobotsInput): string {
  const { site } = input;
  const baseUrl = trimTrailingSlash(site.baseUrl);
  const allow = input.allowIndexing !== false;
  const includeSitemap = input.includeSitemap !== false;
  const lines: string[] = ['User-agent: *'];

  if (!allow) {
    // 整站不收录(免费版 / 站点关闭)。
    lines.push('Disallow: /');
  } else {
    lines.push('Allow: /');
    // 屏蔽 noIndex 的具体内容页。
    // 纵深防御:剥离 CR/LF 与控制字符,即便上游 slug 校验被绕过也不能注入额外 robots 指令。
    const seen = new Set<string>();
    for (const raw of input.disallowPaths ?? []) {
      if (!raw) continue;
      // eslint-disable-next-line no-control-regex
      const p = raw.replace(/[\x00-\x1f\x7f]/g, '');
      if (!p) continue;
      const path = p.startsWith('/') ? p : `/${p}`;
      if (seen.has(path)) continue;
      seen.add(path);
      lines.push(`Disallow: ${path}`);
    }
  }

  if (includeSitemap) {
    lines.push('');
    lines.push(`Sitemap: ${baseUrl}/site/sitemap.xml`);
  }

  return lines.join('\n') + '\n';
}
