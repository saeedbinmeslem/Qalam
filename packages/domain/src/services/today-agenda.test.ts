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
  buildTodayAgenda,
  buildWeeklyDigestSummary,
  canSendReminder,
  canSendWeeklyDigest,
  getInactivityDays,
} from './today-agenda.js';
import { listDueReviews } from './learning-agent-rules.js';

const DAY_MS = 86_400_000;
const BASE = new Date('2026-12-01T08:00:00Z');
const afterDays = (days: number) => new Date(BASE.getTime() + days * DAY_MS);

function makeLesson(id: string, title: string): Lesson {
  return new Lesson({
    id: createLessonId(id),
    title,
    segment: new VideoSegment({ videoId: 'dQw4w9WgXcQ', startSeconds: 0, endSeconds: 300 }),
    sourceUrl: `https://youtube.com/watch?v=${id}`,
    channelName: 'قناة تجريبية',
    language: 'ar',
    reviewedByHuman: true,
    isPublished: true,
  });
}

function makePath(): LearningPath {
  const m = new Module({ id: createModuleId('m1'), title: 'الوحدة 1', description: '', orderIndex: 1, isPublished: true });
  for (const i of [1, 2, 3, 4, 5]) m.addLesson(makeLesson(`l${i}`, `درس ${i}`));
  const c = new Course({
    id: createCourseId('c1'),
    conceptId: createConceptId('con1'),
    title: 'كورس 1',
    description: '',
    orderIndex: 1,
    isPublished: true,
  });
  c.addModule(m);
  const path = new LearningPath({
    id: createPathId('p1'),
    title: 'مسار تجريبي',
    description: 'وصف',
    targetGoal: 'هدف',
    subject: 'برمجة',
    isPublished: true,
    createdAt: BASE,
    updatedAt: BASE,
  });
  path.addCourse(c);
  return path;
}

describe('listDueReviews & buildTodayAgenda (PRD-14)', () => {
  it('returns overdue passed quizzes sorted most overdue first, capped at 3, excluding failed latest attempts', () => {
    const path = makePath();
    const events = [
      // l1 passed 5 days ago (interval 1d -> overdue 4d)
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l1', percent: 80 },
        occurredAt: afterDays(0),
      }),
      // l2 passed 3 days ago (interval 1d -> overdue 2d)
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l2', percent: 90 },
        occurredAt: afterDays(2),
      }),
      // l3 passed 2 days ago (interval 1d -> overdue 1d)
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l3', percent: 100 },
        occurredAt: afterDays(3),
      }),
      // l4 passed 10 days ago but failed 1 day ago -> excluded (retake_quiz takes priority)
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l4', percent: 80 },
        occurredAt: afterDays(-5),
      }),
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l4', percent: 50 },
        occurredAt: afterDays(4),
      }),
      // l5 passed 4 days ago (interval 1d -> overdue 3d)
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l5', percent: 75 },
        occurredAt: afterDays(1),
      }),
    ];

    const due = listDueReviews(path, events, afterDays(5), 3);
    expect(due.map((d) => d.lessonId)).toEqual(['l1', 'l5', 'l2']);
  });

  it('detects inactivity >= 3 days and eases today plan to 1 lesson with supportive return message', () => {
    const path = makePath();
    const events = [
      new LearningEvent({
        userId: 'u1',
        type: 'lesson_completed',
        payload: { lessonId: 'l1', pathId: 'p1' },
        occurredAt: afterDays(0),
      }),
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l1', percent: 85 },
        occurredAt: afterDays(0),
      }),
    ];

    const agenda = buildTodayAgenda({
      path,
      events,
      todayLessons: [
        { id: 'l2', status: 'next' },
        { id: 'l3', status: 'upcoming' },
        { id: 'l4', status: 'upcoming' },
      ],
      now: afterDays(4),
    });

    expect(getInactivityDays(events, afterDays(4))).toBe(4);
    expect(agenda.isReturningAfterBreak).toBe(true);
    expect(agenda.returnMessage).toContain('4 أيام');
    expect(agenda.suggestedTodayLessonIds).toEqual(['l2']);
    expect(agenda.dueReviews.map((r) => r.lessonId)).toEqual(['l1']);
    expect(agenda.reviewMinutes).toBe(5);
    expect(agenda.inactivityEvidenceKey).toBe(`inactivity:p1:${afterDays(0).toISOString()}`);
  });

  it('keeps full today lessons when learner was active recently', () => {
    const path = makePath();
    const events = [
      new LearningEvent({
        userId: 'u1',
        type: 'lesson_opened',
        payload: { lessonId: 'l1' },
        occurredAt: afterDays(1),
      }),
    ];
    const agenda = buildTodayAgenda({
      path,
      events,
      todayLessons: [
        { id: 'l2', status: 'next' },
        { id: 'l3', status: 'upcoming' },
      ],
      now: afterDays(2),
    });
    expect(agenda.isReturningAfterBreak).toBe(false);
    expect(agenda.returnMessage).toBeNull();
    expect(agenda.suggestedTodayLessonIds).toEqual(['l2', 'l3']);
  });

  it('enforces 48-hour cooldown for reminders and 7-day interval for weekly digests', () => {
    expect(canSendReminder(null, BASE)).toBe(true);
    expect(canSendReminder(BASE, new Date(BASE.getTime() + 47 * 3_600_000))).toBe(false);
    expect(canSendReminder(BASE, new Date(BASE.getTime() + 48 * 3_600_000))).toBe(true);

    expect(canSendWeeklyDigest(null, BASE)).toBe(true);
    expect(canSendWeeklyDigest(BASE, afterDays(6))).toBe(false);
    expect(canSendWeeklyDigest(BASE, afterDays(7))).toBe(true);
  });

  it('summarizes weekly digest activity over the last 7 days only', () => {
    const path = makePath();
    const events = [
      new LearningEvent({
        userId: 'u1',
        type: 'lesson_completed',
        payload: { lessonId: 'l1' },
        occurredAt: afterDays(0), // outside 7d when now = day 10
      }),
      new LearningEvent({
        userId: 'u1',
        type: 'lesson_completed',
        payload: { lessonId: 'l2' },
        occurredAt: afterDays(6),
      }),
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l2', percent: 80 },
        occurredAt: afterDays(6),
      }),
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l3', percent: 60 },
        occurredAt: afterDays(8),
      }),
    ];
    const summary = buildWeeklyDigestSummary(path, events, afterDays(10));
    expect(summary).toEqual({
      lessonsCompleted: 1,
      conceptsMastered: 1,
      quizAttempts: 2,
      averageQuizPercent: 70,
    });
  });
});
