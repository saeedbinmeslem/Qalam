/**
 * @file today-agenda.ts
 * @description أجندة اليوم الاستباقية (PRD-14): تدمج المراجعات المتباعدة المستحقة قبل الدروس الجديدة،
 * وتكشف الانقطاع (>= 3 أيام) لتخفيف يوم العودة وتقديم رسالة داعمة بلا تراكم.
 * نقية وحتمية بلا I/O أو اعتماديات خارجية.
 */

import type { LearningPath } from '../entities/learning-path.js';
import type { LearningEvent, LearningEventType } from '../value-objects/learning-event.js';
import { QUIZ_PASS_PERCENT, listDueReviews } from './learning-agent-rules.js';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** الحد الأدنى لأيام الانقطاع لتفعيل إعادة الجدولة الهادئة وتذكير العودة */
export const INACTIVITY_THRESHOLD_DAYS = 3;
/** الحد الأقصى للمراجعات المتباعدة في خطة اليوم (لتفادي الإرهاق والتراكم) */
export const MAX_DAILY_DUE_REVIEWS = 3;
/** الوقت التقديري لكل مراجعة سريعة (دقائق) */
export const REVIEW_ITEM_MINUTES = 5;
/** أقل فاصل بين تذكيرين بريديين لنفس المتعلم (ساعات) */
export const REMINDER_COOLDOWN_HOURS = 48;
/** أقل فاصل بين ملخصين أسبوعيين (أيام) */
export const WEEKLY_DIGEST_INTERVAL_DAYS = 7;

const ACTIVITY_TYPES: ReadonlySet<LearningEventType> = new Set([
  'lesson_completed',
  'attempt_submitted',
  'lesson_opened',
]);

export interface AgendaDueReview {
  lessonId: string;
  lessonTitle: string;
  daysSince: number;
  intervalDays: number;
  estimatedMinutes: number;
}

export interface TodayAgenda {
  /** مراجعات مستحقة قبل الدرس الجديد (بحد أقصى 3) */
  dueReviews: AgendaDueReview[];
  /** إجمالي الوقت التقديري للمراجعات المستحقة (دقائق) */
  reviewMinutes: number;
  /** عدد أيام الانقطاع منذ آخر نشاط تعلّمي، أو null إن لم يبدأ المتعلم أي نشاط بعد */
  inactivityDays: number | null;
  /** هل آخر نشاط أقدم من أو يساوي INACTIVITY_THRESHOLD_DAYS */
  isReturningAfterBreak: boolean;
  /** رسالة داعمة عند العودة من انقطاع، وإلا null */
  returnMessage: string | null;
  /** مفتاح بصمة الانقطاع لمنع تكرار تسجيل قرار plan_decision لنفس الانقطاع */
  inactivityEvidenceKey: string | null;
  /** الدروس الجديدة المقترحة لليوم (مخفَّفة إلى درس واحد فقط عند العودة من انقطاع) */
  suggestedTodayLessonIds: string[];
}

export interface TodayAgendaLessonInput {
  id: string;
  status: 'done' | 'skipped' | 'next' | 'upcoming';
}

function arabicDays(days: number): string {
  if (days === 1) return 'يومًا';
  if (days === 2) return 'يومين';
  return days <= 10 ? `${days} أيام` : `${days} يومًا`;
}

/** آخر لحظة نشاط تعلّمي فعلي (إكمال / محاولة اختبار / فتح درس) أو null */
export function getLastActivityAt(events: readonly LearningEvent[]): Date | null {
  let latest: number | null = null;
  for (const e of events) {
    if (!ACTIVITY_TYPES.has(e.type)) continue;
    const t = e.occurredAt.getTime();
    if (latest === null || t > latest) latest = t;
  }
  return latest === null ? null : new Date(latest);
}

/** عدد الأيام الكاملة المنقضية منذ آخر نشاط تعلّمي، أو null إن لم يوجد نشاط سابق */
export function getInactivityDays(events: readonly LearningEvent[], now: Date): number | null {
  const last = getLastActivityAt(events);
  if (!last) return null;
  return Math.max(0, Math.floor((now.getTime() - last.getTime()) / DAY_MS));
}

