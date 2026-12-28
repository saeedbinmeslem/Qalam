/**
 * @file notifier.port.ts
 * @description منفذ إرسال الرسائل البريدية (Resend في الإنتاج، ومنفذ وهمي للاختبارات والتطوير المحلي).
 */

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface NotifierPort {
  sendEmail(message: EmailMessage): Promise<void>;
}
