/**
 * @file admin-analytics.repository.ts
 * @description محوّلا تحليلات قياس الأثر للمدير فقط (PRD-16):
 *  - `InMemoryAdminAnalyticsRepository`: للتطوير والاختبارات.
 *  - `SupabaseAdminAnalyticsRepository`: يُستعمل بمفتاح الخدمة على الخادم فقط خلف `requireAdmin`.
 */

import type { AdminAnalyticsRepositoryPort } from '@qalam/application';
import {
  LearningEvent,
  STUDY_COHORTS,
  type LearningEventType,
  type StudyCohort,
  type StudyParticipant,
} from '@qalam/domain';
import type { InMemoryEventRecorder } from '../events/event-recorders.js';
import type { SupabaseDataClient } from './supabase-path.repository.js';

export class InMemoryAdminAnalyticsRepository implements AdminAnalyticsRepositoryPort {
  private readonly participants = new Map<string, StudyParticipant>();

  constructor(private readonly events: Pick<InMemoryEventRecorder, 'events'>) {}

  async listAllEvents(): Promise<LearningEvent[]> {
    return [...this.events.events];
  }

  async listParticipants(): Promise<StudyParticipant[]> {
    return [...this.participants.values()];
  }

  async upsertParticipant(participant: StudyParticipant): Promise<void> {
    this.participants.set(participant.userId, { ...participant });
  }
}

interface EventRow {
  user_id: string;
  type: LearningEventType;
  payload: Record<string, unknown> | null;
  occurred_at: string;
}

interface ParticipantRow {
  user_id: string;
  cohort: string;
  pre_test_score: number | string | null;
  post_test_score: number | string | null;
  satisfaction_rating: number | null;
  notes: string | null;
  updated_at: string;
}

function toNullableNumber(value: number | string | null): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function toCohort(value: string): StudyCohort {
  return (STUDY_COHORTS as readonly string[]).includes(value) ? (value as StudyCohort) : 'organic';
}

export class SupabaseAdminAnalyticsRepository implements AdminAnalyticsRepositoryPort {
  constructor(private readonly client: SupabaseDataClient) {}

  async listAllEvents(): Promise<LearningEvent[]> {
    // PostgREST يحدّ الرد بـ 1000 صف افتراضيًا؛ نمرّر عبر صفحات من 1000 صف عندما يتوفر range
    const pageSize = 1000;
    const allRows: EventRow[] = [];
    let from = 0;
    while (true) {
      const query = this.client
        .from('learning_events')
        .select('user_id, type, payload, occurred_at') as unknown as {
        range?: (start: number, end: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;
      } & PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

      const hasRange = typeof query.range === 'function';
      const { data, error } = hasRange
        ? await query.range!(from, from + pageSize - 1)
        : await query;
      if (error) throw new Error(`تعذّرت قراءة أحداث قياس الأثر: ${error.message}`);
      const batch = (data ?? []) as EventRow[];
      allRows.push(...batch);
      if (!hasRange || batch.length < pageSize) break;
      from += pageSize;
    }

    return allRows.map(
      (row) =>
        new LearningEvent({
          userId: row.user_id,
          type: row.type,
          payload: row.payload ?? {},
          occurredAt: new Date(row.occurred_at),
        }),
    );
  }

  async listParticipants(): Promise<StudyParticipant[]> {
    const { data, error } = await this.client
      .from('study_participants')
      .select(
        'user_id, cohort, pre_test_score, post_test_score, satisfaction_rating, notes, updated_at',
      );
    if (error) throw new Error(`تعذّرت قراءة مشاركي الدراسة: ${error.message}`);
    return ((data ?? []) as ParticipantRow[]).map((row) => ({
      userId: row.user_id,
      cohort: toCohort(row.cohort),
      preTestScore: toNullableNumber(row.pre_test_score),
      postTestScore: toNullableNumber(row.post_test_score),
      satisfactionRating: toNullableNumber(row.satisfaction_rating),
      notes: row.notes ?? '',
      updatedAt: new Date(row.updated_at),
    }));
  }

  async upsertParticipant(participant: StudyParticipant): Promise<void> {
    const { error } = await this.client.from('study_participants').upsert([
      {
        user_id: participant.userId,
        cohort: participant.cohort,
        pre_test_score: participant.preTestScore,
        post_test_score: participant.postTestScore,
        satisfaction_rating: participant.satisfactionRating,
        notes: participant.notes,
        updated_at: participant.updatedAt.toISOString(),
      },
    ]);
    if (error) throw new Error(`تعذّر حفظ بيانات المشارك: ${error.message}`);
  }
}
