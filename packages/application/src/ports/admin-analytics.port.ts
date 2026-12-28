/**
 * @file admin-analytics.port.ts
 * @description منفذ قراءة أحداث كل المتعلمين وإدارة مجموعات الدراسة التجريبية (PRD-16).
 * يُنفَّذ بمفتاح الخدمة على الخادم فقط ولا يُستدعى إلا خلف `requireAdmin`.
 */

import type { LearningEvent, StudyParticipant } from '@qalam/domain';

export interface AdminAnalyticsRepositoryPort {
  listAllEvents(): Promise<LearningEvent[]>;
  listParticipants(): Promise<StudyParticipant[]>;
  upsertParticipant(participant: StudyParticipant): Promise<void>;
}
