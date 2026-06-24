import { Injectable, Logger } from '@nestjs/common';

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

// 事务邮件发送。
// RESEND_API_KEY 为空 → stub(仅打日志,不真发,本地/CI 可跑)。
// 有 key → 调 Resend HTTP API。
// 发送绝不阻塞主流程:失败只记日志不抛(通知失败不该让业务请求 500)。
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly apiKey = (process.env.RESEND_API_KEY ?? '').trim();
  private readonly from = (
    process.env.EMAIL_FROM ?? 'noreply@example.com'
  ).trim();
  private readonly baseUrl = (
    process.env.APP_PUBLIC_BASE ?? 'http://localhost:4200'
  ).replace(/\/+$/, '');

  // 唯一对外发送入口。await 它不会抛(内部已 catch),也可 fire-and-forget。
  async send(input: SendEmailInput): Promise<void> {
    const { to, subject, html, text } = input;

    if (!this.apiKey) {
      this.logger.log(`[EMAIL stub] to=${to} subject=${subject}`);
      return;
    }

    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          from: this.from,
          to,
          subject,
          html,
          ...(text ? { text } : {}),
        }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        this.logger.warn(
          `Resend 发送失败 to=${to} status=${res.status} body=${body.slice(0, 200)}`,
        );
        return;
      }
      this.logger.log(`邮件已发送 to=${to} subject=${subject}`);
    } catch (e) {
      // 不泄漏 key;只记错误类型/消息。绝不向上抛。
      this.logger.warn(`Resend 发送异常 to=${to}: ${String(e)}`);
    }
  }

  // ---------- 模板方法(简单中文 html) ----------

  // 新询价通知:发给租户 OWNER。
  async sendQuoteNotification(
    to: string,
    data: {
      buyerName: string;
      buyerEmail: string;
      tenantName: string;
      quoteId: string;
    },
  ): Promise<void> {
    const subject = `【${data.tenantName}】收到新询价`;
    const html = `
      <div>
        <h2>您有一条新的询价</h2>
        <p>站点:${escapeHtml(data.tenantName)}</p>
        <p>买家:${escapeHtml(data.buyerName)}（${escapeHtml(data.buyerEmail)}）</p>
        <p>询价单号:${escapeHtml(data.quoteId)}</p>
        <p>请登录后台查看并出报价。</p>
      </div>`;
    await this.send({ to, subject, html });
  }

  // 成员邀请:发给被邀邮箱。
  async sendInvite(
    to: string,
    data: { tenantName: string; inviterEmail: string; loginUrl?: string },
  ): Promise<void> {
    const loginUrl = data.loginUrl ?? `${this.baseUrl}/login`;
    const subject = `${data.inviterEmail} 邀请您加入【${data.tenantName}】`;
    const html = `
      <div>
        <h2>您被邀请加入团队</h2>
        <p>${escapeHtml(data.inviterEmail)} 邀请您加入站点【${escapeHtml(
          data.tenantName,
        )}】。</p>
        <p><a href="${escapeAttr(loginUrl)}">点击此处登录</a></p>
        <p>若按钮无法点击,请复制以下地址到浏览器:${escapeHtml(loginUrl)}</p>
      </div>`;
    await this.send({ to, subject, html });
  }

  // 订单状态变更(可选):有买家邮箱才发。
  async sendOrderStatus(
    to: string,
    data: { orderId: string; status: string },
  ): Promise<void> {
    const subject = `订单 ${data.orderId} 状态更新:${data.status}`;
    const html = `
      <div>
        <h2>订单状态已更新</h2>
        <p>订单号:${escapeHtml(data.orderId)}</p>
        <p>最新状态:${escapeHtml(data.status)}</p>
      </div>`;
    await this.send({ to, subject, html });
  }
}

function escapeHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, '&quot;');
}
