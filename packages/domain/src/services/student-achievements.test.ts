import { describe, expect, it } from 'vitest';
import {
  calculateStreak,
  calculateStudentAchievements,
  formatArabicRelativeTime,
} from './student-achievements.js';
import {
  Concept,
  Course,
  createConceptId,
  createCourseId,
  createLessonId,
  createModuleId,
  createPathId,
  LearningEvent,
  LearningPath,
  Lesson,
  Module,
  QUIZ_PASS_PERCENT,
  VideoSegment,
} from '../index.js';

describe('student-achievements domain service', () => {
  const pathId = createPathId('test-path-1');
  const concept1 = new Concept({
    id: createConceptId('c1'),
    pathId,
    name: 'أساسيات الحاسوب',
    description: 'شرح الأساسيات',
    level: 1,
  });
  const concept2 = new Concept({
    id: createConceptId('c2'),
    pathId,
    name: 'أنظمة العد',
    description: 'النظام الثنائي',
    level: 2,
  });

  const lesson1 = new Lesson({
    id: createLessonId('l1'),
    title: 'مقدمة في الحاسوب',
    segment: new VideoSegment({ videoId: 'v1', startSeconds: 0, endSeconds: 600 }),
    sourceUrl: 'https://youtube.com/v1',
    channelName: 'قناة تقنية',
    language: 'ar',
    reviewedByHuman: true,
  });
  const lesson2 = new Lesson({
    id: createLessonId('l2'),
    title: 'وحدات التخزين',
    segment: new VideoSegment({ videoId: 'v2', startSeconds: 0, endSeconds: 900 }),
    sourceUrl: 'https://youtube.com/v2',
    channelName: 'قناة تقنية',
    language: 'ar',
    reviewedByHuman: true,
  });
  const lesson3 = new Lesson({
    id: createLessonId('l3'),
    title: 'النظام الثنائي',
    segment: new VideoSegment({ videoId: 'v3', startSeconds: 0, endSeconds: 1200 }),
    sourceUrl: 'https://youtube.com/v3',
    channelName: 'قناة تقنية',
    language: 'ar',
    reviewedByHuman: true,
  });

  const course1 = new Course({
    id: createCourseId('course-1'),
    conceptId: concept1.id,
    title: 'كورس الأساسيات',
    description: 'الوصف',
    orderIndex: 1,
    modules: [
      new Module({
        id: createModuleId('m1'),
        title: 'الوحدة الأولى',
        description: 'وصف الوحدة',
        orderIndex: 1,
        lessons: [lesson1, lesson2],
      }),
    ],
  });

  const course2 = new Course({
    id: createCourseId('course-2'),
    conceptId: concept2.id,
    title: 'كورس أنظمة العد',
    description: 'الوصف',
    orderIndex: 2,
    modules: [
      new Module({
        id: createModuleId('m2'),
        title: 'الوحدة الثانية',
        description: 'وصف الوحدة',
        orderIndex: 1,
        lessons: [lesson3],
      }),
    ],
  });

  const path = new LearningPath({
    id: pathId,
    title: 'مسار تجريبي',
    description: 'مسار للاختبار',
    targetGoal: 'إتقان الأساسيات',
    subject: 'برمجة',
    courses: [course1, course2],
  });

  it('يحسب الإحصاءات بدقة عندما يكون الطالب جديداً بلا أحداث', () => {
    const res = calculateStudentAchievements({
      paths: [path],
      concepts: [concept1, concept2],
      events: [],
      now: new Date('2026-11-09T12:00:00Z'),
    });

    expect(res.stats.overallProgressPercent).toBe(0);
    expect(res.stats.completedLessons).toBe(0);
    expect(res.stats.totalLessons).toBe(3);
    expect(res.stats.totalEnrolledPaths).toBe(0);
    expect(res.stats.completedPaths).toBe(0);
    expect(res.stats.streakDays).toBe(0);
    expect(res.stats.quizAveragePercent).toBeNull();
    expect(res.charts.skillsMastery.length).toBeGreaterThanOrEqual(2);
    expect(res.analysis.strengths).toHaveLength(0);
  });

  it('يحسب التقدم والاختبارات وسلسلة الأيام بناءً على الأحداث الفعلية', () => {
    const now = new Date('2026-11-09T12:00:00Z');
    const yesterday = new Date('2026-11-08T15:00:00Z');
    const dayBefore = new Date('2026-11-07T10:00:00Z');

    const events = [
      new LearningEvent({
        userId: 'u1',
        type: 'lesson_completed',
        payload: { lessonId: 'l1', pathId: 'test-path-1' },
        occurredAt: dayBefore,
      }),
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l1', percent: 85, pathId: 'test-path-1' },
        occurredAt: dayBefore,
      }),
      new LearningEvent({
        userId: 'u1',
        type: 'lesson_completed',
        payload: { lessonId: 'l2', pathId: 'test-path-1' },
        occurredAt: yesterday,
      }),
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l2', percent: 95, pathId: 'test-path-1' },
        occurredAt: yesterday,
      }),
      new LearningEvent({
        userId: 'u1',
        type: 'lesson_completed',
        payload: { lessonId: 'l3', pathId: 'test-path-1' },
        occurredAt: now,
      }),
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l3', percent: 90, pathId: 'test-path-1' },
        occurredAt: now,
      }),
    ];

    const res = calculateStudentAchievements({
      paths: [path],
      concepts: [concept1, concept2],
      events,
      now,
    });

    expect(res.stats.completedLessons).toBe(3);
    expect(res.stats.totalLessons).toBe(3);
    expect(res.stats.overallProgressPercent).toBe(100);
    expect(res.stats.completedPaths).toBe(1);
    expect(res.stats.totalEnrolledPaths).toBe(1);
    expect(res.stats.streakDays).toBe(3);
    expect(res.stats.quizAveragePercent).toBe(90); // (85 + 95 + 90) / 3 = 90
    expect(res.stats.passedQuizzesCount).toBe(3);
    expect(res.analysis.strengths.length).toBeGreaterThan(0);
    expect(res.recentActivities).toHaveLength(6);
  });

  it('يعتمد QUIZ_PASS_PERCENT في عدّ الاختبارات المجتازة (65% راسب و70% ناجح)', () => {
    const now = new Date('2026-11-09T12:00:00Z');
    const events = [
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l1', percent: 65, pathId: 'test-path-1' },
        occurredAt: new Date('2026-11-08T12:00:00Z'),
      }),
      new LearningEvent({
        userId: 'u1',
        type: 'attempt_submitted',
        payload: { kind: 'quiz', lessonId: 'l2', percent: QUIZ_PASS_PERCENT, pathId: 'test-path-1' },
        occurredAt: now,
      }),
    ];

    const res = calculateStudentAchievements({
      paths: [path],
      concepts: [concept1, concept2],
      events,
      now,
    });

    expect(res.stats.totalQuizzesTaken).toBe(2);
    expect(res.stats.passedQuizzesCount).toBe(1);
  });

  it('يحسب السلسلة streakDays بدقة عند الانقطاع أو استمرار الأيام', () => {
    const now = new Date('2026-11-09T10:00:00Z');
    // نشاط اليوم وأمس وقبل أمس = 3
    const set1 = new Set(['2026-11-09', '2026-11-08', '2026-11-07']);
    expect(calculateStreak(set1, now)).toBe(3);

    // نشاط أمس وقبل أمس فقط (اليوم لم يسجل بعد) = 2
    const set2 = new Set(['2026-11-08', '2026-11-07']);
    expect(calculateStreak(set2, now)).toBe(2);

    // نشاط قديم انقطع منذ يومين = 0
    const set3 = new Set(['2026-11-06', '2026-11-05']);
    expect(calculateStreak(set3, now)).toBe(0);
  });

  it('يصيغ التوقيت النسبي بالعربية بشكل صحيح', () => {
    const now = new Date('2026-11-09T12:00:00Z');
    expect(formatArabicRelativeTime(new Date('2026-11-09T11:59:45Z'), now)).toBe('الآن');
    expect(formatArabicRelativeTime(new Date('2026-11-09T11:45:00Z'), now)).toBe('منذ 15 دقيقة');
    expect(formatArabicRelativeTime(new Date('2026-11-09T10:00:00Z'), now)).toBe('منذ ساعتين');
    expect(formatArabicRelativeTime(new Date('2026-11-08T12:00:00Z'), now)).toBe('أمس');
    expect(formatArabicRelativeTime(new Date('2026-11-06T12:00:00Z'), now)).toBe('منذ 3 أيام');
  });
});
