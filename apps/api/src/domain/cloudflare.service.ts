import { Injectable, Logger } from '@nestjs/common';

// Cloudflare for SaaS — Custom Hostnames 客户端。
// token 为空 → stub 模式(本地无 CF 也能跑通应用层),不发任何网络请求。
// 真实模式调 https://api.cloudflare.com/client/v4。
// CF 内部错误绝不透传客户端:catch 后记日志,对外只暴露归一化结果。

export interface CfTxtRecord {
  name: string;
  value: string;
}

export interface CfHostnameResult {
  id: string;
  status: string; // CF custom_hostname.status (pending / active / ...)
  ssl: string; // CF ssl.status (pending_validation / active / ...)
  /** 归属验证 TXT(证明这个域名是客户的) */
  ownership?: CfTxtRecord;
  /** 证书 DCV TXT(签发证书用) */
  certValidation?: CfTxtRecord;
}

const CF_API_BASE = 'https://api.cloudflare.com/client/v4';

@Injectable()
export class CloudflareService {
  private readonly logger = new Logger(CloudflareService.name);
  private readonly token = (process.env.CF_API_TOKEN ?? '').trim();
  private readonly zoneId = (process.env.CF_ZONE_ID ?? '').trim();

  // token 为空 → stub。便于本地 / CI 在无 CF 凭据时跑通全链路。
  get isStub(): boolean {
    return !this.token || !this.zoneId;
  }

  get fallbackOrigin(): string {
    return (process.env.CF_FALLBACK_ORIGIN ?? '').trim();
  }

  async createCustomHostname(hostname: string): Promise<CfHostnameResult> {
    if (this.isStub) {
      // stub 也要给出 TXT 记录:两步接入流程(先验证、再切 CNAME)
      // 是本期的核心改动,不给记录就在本地验证不了。
      return {
        id: 'stub_' + Math.random().toString(36).slice(2, 12),
        status: 'pending',
        ssl: 'pending_validation',
        ownership: {
          name: `_cf-custom-hostname.${hostname}`,
          value: 'stub-ownership-token',
        },
        certValidation: {
          name: `_acme-challenge.${hostname}`,
          value: 'stub-dcv-token',
        },
      };
    }
    try {
      const res = await fetch(
        `${CF_API_BASE}/zones/${this.zoneId}/custom_hostnames`,
        {
          method: 'POST',
          headers: this.headers(),
          body: JSON.stringify({
            hostname,
            ssl: {
              // **TXT 而不是 HTTP DCV**。
              // HTTP DCV 要求 CNAME 先指过来才能签证书,可客户的域名此刻多半
              // 正跑着老网站 —— 他一改 CNAME,流量立刻过来而证书还没签出,
              // 访客看到满屏证书错误,可能持续几分钟到几十分钟。
              // TXT 验证不碰任何现有解析:证书在后台先签好,确认就绪后再切 CNAME,
              // 切换是瞬时且无中断的。
              method: 'txt',
              type: 'dv',
              settings: { min_tls_version: '1.2' },
            },
          }),
        },
      );
      const json = (await res.json()) as CfApiResponse;
      if (!res.ok || !json.success || !json.result) {
        this.logger.error(
          `CF create custom_hostname 失败 (${res.status}): ${JSON.stringify(json.errors ?? json)}`,
        );
        return { id: '', status: 'error', ssl: 'error' };
      }
      return this.fromResult(json.result);
    } catch (e) {
      this.logger.error(`CF create custom_hostname 异常: ${String(e)}`);
      return { id: '', status: 'error', ssl: 'error' };
    }
  }

  async getCustomHostname(id: string): Promise<CfHostnameResult> {
    if (this.isStub) {
      // stub:无法回查真实状态。固定返回 pending —— 本地要验证"证书就绪"
      // 这一步时,由 e2e 直接改库模拟 CF 侧结果(与域名 ACTIVE 同做法)。
      return { id, status: 'pending', ssl: 'pending_validation' };
    }
    try {
      const res = await fetch(
        `${CF_API_BASE}/zones/${this.zoneId}/custom_hostnames/${id}`,
        { method: 'GET', headers: this.headers() },
      );
      const json = (await res.json()) as CfApiResponse;
      if (!res.ok || !json.success || !json.result) {
        this.logger.error(
          `CF get custom_hostname 失败 (${res.status}): ${JSON.stringify(json.errors ?? json)}`,
        );
        return { id, status: 'error', ssl: 'error' };
      }
      return this.fromResult(json.result);
    } catch (e) {
      this.logger.error(`CF get custom_hostname 异常: ${String(e)}`);
      return { id, status: 'error', ssl: 'error' };
    }
  }

  async deleteCustomHostname(id: string): Promise<void> {
    if (this.isStub) return; // 空操作
    try {
      const res = await fetch(
        `${CF_API_BASE}/zones/${this.zoneId}/custom_hostnames/${id}`,
        { method: 'DELETE', headers: this.headers() },
      );
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as CfApiResponse | null;
        // 删除失败不阻断本地删行(CF 上残留靠对账清理);仅记日志。
        this.logger.warn(
          `CF delete custom_hostname 失败 (${res.status}): ${JSON.stringify(json?.errors ?? '')}`,
        );
      }
    } catch (e) {
      this.logger.warn(`CF delete custom_hostname 异常: ${String(e)}`);
    }
  }

  private headers(): Record<string, string> {
    return {
      authorization: `Bearer ${this.token}`,
      'content-type': 'application/json',
    };
  }

  private fromResult(r: CfHostnameRecord): CfHostnameResult {
    // 证书 DCV 记录在 ssl.validation_records 里,创建后不一定立刻有值,
    // 所以取不到不算错误 —— 轮询时会再来一次。
    const dcv = (r.ssl?.validation_records ?? []).find((v) => v?.txt_name && v?.txt_value);
    return {
      id: r.id ?? '',
      status: r.status ?? 'pending',
      ssl: r.ssl?.status ?? 'pending_validation',
      ownership:
        r.ownership_verification?.name && r.ownership_verification?.value
          ? {
              name: r.ownership_verification.name,
              value: r.ownership_verification.value,
            }
          : undefined,
      certValidation: dcv ? { name: dcv.txt_name!, value: dcv.txt_value! } : undefined,
    };
  }
}

interface CfHostnameRecord {
  id?: string;
  status?: string;
  ssl?: {
    status?: string;
    validation_records?: { txt_name?: string; txt_value?: string }[];
  };
  ownership_verification?: { type?: string; name?: string; value?: string };
}

interface CfApiResponse {
  success?: boolean;
  errors?: unknown;
  result?: CfHostnameRecord;
}