export function buildTodayAgenda(input: {
  path: LearningPath;
  events: readonly LearningEvent[];
  todayLessons: readonly TodayAgendaLessonInput[];
  now: Date;
}): TodayAgenda {
  const titles = new Map(
    input.path.modules.flatMap((m) => m.lessons.map((l) => [l.id as string, l.title])),
  );
  const dueReviews: AgendaDueReview[] = listDueReviews(
    input.path,
    input.events,
    input.now,
    MAX_DAILY_DUE_REVIEWS,
  ).map((item) => ({
    lessonId: item.lessonId,
    lessonTitle: titles.get(item.lessonId) ?? '',
    daysSince: item.daysSince,
    intervalDays: item.intervalDays,
    estimatedMinutes: REVIEW_ITEM_MINUTES,
  }));

  const lastActivity = getLastActivityAt(input.events);
  const inactivityDays = lastActivity
    ? Math.max(0, Math.floor((input.now.getTime() - lastActivity.getTime()) / DAY_MS))
    : null;
  const isReturningAfterBreak =
    inactivityDays !== null && inactivityDays >= INACTIVITY_THRESHOLD_DAYS;

  const openIds = input.todayLessons
    .filter((l) => l.status === 'next' || l.status === 'upcoming')
    .map((l) => l.id);

  // عند الانقطاع نخفّف يوم العودة إلى درس واحد فقط مع رسالة داعمة لطيفة بلا لوم أو تراكم
  const suggestedTodayLessonIds = isReturningAfterBreak ? openIds.slice(0, 1) : openIds;
  const returnMessage =
    isReturningAfterBreak && inactivityDays !== null
      ? `غبتَ ${arabicDays(inactivityDays)} — خفّفنا لك خطة اليوم لتعود بسلاسة بلا تراكم.`
      : null;
  const inactivityEvidenceKey =
    isReturningAfterBreak && lastActivity
      ? `inactivity:${input.path.id}:${lastActivity.toISOString()}`
      : null;

  return {
    dueReviews,
    reviewMinutes: dueReviews.reduce((sum, item) => sum + item.estimatedMinutes, 0),
    inactivityDays,
    isReturningAfterBreak,
    returnMessage,
    inactivityEvidenceKey,
    suggestedTodayLessonIds,
  };
}

/** هل مرّت 48 ساعة على الأقل منذ آخر تذكير بريدي؟ */
export function canSendReminder(lastSentAt: Date | null, now: Date): boolean {
  if (!lastSentAt) return true;
  return now.getTime() - lastSentAt.getTime() >= REMINDER_COOLDOWN_HOURS * HOUR_MS;
}

/** هل مرّ 7 أيام على الأقل منذ آخر ملخص أسبوعي؟ */
export function canSendWeeklyDigest(lastDigestSentAt: Date | null, now: Date): boolean {
  if (!lastDigestSentAt) return true;
  return now.getTime() - lastDigestSentAt.getTime() >= WEEKLY_DIGEST_INTERVAL_DAYS * DAY_MS;
}

export interface WeeklyDigestSummary {
  lessonsCompleted: number;
  conceptsMastered: number;
  quizAttempts: number;
  averageQuizPercent: number | null;
}

/** ملخص نشاط آخر 7 أيام لإدراجه في البريد الأسبوعي */
export function buildWeeklyDigestSummary(
  path: LearningPath,
  events: readonly LearningEvent[],
  now: Date,
): WeeklyDigestSummary {
  const sinceMs = now.getTime() - WEEKLY_DIGEST_INTERVAL_DAYS * DAY_MS;
  const lessonSet = new Set(path.modules.flatMap((m) => m.lessons.map((l) => l.id as string)));
  const conceptOfLesson = new Map<string, string>();
  for (const c of path.courses) {
    for (const m of c.modules) {
      for (const l of m.lessons) {
        conceptOfLesson.set(l.id as string, c.conceptId as string);
      }
    }
  }

  const completed = new Set<string>();
  const masteredConcepts = new Set<string>();
  const percents: number[] = [];

  for (const e of events) {
    if (e.occurredAt.getTime() < sinceMs) continue;
    if (e.type === 'lesson_completed') {
      const lessonId = e.payload['lessonId'];
      if (typeof lessonId === 'string' && lessonSet.has(lessonId)) completed.add(lessonId);
    } else if (e.type === 'attempt_submitted' && e.payload['kind'] === 'quiz') {
      const lessonId = e.payload['lessonId'];
      const percent = e.payload['percent'];
      if (typeof lessonId === 'string' && lessonSet.has(lessonId) && typeof percent === 'number') {
        percents.push(percent);
        if (percent >= QUIZ_PASS_PERCENT) {
          const conceptId = conceptOfLesson.get(lessonId);
          if (conceptId) masteredConcepts.add(conceptId);
        }
      }
    }
  }

  return {
    lessonsCompleted: completed.size,
    conceptsMastered: masteredConcepts.size,
    quizAttempts: percents.length,
    averageQuizPercent:
      percents.length === 0
        ? null
        : Math.round(percents.reduce((a, b) => a + b, 0) / percents.length),
  };
}
