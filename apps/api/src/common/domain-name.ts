// 域名结构判定:主域是哪个、给定主机名是不是根域(apex)。
//
// 抽成共用工具而不是各处各抄一份 —— 这个仓库里已经因为"抄一份类型"被咬过两次
// (RevisionEntityType、DomainStatus),复合后缀表同理:
// aeo 那边判竞品归并、域名接入这边判 apex,用的是同一套知识,
// 分开维护迟早出现"一边认 com.cn 一边不认"的诡异不一致。
//
// 没有引入完整的 Public Suffix List:那是一份几千行、需要定期更新的清单,
// 而我们只需要覆盖客户实际会用的后缀。列表之外的按"两段即主域"处理 ——
// 判断错的后果只是给出的接入指引不够精准,不会造成数据错误。

// 两段式公共后缀。客户实际用得到的就这些;不全但够用,且不会静默出错。
const COMPOUND_SUFFIXES = new Set([
  'com.cn',
  'net.cn',
  'org.cn',
  'gov.cn',
  'co.uk',
  'org.uk',
  'com.au',
  'net.au',
  'co.jp',
  'co.kr',
  'com.br',
  'com.hk',
  'com.tw',
  'com.sg',
  'co.nz',
  'com.mx',
]);

export function normalizeHost(raw: string): string {
  return raw.trim().toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
}

// 可注册主域:acme.com → acme.com;shop.acme.com → acme.com;
// acme.com.cn → acme.com.cn;shop.acme.com.cn → acme.com.cn。
export function registrableDomain(host: string): string {
  const h = host.trim().toLowerCase().replace(/\.$/, '');
  const parts = h.split('.');
  if (parts.length <= 2) return h;
  const lastTwo = parts.slice(-2).join('.');
  return COMPOUND_SUFFIXES.has(lastTwo)
    ? parts.slice(-3).join('.')
    : lastTwo;
}

// 是不是根域(zone apex)。根域**不能用普通 CNAME** —— 这是 DNS 规范限制,
// 不是某个服务商的毛病:apex 上必须有 SOA/NS 记录,而 CNAME 不允许与其他记录共存。
// 多数 DNS 面板会直接拒绝在根域添加 CNAME。
export function isApexHost(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/\.$/, '');
  return h === registrableDomain(h);
}

// 给根域推荐的 www 备选。acme.com → www.acme.com。
export function wwwVariant(host: string): string {
  const h = host.trim().toLowerCase().replace(/\.$/, '');
  return h.startsWith('www.') ? h : `www.${h}`;
}
