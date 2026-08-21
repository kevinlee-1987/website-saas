import { Injectable, Logger } from '@nestjs/common';
import { openSecret } from '../common/secret-box';

// Google Search Console / Site Verification 的最小客户端。
//
// 与 AI provider 同一套惯例:**没有配 OAuth 凭证时自动走 stub**,
// 这样 e2e 能跑通完整业务链路而不依赖外部服务、不烧配额、不受网络波动影响。
// 真实连通性由人工联调确认一次即可。
//
// 只实现第一期需要的 4 个动作,不做通用 SDK 封装 —— 用不到的接口不写。

const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const VERIFY_BASE = 'https://www.googleapis.com/siteVerification/v1';
const GSC_BASE = 'https://www.googleapis.com/webmasters/v3';

export interface GscRow {
  date: string;        // YYYY-MM-DD
  query: string;
  page: string;
  clicks: number;
  impressions: number;
  position: number;
}

@Injectable()
export class GscClient {
  private readonly logger = new Logger(GscClient.name);

  // 凭证齐全才走真实 API。缺任一 → stub(与 AI provider 同口径)。
  get isLive(): boolean {
    return !!(
      process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() &&
      process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim()
    );
  }

  // refresh token → access token。每次调用都换,不做缓存:
  // 第一期的调用频率是「每站每天一次」,缓存带来的复杂度不值得。
  private async accessToken(sealedRefreshToken: string): Promise<string> {
    const refreshToken = openSecret(sealedRefreshToken);
    const res = await fetch(OAUTH_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? '',
        client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? '',
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });
    if (!res.ok) {
      // 授权失效是需要人工处理的状态(要重新授权),必须让调用方能区分出来。
      throw new Error(`GSC 授权刷新失败 (${res.status});该账号可能需要重新授权`);
    }
    const json = (await res.json()) as { access_token?: string };
    if (!json.access_token) throw new Error('GSC 授权响应缺少 access_token');
    return json.access_token;
  }

  // 取 meta 验证令牌。返回的是 content 值,由站点渲染进 <head>。
  async getVerificationToken(sealedToken: string, siteUrl: string): Promise<string> {
    if (!this.isLive) {
      // stub:形状与真实一致(google-site-verification 的 content 是一串 43 位 base64url)
      return `stub-verification-${Buffer.from(siteUrl).toString('base64url').slice(0, 32)}`;
    }
    const token = await this.accessToken(sealedToken);
    const res = await fetch(`${VERIFY_BASE}/token`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        verificationMethod: 'META',
        site: { type: 'SITE', identifier: siteUrl },
      }),
    });
    if (!res.ok) throw new Error(`取验证令牌失败 (${res.status})`);
    const json = (await res.json()) as { token?: string };
    if (!json.token) throw new Error('验证令牌响应为空');
    // 返回形如 <meta name="google-site-verification" content="XXX" /> 的整串,
    // 取出 content 值即可 —— 渲染层只需要那一段。
    const matched = /content="([^"]+)"/.exec(json.token);
    return matched?.[1] ?? json.token;
  }

  // 执行验证。Google 会去抓这个站点,抓不到 meta 就失败(新站/刚改 DNS 时很常见)。
  async verifySite(sealedToken: string, siteUrl: string): Promise<void> {
    if (!this.isLive) return;
    const token = await this.accessToken(sealedToken);
    const res = await fetch(`${VERIFY_BASE}/webResource?verificationMethod=META`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ site: { type: 'SITE', identifier: siteUrl } }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`站点验证失败 (${res.status}):${body.slice(0, 200)}`);
    }
  }

  // 把已验证站点加入该账号的 Search Console。
  async addSite(sealedToken: string, siteUrl: string): Promise<void> {
    if (!this.isLive) return;
    const token = await this.accessToken(sealedToken);
    const res = await fetch(`${GSC_BASE}/sites/${encodeURIComponent(siteUrl)}`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error(`加入 Search Console 失败 (${res.status})`);
  }

  // 拉某一天的 query × page 明细。单次上限 25000 行,靠 startRow 翻页。
  async fetchDay(
    sealedToken: string,
    siteUrl: string,
    date: string,
  ): Promise<GscRow[]> {
    if (!this.isLive) return stubDay(siteUrl, date);

    const token = await this.accessToken(sealedToken);
    const out: GscRow[] = [];
    const pageSize = 25000;

    for (let startRow = 0; ; startRow += pageSize) {
      const res = await fetch(
        `${GSC_BASE}/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
        {
          method: 'POST',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            startDate: date,
            endDate: date,
            dimensions: ['date', 'query', 'page'],
            rowLimit: pageSize,
            startRow,
          }),
        },
      );
      if (!res.ok) throw new Error(`拉取搜索数据失败 (${res.status})`);
      const json = (await res.json()) as {
        rows?: { keys: string[]; clicks: number; impressions: number; position: number }[];
      };
      const rows = json.rows ?? [];
      for (const r of rows) {
        const [rowDate, query, page] = r.keys;
        out.push({
          date: rowDate,
          query,
          page,
          clicks: Math.round(r.clicks ?? 0),
          impressions: Math.round(r.impressions ?? 0),
          position: r.position ?? 0,
        });
      }
      // 返回不足一页说明取完了
      if (rows.length < pageSize) break;
    }
    return out;
  }
}

// ---- stub:确定性假数据 ----
//
// 必须**确定性**(同一 siteUrl + date 永远产出同一批行),否则同步幂等性根本没法测:
// 重跑一次数据就变了,就分不清「行数变化」是幂等失效还是数据本身变了。
function stubDay(siteUrl: string, date: string): GscRow[] {
  const seedBase = [...`${siteUrl}${date}`].reduce((a, c) => a + c.charCodeAt(0), 0);
  const queries = [
    'stainless steel flange manufacturer',
    'pn16 flange supplier china',
    'custom cnc machining service',
    'what is a flange',
    'iso flange standard',
  ];
  return queries.map((query, i) => {
    const seed = seedBase + i * 37;
    return {
      date,
      query,
      page: `${siteUrl.replace(/\/$/, '')}/site/products/demo-${i + 1}`,
      clicks: seed % 7,
      impressions: 40 + (seed % 300),
      // 覆盖机会区间(8–20)与非机会区间,便于测「机会词识别」
      position: 3 + (seed % 22),
    };
  });
}
