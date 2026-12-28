/**
 * @file impact-metrics.ts
 * @description حساب مؤشرات قياس الأثر لتجربة 20–30 متعلمًا (PRD-16 / SPEC §10).
 * دوال نقية وحتمية بلا I/O أو اعتماديات خارجية:
 *  - تفصل تمامًا بين الدروس المكتملة فعليًا والمتخطاة تشخيصيًا (لا تضخيم لنسب الإكمال).
 *  - تحسب التحسّن بعد قرارات المراجعة/البديل والوقت الموفَّر بالتشخيصي.
 *  - تصدّر صفوف CSV مجهّلة الهوية بالكامل (بلا بريد أو معرّف مستخدم مباشر).
 */

import type { LearningPath } from '../entities/learning-path.js';
import type { LearningEvent } from '../value-objects/learning-event.js';
import { QUIZ_PASS_PERCENT, type AgentAction } from './learning-agent-rules.js';
import { calculatePathProgress } from './path-progress.js';
import { estimateLessonMinutes } from './study-plan.js';

export const STUDY_COHORTS = ['qalam', 'control', 'organic'] as const;
export type StudyCohort = (typeof STUDY_COHORTS)[number];

/** الحد الأدنى لكل مجموعة مقارنة قبل اعتبار النتيجة غير أولية */
export const MIN_RECOMMENDED_COHORT_SIZE = 10;

export interface StudyParticipant {
  userId: string;
  cohort: StudyCohort;
  preTestScore: number | null;
  postTestScore: number | null;
  satisfactionRating: number | null;
  notes: string;
  updatedAt: Date;
}

export interface CohortSummary {
  cohort: StudyCohort;
  participantCount: number;
  avgCompletionPercent: number | null;
  medianCompletionPercent: number | null;
  avgPreTestScore: number | null;
  avgPostTestScore: number | null;
  avgScoreGain: number | null;
  avgSatisfaction: number | null;
}

export interface AnonymizedImpactRow {
  anonymousId: string;
  cohort: StudyCohort;
  completedLessons: number;
  skippedLessons: number;
  completionPercent: number;
  firstQuizAvg: number | null;
  latestQuizAvg: number | null;
  preTestScore: number | null;
  postTestScore: number | null;
  satisfactionRating: number | null;
}

