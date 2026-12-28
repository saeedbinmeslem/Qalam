/**
 * @file reminder-preferences.repository.ts
 * @description مستودعا تفضيلات تذكيرات البريد: بالذاكرة (للاختبار والتطوير المحلي) وSupabase (جدول reminder_preferences).
 */

import type { ReminderPreference, ReminderPreferencesPort } from '@qalam/application';
import type { SupabaseDataClient } from './supabase-path.repository.js';

export class InMemoryReminderPreferencesRepository implements ReminderPreferencesPort {
  private readonly items = new Map<string, ReminderPreference>();

  async get(userId: string): Promise<ReminderPreference | null> {
    return this.items.get(userId) ?? null;
  }

  async upsert(pref: ReminderPreference): Promise<void> {
    this.items.set(pref.userId, { ...pref });
  }

  async listOptedIn(): Promise<ReminderPreference[]> {
    return [...this.items.values()].filter((p) => p.remindersEnabled || p.weeklyDigestEnabled);
  }
}

interface ReminderPreferenceRow {
  user_id: string;
  email: string;
  reminders_enabled: boolean;
  weekly_digest_enabled: boolean;
  last_reminder_sent_at: string | null;
  last_digest_sent_at: string | null;
  updated_at: string;
}

function toPref(row: ReminderPreferenceRow): ReminderPreference {
  return {
    userId: row.user_id,
    email: row.email,
    remindersEnabled: row.reminders_enabled === true,
    weeklyDigestEnabled: row.weekly_digest_enabled === true,
    lastReminderSentAt: row.last_reminder_sent_at ? new Date(row.last_reminder_sent_at) : null,
    lastDigestSentAt: row.last_digest_sent_at ? new Date(row.last_digest_sent_at) : null,
    updatedAt: new Date(row.updated_at),
  };
}

export class SupabaseReminderPreferencesRepository implements ReminderPreferencesPort {
  constructor(private readonly client: SupabaseDataClient) {}

  async get(userId: string): Promise<ReminderPreference | null> {
    const { data, error } = await this.client
      .from('reminder_preferences')
      .select(
        'user_id, email, reminders_enabled, weekly_digest_enabled, last_reminder_sent_at, last_digest_sent_at, updated_at',
      )
      .eq('user_id', userId);
    if (error) throw new Error(`تعذّرت قراءة تفضيلات التذكير: ${error.message}`);
    const row = ((data ?? []) as ReminderPreferenceRow[])[0];
    return row ? toPref(row) : null;
  }

  async upsert(pref: ReminderPreference): Promise<void> {
    const { error } = await this.client.from('reminder_preferences').upsert([
      {
        user_id: pref.userId,
        email: pref.email,
        reminders_enabled: pref.remindersEnabled,
        weekly_digest_enabled: pref.weeklyDigestEnabled,
        last_reminder_sent_at: pref.lastReminderSentAt?.toISOString() ?? null,
        last_digest_sent_at: pref.lastDigestSentAt?.toISOString() ?? null,
        updated_at: pref.updatedAt.toISOString(),
      },
    ]);
    if (error) throw new Error(`تعذّر حفظ تفضيلات التذكير: ${error.message}`);
  }

  async listOptedIn(): Promise<ReminderPreference[]> {
    const { data, error } = await this.client
      .from('reminder_preferences')
      .select(
        'user_id, email, reminders_enabled, weekly_digest_enabled, last_reminder_sent_at, last_digest_sent_at, updated_at',
      );
    if (error) throw new Error(`تعذّرت قراءة المشتركين في التذكيرات: ${error.message}`);
    return ((data ?? []) as ReminderPreferenceRow[])
      .map(toPref)
      .filter((p) => p.remindersEnabled || p.weeklyDigestEnabled);
  }
}
