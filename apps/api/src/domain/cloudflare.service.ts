import { Injectable, Logger } from '@nestjs/common';

// Cloudflare for SaaS — Custom Hostnames 客户端。
// token 为空 → stub 模式(本地无 CF 也能跑通应用层),不发任何网络请求。
// 真实模式调 https://api.cloudflare.com/client/v4。
// CF 内部错误绝不透传客户端:catch 后记日志,对外只暴露归一化结果。

export interface CfHostnameResult {
  id: string;
  status: string; // CF custom_hostname.status (pending / active / ...)
  ssl: string; // CF ssl.status (pending_validation / active / ...)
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
      return {
        id: 'stub_' + Math.random().toString(36).slice(2, 12),
        status: 'pending',
        ssl: 'pending_validation',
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
              method: 'http',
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
      // stub:无法回查真实状态,固定返回 pending(保留传入 id)。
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
    return {
      id: r.id ?? '',
      status: r.status ?? 'pending',
      ssl: r.ssl?.status ?? 'pending_validation',
    };
  }
}

interface CfHostnameRecord {
  id?: string;
  status?: string;
  ssl?: { status?: string };
}

interface CfApiResponse {
  success?: boolean;
  errors?: unknown;
  result?: CfHostnameRecord;
}