export interface ImpactReport {
  totalLearners: number;
  smallSampleWarning: boolean;
  sampleNote: string;
  overallAvgCompletionPercent: number | null;
  overallMedianCompletionPercent: number | null;
  totalCompletedLessons: number;
  totalSkippedLessons: number;
  estimatedMinutesSavedByDiagnostic: number;
  quizFirstAttemptAvg: number | null;
  quizLatestAttemptAvg: number | null;
  agentDecisionCounts: Record<AgentAction, number>;
  reviewFollowup: {
    learnersWithIntervention: number;
    learnersImprovedAfterIntervention: number;
    improvementRatePercent: number | null;
  };
  avgSatisfactionRating: number | null;
  satisfactionCount: number;
  cohorts: CohortSummary[];
  /** صفوف مجهّلة الهوية بالكامل لتصدير CSV */
  rows: AnonymizedImpactRow[];
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function average(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return round1(values.reduce((sum, v) => sum + v, 0) / values.length);
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return round1(sorted[mid]!);
  return round1((sorted[mid - 1]! + sorted[mid]!) / 2);
}

const VALID_ACTIONS = new Set<AgentAction>([
  'proceed',
  'retake_quiz',
  'review_lesson',
  'alternative_lesson',
  'spaced_review',
]);

export function calculateImpactReport(input: {
  paths: readonly LearningPath[];
  events: readonly LearningEvent[];
  participants: readonly StudyParticipant[];
}): ImpactReport {
  const { paths, events, participants } = input;
  const participantMap = new Map<string, StudyParticipant>(
    participants.map((p) => [p.userId, p]),
  );

  // فهرسة الدروس ومددها التقديرية لحساب الوقت الموفَّر بالتشخيصي
  const lessonMinutes = new Map<string, number>();
  for (const path of paths) {
    for (const m of path.modules) {
      for (const l of m.lessons) {
        lessonMinutes.set(l.id as string, estimateLessonMinutes(l.segment.durationSeconds));
      }
    }
  }
  const totalCatalogLessons = lessonMinutes.size;

  // تجميع الأحداث لكل متعلم
  const eventsByUser = new Map<string, LearningEvent[]>();
  const userIds = new Set<string>(participantMap.keys());
  for (const e of events) {
    userIds.add(e.userId);
    const list = eventsByUser.get(e.userId) ?? [];
    list.push(e);
    eventsByUser.set(e.userId, list);
  }

  const orderedUserIds = [...userIds].sort();

  const agentDecisionCounts: Record<AgentAction, number> = {
    proceed: 0,
    retake_quiz: 0,
    review_lesson: 0,
    alternative_lesson: 0,
    spaced_review: 0,
  };

  let totalCompletedLessons = 0;
  let totalSkippedLessons = 0;
  let estimatedMinutesSavedByDiagnostic = 0;
  let learnersWithIntervention = 0;
  let learnersImprovedAfterIntervention = 0;

  const firstQuizScoresAll: number[] = [];
  const latestQuizScoresAll: number[] = [];
  const rows: AnonymizedImpactRow[] = [];

  for (let idx = 0; idx < orderedUserIds.length; idx++) {
    const userId = orderedUserIds[idx]!;
    const userEvents = [...(eventsByUser.get(userId) ?? [])].sort(
      (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime(),
    );
    const participant = participantMap.get(userId);
    const cohort: StudyCohort = participant?.cohort ?? 'organic';

    // الإكمال الفعلي منفصل تمامًا عن التخطي التشخيصي
    const completedSet = new Set<string>();
    const skippedSet = new Set<string>();
    for (const path of paths) {
      const progress = calculatePathProgress(path, userEvents);
      for (const id of progress.completedLessonIds) completedSet.add(id);
      for (const id of progress.skippedLessonIds) skippedSet.add(id);
    }

    totalCompletedLessons += completedSet.size;
    totalSkippedLessons += skippedSet.size;
    for (const id of skippedSet) {
      estimatedMinutesSavedByDiagnostic += lessonMinutes.get(id) ?? 0;
    }

    // نسبة الإكمال الفعلية (المكتمل فقط دون المتخطى تشخيصيًا حتى لا تتضخم الأرقام)
    const completionPercent =
      totalCatalogLessons > 0 ? round1((completedSet.size / totalCatalogLessons) * 100) : 0;

    // أول محاولة مقابل آخر محاولة لكل درس
    const attemptsByLesson = new Map<string, Array<{ at: number; percent: number }>>();
    const interventions: Array<{ lessonId: string; at: number }> = [];

    for (const e of userEvents) {
      if (e.type === 'attempt_submitted' && e.payload['kind'] === 'quiz') {
        const lessonId = e.payload['lessonId'];
        const percent = e.payload['percent'];
        if (typeof lessonId === 'string' && typeof percent === 'number') {
          const list = attemptsByLesson.get(lessonId) ?? [];
          list.push({ at: e.occurredAt.getTime(), percent });
          attemptsByLesson.set(lessonId, list);
        }
      } else if (e.type === 'plan_decision') {
        const rawAction = e.payload['decision'];
        if (typeof rawAction === 'string' && VALID_ACTIONS.has(rawAction as AgentAction)) {
          const action = rawAction as AgentAction;
          agentDecisionCounts[action]++;
          if (action === 'review_lesson' || action === 'alternative_lesson') {
            const lessonId = e.payload['lessonId'];
            if (typeof lessonId === 'string') {
              interventions.push({ lessonId, at: e.occurredAt.getTime() });
            }
          }
        }
      }
    }

    const userFirsts: number[] = [];
    const userLatests: number[] = [];
    for (const list of attemptsByLesson.values()) {
      if (list.length === 0) continue;
      userFirsts.push(list[0]!.percent);
      userLatests.push(list[list.length - 1]!.percent);
      firstQuizScoresAll.push(list[0]!.percent);
      latestQuizScoresAll.push(list[list.length - 1]!.percent);
    }

    // قياس التحسّن بعد تدخّل الوكيل (review_lesson / alternative_lesson)
    if (interventions.length > 0) {
      learnersWithIntervention++;
      const improved = interventions.some((intervention) => {
        const list = attemptsByLesson.get(intervention.lessonId) ?? [];
        const before = list.filter((a) => a.at <= intervention.at);
        const after = list.filter((a) => a.at > intervention.at);
        if (after.length === 0) return false;
        const lastBefore = before.length > 0 ? before[before.length - 1]!.percent : null;
        const bestAfter = Math.max(...after.map((a) => a.percent));
        return lastBefore === null ? bestAfter >= QUIZ_PASS_PERCENT : bestAfter > lastBefore;
      });
      if (improved) learnersImprovedAfterIntervention++;
    }

    const anonNumber = String(idx + 1).padStart(2, '0');
    rows.push({
      anonymousId: `participant_${anonNumber}`,
      cohort,
      completedLessons: completedSet.size,
      skippedLessons: skippedSet.size,
      completionPercent,
      firstQuizAvg: average(userFirsts),
      latestQuizAvg: average(userLatests),
      preTestScore: participant?.preTestScore ?? null,
      postTestScore: participant?.postTestScore ?? null,
      satisfactionRating: participant?.satisfactionRating ?? null,
    });
  }

  const cohorts: CohortSummary[] = STUDY_COHORTS.map((cohort) => {
    const groupRows = rows.filter((r) => r.cohort === cohort);
    const completionValues = groupRows.map((r) => r.completionPercent);
    const preValues = groupRows
      .map((r) => r.preTestScore)
      .filter((v): v is number => v !== null);
    const postValues = groupRows
      .map((r) => r.postTestScore)
      .filter((v): v is number => v !== null);
    const gainValues = groupRows
      .filter((r) => r.preTestScore !== null && r.postTestScore !== null)
      .map((r) => r.postTestScore! - r.preTestScore!);
    const satisfactionValues = groupRows
      .map((r) => r.satisfactionRating)
      .filter((v): v is number => v !== null);
    return {
      cohort,
      participantCount: groupRows.length,
      avgCompletionPercent: average(completionValues),
      medianCompletionPercent: median(completionValues),
      avgPreTestScore: average(preValues),
      avgPostTestScore: average(postValues),
      avgScoreGain: average(gainValues),
      avgSatisfaction: average(satisfactionValues),
    };
  });

  const qalamCount = cohorts.find((c) => c.cohort === 'qalam')?.participantCount ?? 0;
  const controlCount = cohorts.find((c) => c.cohort === 'control')?.participantCount ?? 0;
  const smallSampleWarning =
    qalamCount < MIN_RECOMMENDED_COHORT_SIZE || controlCount < MIN_RECOMMENDED_COHORT_SIZE;
  const sampleNote = smallSampleWarning
    ? `تنبيه الصدق العلمي: العينة الحالية صغيرة (قلم: ${qalamCount}، ضابطة: ${controlCount}). تُعرض الأرقام كما هي كمؤشرات أولية لا كتعميم إحصائي نهائي.`
    : `تعتمد هذه المقارنة على ${qalamCount} مشاركًا في مجموعة قلم و${controlCount} في المجموعة الضابطة، وتُعرض النتائج كما هي دون تعديل.`;

  const allCompletion = rows.map((r) => r.completionPercent);
  const allSatisfaction = rows
    .map((r) => r.satisfactionRating)
    .filter((v): v is number => v !== null);

  return {
    totalLearners: rows.length,
    smallSampleWarning,
    sampleNote,
    overallAvgCompletionPercent: average(allCompletion),
    overallMedianCompletionPercent: median(allCompletion),
    totalCompletedLessons,
    totalSkippedLessons,
    estimatedMinutesSavedByDiagnostic,
    quizFirstAttemptAvg: average(firstQuizScoresAll),
    quizLatestAttemptAvg: average(latestQuizScoresAll),
    agentDecisionCounts,
    reviewFollowup: {
      learnersWithIntervention,
      learnersImprovedAfterIntervention,
      improvementRatePercent:
        learnersWithIntervention > 0
          ? round1((learnersImprovedAfterIntervention / learnersWithIntervention) * 100)
          : null,
    },
    avgSatisfactionRating: average(allSatisfaction),
    satisfactionCount: allSatisfaction.length,
    cohorts,
    rows,
  };
}

function escapeCsvCell(value: string | number | null): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // حماية من حقن صيغ Excel/Sheets في الحقول النصية
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function formatImpactCsv(rows: readonly AnonymizedImpactRow[]): string {
  const header = [
    'anonymous_id',
    'cohort',
    'completed_lessons',
    'skipped_lessons',
    'completion_percent',
    'first_quiz_avg',
    'latest_quiz_avg',
    'pre_test_score',
    'post_test_score',
    'satisfaction_rating',
  ].join(',');

  const lines = rows.map((row) =>
    [
      row.anonymousId,
      row.cohort,
      row.completedLessons,
      row.skippedLessons,
      row.completionPercent,
      row.firstQuizAvg,
      row.latestQuizAvg,
      row.preTestScore,
      row.postTestScore,
      row.satisfactionRating,
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  // إضافة UTF-8 BOM لقراءة سليمة في Excel
  return `\uFEFF${[header, ...lines].join('\n')}`;
}
