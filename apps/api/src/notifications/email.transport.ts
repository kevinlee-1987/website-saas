import { Logger } from '@nestjs/common';

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

const logger = new Logger('EmailTransport');

/** Delivery boundary for the persistent worker. Errors trigger queue retries. */
export async function deliverEmail(input: SendEmailInput): Promise<void> {
  const apiKey = (process.env.RESEND_API_KEY ?? '').trim();
  const from = (process.env.EMAIL_FROM ?? 'noreply@example.com').trim();

  if (!apiKey) {
    logger.log(`[EMAIL stub] to=${input.to} subject=${input.subject}`);
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ from, ...input }),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Resend ${response.status}: ${body.slice(0, 200)}`);
  }
}
