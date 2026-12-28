import { describe, expect, it } from 'vitest';
import {
  Course,
  LearningEvent,
  LearningPath,
  Lesson,
  Module,
  VideoSegment,
  createConceptId,
  createCourseId,
  createLessonId,
  createModuleId,
  createPathId,
} from '../index.js';
import {
  calculateImpactReport,
  formatImpactCsv,
  type StudyParticipant,
} from './impact-metrics.js';

const BASE = new Date('2026-12-01T10:00:00Z');
const afterMinutes = (m: number) => new Date(BASE.getTime() + m * 60_000);

function makePath(): LearningPath {
  const mod = new Module({
    id: createModuleId('m1'),
    title: 'وحدة 1',
    description: '',
    orderIndex: 1,
    isPublished: true,
  });
  for (const i of [1, 2, 3, 4]) {
    mod.addLesson(
      new Lesson({
        id: createLessonId(`l${i}`),
        title: `درس ${i}`,
        segment: new VideoSegment({ videoId: 'dQw4w9WgXcQ', startSeconds: 0, endSeconds: 600 }),
        sourceUrl: `https://youtube.com/watch?v=${i}`,
        channelName: 'قناة',
        language: 'ar',
        reviewedByHuman: true,
        isPublished: true,
      }),
    );
  }
  const course = new Course({
    id: createCourseId('c1'),
    conceptId: createConceptId('con1'),
    title: 'كورس 1',
    description: '',
    orderIndex: 1,
    isPublished: true,
  });
  course.addModule(mod);
  const path = new LearningPath({
    id: createPathId('p1'),
    title: 'مسار 1',
    description: 'وصف',
    targetGoal: 'هدف',
    subject: 'برمجة',
    isPublished: true,
    createdAt: BASE,
    updatedAt: BASE,
  });
  path.addCourse(course);
  return path;
}

describe('calculateImpactReport & formatImpactCsv (PRD-16)', () => {
  it('separates completed vs diagnostically skipped lessons, tracks improvement after agent review, and flags small samples', () => {
    const path = makePath();
    const participants: StudyParticipant[] = [
      {
        userId: 'user-qalam-uuid',
        cohort: 'qalam',
        preTestScore: 40,
        postTestScore: 85,
        satisfactionRating: 5,
        notes: 'private note',
        updatedAt: BASE,
      },
      {
        userId: 'user-control-uuid',
        cohort: 'control',
        preTestScore: 45,
        postTestScore: 60,
        satisfactionRating: 3,
        notes: '',
        updatedAt: BASE,
      },
    ];

    const events = [
      // Qalam user completes 2 lessons (50%), diagnostically skips 1 lesson (20 min saved; NOT counted in completion!)
      new LearningEvent({
        userId: 'user-qalam-uuid',
        type: 'lesson_completed',
        payload: { lessonId: 'l1' },
        occurredAt: afterMinutes(1),
      }),
      new LearningEvent({
        userId: 'user-qalam-uuid',
        type: 'lesson_completed',
        payload: { lessonId: 'l2' },
        occurredAt: afterMinutes(2),
      }),
      new LearningEvent({
        userId: 'user-qalam-uuid',
        type: 'plan_decision',
        payload: { lessonId: 'l3', decision: 'skip_lesson', reason: 'أجاد المفهوم في التشخيصي' },
        occurredAt: afterMinutes(3),
      }),
      // Fails quiz on l2 -> review_lesson -> improves to 90%
      new LearningEvent({
        userId: 'user-qalam-uuid',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l2', percent: 50 },
        occurredAt: afterMinutes(4),
      }),
      new LearningEvent({
        userId: 'user-qalam-uuid',
        type: 'plan_decision',
        payload: { lessonId: 'l2', decision: 'review_lesson', reason: 'تعثّر في الاختبار' },
        occurredAt: afterMinutes(5),
      }),
      new LearningEvent({
        userId: 'user-qalam-uuid',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l2', percent: 90 },
        occurredAt: afterMinutes(10),
      }),
      // Control user completes 1 lesson (25%)
      new LearningEvent({
        userId: 'user-control-uuid',
        type: 'lesson_completed',
        payload: { lessonId: 'l1' },
        occurredAt: afterMinutes(15),
      }),
    ];

    const report = calculateImpactReport({ paths: [path], events, participants });

    expect(report.totalLearners).toBe(2);
    expect(report.smallSampleWarning).toBe(true);
    expect(report.totalCompletedLessons).toBe(3);
    expect(report.totalSkippedLessons).toBe(1);
    // 600s -> ceil(10 * 1.5) + 5 = 20 min
    expect(report.estimatedMinutesSavedByDiagnostic).toBe(20);
    expect(report.quizFirstAttemptAvg).toBe(50);
    expect(report.quizLatestAttemptAvg).toBe(90);
    expect(report.agentDecisionCounts.review_lesson).toBe(1);
    expect(report.reviewFollowup).toEqual({
      learnersWithIntervention: 1,
      learnersImprovedAfterIntervention: 1,
      improvementRatePercent: 100,
    });
    expect(report.avgSatisfactionRating).toBe(4);

    const qalam = report.cohorts.find((c) => c.cohort === 'qalam')!;
    const control = report.cohorts.find((c) => c.cohort === 'control')!;
    expect(qalam.avgCompletionPercent).toBe(50); // NOT 75% (skip excluded!)
    expect(qalam.avgScoreGain).toBe(45);
    expect(control.avgCompletionPercent).toBe(25);
    expect(control.avgScoreGain).toBe(15);

    const csv = formatImpactCsv(report.rows);
    expect(csv).toContain('participant_01');
    expect(csv).toContain('participant_02');
    expect(csv).not.toContain('user-qalam-uuid');
    expect(csv).not.toContain('user-control-uuid');
    expect(csv).not.toContain('private note');
  });
});
