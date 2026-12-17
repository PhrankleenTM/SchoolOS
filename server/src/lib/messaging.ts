import { env } from '../env.js';

export type MessageChannel = 'sms' | 'email' | 'in_app';
export type DeliveryResult = {
  status: 'sent' | 'queued' | 'failed';
  provider: string;
  reference?: string;
  error?: string;
};

export async function sendSms(to: string, body: string): Promise<DeliveryResult> {
  if (!env.TERMII_API_KEY) {
    return { status: 'queued', provider: 'termii', error: 'TERMII_API_KEY is not set' };
  }
  try {
    const response = await fetch('https://api.ng.termii.com/api/sms/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        api_key: env.TERMII_API_KEY,
        to,
        from: env.TERMII_SENDER_ID ?? 'SchoolOS',
        sms: body,
        type: 'plain',
        channel: 'generic',
      }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      message_id?: string;
      message?: string;
    };
    if (!response.ok) {
      return {
        status: 'failed',
        provider: 'termii',
        error: data.message ?? `HTTP ${response.status}`,
      };
    }
    return { status: 'sent', provider: 'termii', reference: data.message_id };
  } catch (cause) {
    return {
      status: 'failed',
      provider: 'termii',
      error: cause instanceof Error ? cause.message : 'Network error',
    };
  }
}

export async function sendEmail(
  to: string,
  subject: string,
  body: string,
): Promise<DeliveryResult> {
  if (!env.SENDGRID_API_KEY || !env.MAIL_FROM) {
    return {
      status: 'queued',
      provider: 'sendgrid',
      error: 'SENDGRID_API_KEY or MAIL_FROM is not set',
    };
  }
  try {
    const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.SENDGRID_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }] }],
        from: { email: env.MAIL_FROM },
        subject,
        content: [{ type: 'text/plain', value: body }],
      }),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      return {
        status: 'failed',
        provider: 'sendgrid',
        error: text || `HTTP ${response.status}`,
      };
    }
    return {
      status: 'sent',
      provider: 'sendgrid',
      reference: response.headers.get('x-message-id') ?? undefined,
    };
  } catch (cause) {
    return {
      status: 'failed',
      provider: 'sendgrid',
      error: cause instanceof Error ? cause.message : 'Network error',
    };
  }
}
