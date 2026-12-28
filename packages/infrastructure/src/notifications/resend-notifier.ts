/**
 * @file resend-notifier.ts
 * @description محوّلا البريد الإلكتروني خلف `NotifierPort`:
 *  - `ResendNotifier`: يستدعي واجهة Resend HTTP API مباشرة بلا مكتبات إضافية.
 *  - `FakeNotifier`: يخزّن الرسائل في الذاكرة للاختبارات والتطوير المحلي دون شبكة.
 */

import type { EmailMessage, NotifierPort } from '@qalam/application';

export interface ResendNotifierConfig {
  apiKey: string;
  fromEmail: string;
  /** قابل للاستبدال في الاختبارات */
  fetchFn?: typeof fetch;
}

export class ResendNotifier implements NotifierPort {
  private readonly fetchFn: typeof fetch;

  constructor(private readonly config: ResendNotifierConfig) {
    this.fetchFn = config.fetchFn ?? fetch;
  }

  async sendEmail(message: EmailMessage): Promise<void> {
    if (!this.config.apiKey.trim() || !this.config.fromEmail.trim()) {
      throw new Error('إعدادات Resend غير مكتملة (RESEND_API_KEY / RESEND_FROM_EMAIL)');
    }
    const response = await this.fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.config.fromEmail,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`فشل إرسال البريد عبر Resend (${response.status}): ${body.slice(0, 200)}`);
    }
  }
}

export class FakeNotifier implements NotifierPort {
  readonly sent: EmailMessage[] = [];

  async sendEmail(message: EmailMessage): Promise<void> {
    this.sent.push(message);
  }
}
