/**
 * @file reminder-preferences.port.ts
 * @description منفذ تخزين تفضيلات تذكيرات البريد (Opt-in / Opt-out) ومواعيد آخر إرسال لمنع الإزعاج.
 */

export interface ReminderPreference {
  userId: string;
  email: string;
  /** تفعيل تذكيرات المراجعة المتباعدة والعودة بعد الانقطاع (>= 3 أيام) */
  remindersEnabled: boolean;
  /** تفعيل الملخص الأسبوعي للتقدّم */
  weeklyDigestEnabled: boolean;
  lastReminderSentAt: Date | null;
  lastDigestSentAt: Date | null;
  updatedAt: Date;
}

export interface ReminderPreferencesPort {
  get(userId: string): Promise<ReminderPreference | null>;
  upsert(pref: ReminderPreference): Promise<void>;
  /** يرجع فقط المتعلمين الذين فعّلوا التذكيرات أو الملخص الأسبوعي */
  listOptedIn(): Promise<ReminderPreference[]>;
}
