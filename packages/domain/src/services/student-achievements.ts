/**
 * @file student-achievements.ts
 * @description خدمة نطاق نقية لحساب إحصاءات وتحليلات إنجازات الطالب (Achievements Analytics).
 * تحسب مؤشرات الأداء، سلاسل الأيام المتتالية، التوزيع الزمني، وتحديد نقاط القوة ومجالات التحسين.
 */

import type { Concept } from '../entities/concept.js';
import type { LearningPath } from '../entities/learning-path.js';
import type { Lesson } from '../entities/lesson.js';
import type { LearningEvent } from '../value-objects/learning-event.js';
import { calculatePathProgress, type PathProgress } from './path-progress.js';

export interface AchievementStats {
  /** النسبة المئوية العامة للتقدم عبر جميع المسارات المسجل بها أو المتاحة (0-100) */
  overallProgressPercent: number;
  /** عدد المسارات التي بدأها المتعلم */
  totalEnrolledPaths: number;
  /** عدد المسارات المكتملة بنسبة 100% */
  completedPaths: number;
  /** عدد المسارات قيد التعلّم */
  inProgressPaths: number;
  /** عدد المسارات التي لم تبدأ بعد */
  notStartedPaths: number;
  /** عدد الدروس المكتملة فعلياً */
  completedLessons: number;
  /** إجمالي الدروس المتاحة عبر كل المسارات */
  totalLessons: number;
  /** إجمالي دقائق التعلّم التراكمية المحسوبة من أطوال المقاطع والاختبارات */
  totalLearningMinutes: number;
  /** إجمالي ساعات التعلّم المقربة */
  totalLearningHours: number;
  /** سلسلة أيام التعلّم المتتالية النشطة (Streak) */
  streakDays: number;
  /** تاريخ آخر نشاط مسجل بصيغة ISO */
  lastActiveDate: string | null;
  /** متوسط درجات الاختبارات القصيرة (0-100)، أو null إن لم يجرِ أي اختبار */
  quizAveragePercent: number | null;
  /** إجمالي عدد الاختبارات المنجزة */
  totalQuizzesTaken: number;
  /** عدد الاختبارات المجتازة بنجاح (درجة 70% فأعلى) */
  passedQuizzesCount: number;
}

export interface ProgressDataPoint {
  date: string;
  label: string;
  cumulativeLessons: number;
  cumulativeMinutes: number;
  progressPercent: number;
  lessonsInPeriod: number;
  quizzesInPeriod: number;
}

export interface ProgressOverTime {
  daily: ProgressDataPoint[];
  weekly: ProgressDataPoint[];
  monthly: ProgressDataPoint[];
}

export interface ActivityDataPoint {
  date: string;
  label: string;
  completedLessons: number;
  studyMinutes: number;
  quizzesCount: number;
}

export interface LearningActivityCharts {
  daily: ActivityDataPoint[];
  weekly: ActivityDataPoint[];
}

export type SkillMasteryStatus = 'mastered' | 'in_progress' | 'needs_focus' | 'not_started';

export interface SkillMasteryItem {
  conceptId: string;
  skillName: string;
  level: number;
  score: number; // 0-100
  lessonsCompleted: number;
  totalLessons: number;
  status: SkillMasteryStatus;
}

export interface PathDistribution {
  completed: { count: number; percent: number };
  inProgress: { count: number; percent: number };
  notStarted: { count: number; percent: number };
  total: number;
}

export interface QuizTrendPoint {
  id: string;
  lessonId: string;
  lessonTitle: string;
  pathTitle: string;
  score: number;
  occurredAt: string;
  dateFormatted: string;
  rollingAverage: number;
}

export interface QuizPerformanceData {
  points: QuizTrendPoint[];
  averageScore: number | null;
  trend: 'improving' | 'declining' | 'stable' | 'insufficient_data';
  trendPercentage: number;
  totalAttempts: number;
}

export interface DetailedPathProgress {
  pathId: string;
  title: string;
  subject: string;
  description: string;
  coverUrl?: string;
  completionPercent: number;
  completedLessons: number;
  totalLessons: number;
  timeSpentMinutes: number;
  status: 'completed' | 'in_progress' | 'not_started';
  nextLessonTitle?: string;
  nextLessonId?: string;
}

export interface StrengthItem {
  conceptId: string;
  title: string;
  score: number;
  reason: string;
  type: 'high_score' | 'full_completion' | 'rapid_progress';
}

export interface WeaknessItem {
  conceptId: string;
  title: string;
  score: number;
  reason: string;
  recommendation: string;
  suggestedLessonId?: string;
  suggestedLessonTitle?: string;
  suggestedPathId?: string;
}

export interface StrengthsAndWeaknesses {
  strengths: StrengthItem[];
  weaknesses: WeaknessItem[];
  recommendations: string[];
}

export interface RecentActivityItem {
  id: string;
  type: 'lesson_completed' | 'quiz_completed' | 'diagnostic_completed' | 'path_started';
  title: string;
  subtitle?: string;
  occurredAt: string;
  relativeTime: string;
  score?: number;
  pathId?: string;
  lessonId?: string;
}

export interface StudentAchievements {
  stats: AchievementStats;
  charts: {
    progressOverTime: ProgressOverTime;
    learningActivity: LearningActivityCharts;
    skillsMastery: SkillMasteryItem[];
    pathDistribution: PathDistribution;
    quizPerformance: QuizPerformanceData;
  };
  enrolledPaths: DetailedPathProgress[];
  analysis: StrengthsAndWeaknesses;
  recentActivities: RecentActivityItem[];
}

export interface CalculateAchievementsInput {
  paths: readonly LearningPath[];
  concepts: readonly Concept[];
  events: readonly LearningEvent[];
  now?: Date;
}

/** تحويل التاريخ إلى صيغة YYYY-MM-DD */
function toDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** حساب فارق الأيام بين تاريخين بصيغة YYYY-MM-DD */
function dayDiff(a: string, b: string): number {
  const da = new Date(a + 'T00:00:00Z').getTime();
  const db = new Date(b + 'T00:00:00Z').getTime();
  return Math.round((da - db) / (24 * 3600 * 1000));
}

/** أسماء الأيام بالعربية */
const ARABIC_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ARABIC_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/** صياغة نص نسبي بالعربية للتوقيت */
export function formatArabicRelativeTime(date: Date, now: Date): string {
  const diffSec = Math.max(0, Math.round((now.getTime() - date.getTime()) / 1000));
  if (diffSec < 60) return 'الآن';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return diffMin === 1 ? 'منذ دقيقة' : diffMin === 2 ? 'منذ دقيقتين' : `منذ ${diffMin} دقيقة`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return diffHours === 1 ? 'منذ ساعة' : diffHours === 2 ? 'منذ ساعتين' : `منذ ${diffHours} ساعات`;
  const diffDays = Math.round(diffHours / 24);
  if (diffDays === 1) return 'أمس';
  if (diffDays === 2) return 'منذ يومين';
  if (diffDays < 7) return `منذ ${diffDays} أيام`;
  const diffWeeks = Math.round(diffDays / 7);
  if (diffWeeks < 4) return diffWeeks === 1 ? 'منذ أسبوع' : diffWeeks === 2 ? 'منذ أسبوعين' : `منذ ${diffWeeks} أسابيع`;
  const diffMonths = Math.round(diffDays / 30);
  if (diffMonths < 12) return diffMonths === 1 ? 'منذ شهر' : diffMonths === 2 ? 'منذ شهرين' : `منذ ${diffMonths} أشهر`;
  return `${date.getUTCDate()} ${ARABIC_MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

/** حساب سلسلة الأيام المتتالية */
export function calculateStreak(activityDates: Set<string>, now: Date): number {
  if (activityDates.size === 0) return 0;
  const todayStr = toDateKey(now);
  const yesterday = new Date(now.getTime() - 24 * 3600 * 1000);
  const yesterdayStr = toDateKey(yesterday);

  // هل يوجد نشاط اليوم أو أمس؟
  let checkDate: Date;
  if (activityDates.has(todayStr)) {
    checkDate = now;
  } else if (activityDates.has(yesterdayStr)) {
    checkDate = yesterday;
  } else {
    return 0; // انقطعت السلسلة
  }

  let streak = 0;
  while (true) {
    const key = toDateKey(checkDate);
    if (activityDates.has(key)) {
      streak += 1;
      checkDate = new Date(checkDate.getTime() - 24 * 3600 * 1000);
    } else {
      break;
    }
  }

  return streak;
}

/** الحساب الرئيسي للإنجازات والتحليلات */
export function calculateStudentAchievements(input: CalculateAchievementsInput): StudentAchievements {
  const { paths, concepts, events, now = new Date() } = input;

  // خريطة الدروس السريعة
  const lessonMap = new Map<string, { lesson: Lesson; path: LearningPath; conceptId?: string }>();
  for (const path of paths) {
    for (const course of path.courses) {
      for (const module of course.modules) {
        for (const lesson of module.lessons) {
          lessonMap.set(lesson.id as string, { lesson, path, conceptId: course.conceptId as string });
        }
      }
    }
  }

  // أحداث مرتبة تصاعدياً زمنياً
  const sortedEvents = [...events].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());

  // تتبع الإكمال والوقت والاختبارات
  const completedLessonIds = new Set<string>();
  const skippedLessonIds = new Set<string>();
  const activityDates = new Set<string>();
  const quizScores = new Map<string, { score: number; lessonId: string; occurredAt: Date; pathId?: string }[]>();
  const lessonCompletionDates = new Map<string, Date>();

  // حساب أوقات التعلّم
  let totalLessonDurationSeconds = 0;
  let totalQuizSeconds = 0;

  for (const event of sortedEvents) {
    const dateKey = toDateKey(event.occurredAt);
    activityDates.add(dateKey);

    const lessonId = event.payload['lessonId'];
    if (typeof lessonId === 'string' && lessonMap.has(lessonId)) {
      const lessonInfo = lessonMap.get(lessonId)!;

      if (event.type === 'lesson_completed') {
        if (!completedLessonIds.has(lessonId)) {
          completedLessonIds.add(lessonId);
          lessonCompletionDates.set(lessonId, event.occurredAt);
          totalLessonDurationSeconds += lessonInfo.lesson.segment.durationSeconds || 300;
        }
      } else if (event.type === 'plan_decision' && event.payload['decision'] === 'skip_lesson') {
        skippedLessonIds.add(lessonId);
      }
    }

    if (event.type === 'attempt_submitted' && event.payload['kind'] === 'quiz') {
      const percent = typeof event.payload['percent'] === 'number' ? event.payload['percent'] : null;
      const qLessonId = typeof event.payload['lessonId'] === 'string' ? event.payload['lessonId'] : '';
      if (percent !== null && qLessonId) {
        const list = quizScores.get(qLessonId) ?? [];
        list.push({
          score: percent,
          lessonId: qLessonId,
          occurredAt: event.occurredAt,
          pathId: typeof event.payload['pathId'] === 'string' ? event.payload['pathId'] : lessonMap.get(qLessonId)?.path.id,
        });
        quizScores.set(qLessonId, list);
        totalQuizSeconds += 180; // 3 دقائق لكل محاولة اختبار
      }
    }
  }

  // الإكمال الفعلي يلغي التخطي
  for (const id of completedLessonIds) {
    skippedLessonIds.delete(id);
  }

  // إجمالي الدروس والمسارات
  const totalLessonsAcrossAllPaths = paths.reduce((acc, p) => acc + p.totalLessonsCount, 0);
  const totalDoneLessons = completedLessonIds.size + skippedLessonIds.size;
  const overallProgressPercent = totalLessonsAcrossAllPaths === 0
    ? 0
    : Math.min(100, Math.round((totalDoneLessons / totalLessonsAcrossAllPaths) * 100));

  // تفاصيل كل مسار
  const pathProgressMap = new Map<string, PathProgress>();
  const detailedPaths: DetailedPathProgress[] = [];
  let enrolledPathsCount = 0;
  let completedPathsCount = 0;
  let inProgressPathsCount = 0;

  for (const path of paths) {
    const progress = calculatePathProgress(path, sortedEvents);
    pathProgressMap.set(path.id, progress);

    const hasStarted = progress.completedCount + progress.skippedCount > 0;
    const isCompleted = progress.percent >= 100 && progress.totalCount > 0;
    const isInProgress = hasStarted && !isCompleted;

    if (hasStarted) enrolledPathsCount++;
    if (isCompleted) completedPathsCount++;
    if (isInProgress) inProgressPathsCount++;

    // حساب وقت هذا المسار
    const pathLessons = path.modules.flatMap((m) => m.lessons);
    let pathTimeSeconds = 0;
    for (const l of pathLessons) {
      if (progress.completedLessonIds.has(l.id)) {
        pathTimeSeconds += l.segment.durationSeconds || 300;
      }
    }

    detailedPaths.push({
      pathId: path.id,
      title: path.title,
      subject: path.subject,
      description: path.description,
      coverUrl: path.coverUrl,
      completionPercent: progress.percent,
      completedLessons: progress.completedCount,
      totalLessons: progress.totalCount,
      timeSpentMinutes: Math.round(pathTimeSeconds / 60),
      status: isCompleted ? 'completed' : hasStarted ? 'in_progress' : 'not_started',
      nextLessonTitle: progress.nextLesson?.title,
      nextLessonId: progress.nextLesson?.id,
    });
  }

  const notStartedPathsCount = Math.max(0, paths.length - enrolledPathsCount);

  // إحصاءات الاختبارات
  const allQuizAttempts: { score: number; lessonId: string; occurredAt: Date; pathId?: string }[] = [];
  for (const list of quizScores.values()) {
    allQuizAttempts.push(...list);
  }
  allQuizAttempts.sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());

  const totalQuizzesTaken = allQuizAttempts.length;
  const passedQuizzesCount = allQuizAttempts.filter((q) => q.score >= 70).length;
  const quizAveragePercent = totalQuizzesTaken === 0
    ? null
    : Math.round(allQuizAttempts.reduce((acc, q) => acc + q.score, 0) / totalQuizzesTaken);

  // إجمالي أوقات التعلّم
  const totalLearningMinutes = Math.max(0, Math.round((totalLessonDurationSeconds + totalQuizSeconds) / 60));
  const totalLearningHours = Number((totalLearningMinutes / 60).toFixed(1));

  // السلسلة
  const streakDays = calculateStreak(activityDates, now);
  const lastActiveDate = sortedEvents.length > 0 ? sortedEvents[sortedEvents.length - 1]!.occurredAt.toISOString() : null;

  // ───────────────────────── المخطط 1: التقدم الزمني ─────────────────────────
  // تجميع الأحداث يومياً وأسبوعياً وشهرياً
  const progressDaily: ProgressDataPoint[] = [];
  const progressWeekly: ProgressDataPoint[] = [];
  const progressMonthly: ProgressDataPoint[] = [];

  // نبني نقاط بيانات من تاريخ أول نشاط حتى تاريخ اليوم (أو آخر 14 يوماً على الأقل)
  const daysToTrack = 14;
  let runningLessons = 0;
  let runningMinutes = 0;

  // خريطة الإكمال اليومي
  const dailyLessonsCount = new Map<string, number>();
  const dailyQuizzesCount = new Map<string, number>();
  const dailyMinutesCount = new Map<string, number>();

  for (const event of sortedEvents) {
    const k = toDateKey(event.occurredAt);
    if (event.type === 'lesson_completed') {
      dailyLessonsCount.set(k, (dailyLessonsCount.get(k) ?? 0) + 1);
      const lId = event.payload['lessonId'] as string;
      const dur = lessonMap.get(lId)?.lesson.segment.durationSeconds || 300;
      dailyMinutesCount.set(k, (dailyMinutesCount.get(k) ?? 0) + Math.round(dur / 60));
    } else if (event.type === 'attempt_submitted' && event.payload['kind'] === 'quiz') {
      dailyQuizzesCount.set(k, (dailyQuizzesCount.get(k) ?? 0) + 1);
      dailyMinutesCount.set(k, (dailyMinutesCount.get(k) ?? 0) + 3);
    }
  }

  // توليد أيام الـ 14 يوم الأخيرة
  for (let i = daysToTrack - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 3600 * 1000);
    const k = toDateKey(d);
    const dayLessons = dailyLessonsCount.get(k) ?? 0;
    const dayMinutes = dailyMinutesCount.get(k) ?? 0;
    const dayQuizzes = dailyQuizzesCount.get(k) ?? 0;

    // الدروس التراكمية حتى هذا اليوم
    const cumulativeLessonsCount = sortedEvents.filter(
      (e) => e.type === 'lesson_completed' && toDateKey(e.occurredAt) <= k
    ).length;
    const percent = totalLessonsAcrossAllPaths === 0
      ? 0
      : Math.min(100, Math.round((cumulativeLessonsCount / totalLessonsAcrossAllPaths) * 100));

    progressDaily.push({
      date: k,
      label: `${d.getUTCDate()} ${ARABIC_MONTHS[d.getUTCMonth()]}`,
      cumulativeLessons: cumulativeLessonsCount,
      cumulativeMinutes: (runningMinutes += dayMinutes),
      progressPercent: percent,
      lessonsInPeriod: dayLessons,
      quizzesInPeriod: dayQuizzes,
    });
  }

  // تجميع أسبوعي (آخر 8 أسابيع)
  for (let w = 7; w >= 0; w--) {
    const weekEnd = new Date(now.getTime() - w * 7 * 24 * 3600 * 1000);
    const weekStart = new Date(weekEnd.getTime() - 6 * 24 * 3600 * 1000);
    const kEnd = toDateKey(weekEnd);
    const kStart = toDateKey(weekStart);

    let weekLessons = 0;
    let weekQuizzes = 0;
    let weekMinutes = 0;
    for (const [k, count] of dailyLessonsCount.entries()) {
      if (k >= kStart && k <= kEnd) weekLessons += count;
    }
    for (const [k, count] of dailyQuizzesCount.entries()) {
      if (k >= kStart && k <= kEnd) weekQuizzes += count;
    }
    for (const [k, count] of dailyMinutesCount.entries()) {
      if (k >= kStart && k <= kEnd) weekMinutes += count;
    }

    const cumulativeLessonsCount = sortedEvents.filter(
      (e) => e.type === 'lesson_completed' && toDateKey(e.occurredAt) <= kEnd
    ).length;
    const percent = totalLessonsAcrossAllPaths === 0
      ? 0
      : Math.min(100, Math.round((cumulativeLessonsCount / totalLessonsAcrossAllPaths) * 100));

    progressWeekly.push({
      date: kEnd,
      label: `أسبوع ${weekEnd.getUTCDate()} ${ARABIC_MONTHS[weekEnd.getUTCMonth()]}`,
      cumulativeLessons: cumulativeLessonsCount,
      cumulativeMinutes: weekMinutes,
      progressPercent: percent,
      lessonsInPeriod: weekLessons,
      quizzesInPeriod: weekQuizzes,
    });
  }

  // تجميع شهري (آخر 6 أشهر)
  for (let m = 5; m >= 0; m--) {
    const monthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 1));
    const nextMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m + 1, 1));
    const kStart = toDateKey(monthDate);
    const kEnd = toDateKey(new Date(nextMonthDate.getTime() - 1));

    let monthLessons = 0;
    let monthQuizzes = 0;
    let monthMinutes = 0;
    for (const [k, count] of dailyLessonsCount.entries()) {
      if (k >= kStart && k <= kEnd) monthLessons += count;
    }
    for (const [k, count] of dailyQuizzesCount.entries()) {
      if (k >= kStart && k <= kEnd) monthQuizzes += count;
    }
    for (const [k, count] of dailyMinutesCount.entries()) {
      if (k >= kStart && k <= kEnd) monthMinutes += count;
    }

    const cumulativeLessonsCount = sortedEvents.filter(
      (e) => e.type === 'lesson_completed' && toDateKey(e.occurredAt) <= kEnd
    ).length;
    const percent = totalLessonsAcrossAllPaths === 0
      ? 0
      : Math.min(100, Math.round((cumulativeLessonsCount / totalLessonsAcrossAllPaths) * 100));

    progressMonthly.push({
      date: kStart.substring(0, 7),
      label: `${ARABIC_MONTHS[monthDate.getUTCMonth()]} ${monthDate.getUTCFullYear()}`,
      cumulativeLessons: cumulativeLessonsCount,
      cumulativeMinutes: monthMinutes,
      progressPercent: percent,
      lessonsInPeriod: monthLessons,
      quizzesInPeriod: monthQuizzes,
    });
  }

  // ───────────────────────── المخطط 2: نشاط التعلّم (أعمدة) ─────────────────────────
  const activityDaily: ActivityDataPoint[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 3600 * 1000);
    const k = toDateKey(d);
    activityDaily.push({
      date: k,
      label: ARABIC_DAYS[d.getUTCDay()] ?? '',
      completedLessons: dailyLessonsCount.get(k) ?? 0,
      studyMinutes: dailyMinutesCount.get(k) ?? 0,
      quizzesCount: dailyQuizzesCount.get(k) ?? 0,
    });
  }

  const activityWeekly: ActivityDataPoint[] = progressWeekly.map((pw) => ({
    date: pw.date,
    label: pw.label,
    completedLessons: pw.lessonsInPeriod,
    studyMinutes: pw.cumulativeMinutes,
    quizzesCount: pw.quizzesInPeriod,
  }));

  // ───────────────────────── المخطط 3: خريطة المهارات (Radar) ─────────────────────────
  // حساب الماستري لكل مفهوم من المفاهيم المتاحة
  const skillsMastery: SkillMasteryItem[] = [];
  for (const concept of concepts) {
    // جميع الدروس المرتبطة بهذا المفهوم عبر المسارات والكورسات
    const conceptLessons: Lesson[] = [];
    for (const path of paths) {
      for (const course of path.courses) {
        if (course.conceptId === concept.id) {
          conceptLessons.push(...course.modules.flatMap((m) => m.lessons));
        }
      }
    }

    const totalC = conceptLessons.length;
    let completedC = 0;
    const scoresInConcept: number[] = [];

    for (const l of conceptLessons) {
      if (completedLessonIds.has(l.id as string)) completedC++;
      const qList = quizScores.get(l.id as string);
      if (qList && qList.length > 0) {
        // نأخذ أعلى درجة في هذا الدرس
        const maxScore = Math.max(...qList.map((q) => q.score));
        scoresInConcept.push(maxScore);
      }
    }

    let score = 0;
    if (totalC > 0) {
      const completionRatio = completedC / totalC;
      if (scoresInConcept.length > 0) {
        const quizAvg = scoresInConcept.reduce((a, b) => a + b, 0) / scoresInConcept.length;
        // الدرجة هي مزيج من درجات الاختبارات ونسبة الإكمال
        score = Math.round(quizAvg * 0.7 + completionRatio * 100 * 0.3);
      } else {
        score = Math.round(completionRatio * 85);
      }
    }

    let status: SkillMasteryStatus = 'not_started';
    if (completedC === 0 && scoresInConcept.length === 0) {
      status = 'not_started';
    } else if (score >= 80) {
      status = 'mastered';
    } else if (score >= 50) {
      status = 'in_progress';
    } else {
      status = 'needs_focus';
    }

    skillsMastery.push({
      conceptId: concept.id,
      skillName: concept.name,
      level: concept.level,
      score: Math.min(100, Math.max(0, score)),
      lessonsCompleted: completedC,
      totalLessons: totalC,
      status,
    });
  }

  // إذا كانت المفاهيم أقل من 3، نضع مهارات أساسية مشتقة من مسار أو كورسات المنصة لتكتمل شبكة الرادار
  if (skillsMastery.length < 3) {
    const defaultSkills = [
      { id: 'prog-basics', name: 'أساسيات البرمجة', level: 1 },
      { id: 'data-repr', name: 'تمثيل البيانات وأنظمة العد', level: 2 },
      { id: 'logic-flow', name: 'المنطق والتفكير الخوارزمي', level: 2 },
      { id: 'networks', name: 'مبادئ الشبكات والإنترنت', level: 3 },
      { id: 'prob-solving', name: 'حل المشكلات', level: 3 },
    ];
    for (const def of defaultSkills) {
      if (!skillsMastery.some((s) => s.skillName === def.name)) {
        skillsMastery.push({
          conceptId: def.id,
          skillName: def.name,
          level: def.level,
          score: 0,
          lessonsCompleted: 0,
          totalLessons: 1,
          status: 'not_started',
        });
      }
    }
  }

  // ───────────────────────── المخطط 4: توزيع المسارات (Donut) ─────────────────────────
  const pathDistribution: PathDistribution = {
    completed: {
      count: completedPathsCount,
      percent: paths.length === 0 ? 0 : Math.round((completedPathsCount / paths.length) * 100),
    },
    inProgress: {
      count: inProgressPathsCount,
      percent: paths.length === 0 ? 0 : Math.round((inProgressPathsCount / paths.length) * 100),
    },
    notStarted: {
      count: notStartedPathsCount,
      percent: paths.length === 0 ? 0 : Math.round((notStartedPathsCount / paths.length) * 100),
    },
    total: paths.length,
  };

  // ───────────────────────── المخطط 5: اتجاه الاختبارات (Quiz Trend) ─────────────────────────
  const quizTrendPoints: QuizTrendPoint[] = [];
  let rollingSum = 0;
  for (let i = 0; i < allQuizAttempts.length; i++) {
    const attempt = allQuizAttempts[i]!;
    rollingSum += attempt.score;
    const rollingAvg = Math.round(rollingSum / (i + 1));
    const lessonInfo = lessonMap.get(attempt.lessonId);
    quizTrendPoints.push({
      id: `quiz-${i + 1}`,
      lessonId: attempt.lessonId,
      lessonTitle: lessonInfo?.lesson.title ?? 'اختبار قصير',
      pathTitle: lessonInfo?.path.title ?? 'المسار التعليمي',
      score: attempt.score,
      occurredAt: attempt.occurredAt.toISOString(),
      dateFormatted: `${attempt.occurredAt.getUTCDate()} ${ARABIC_MONTHS[attempt.occurredAt.getUTCMonth()]}`,
      rollingAverage: rollingAvg,
    });
  }

  // حساب اتجاه الاختبارات (مقارنة النصف الأول مع النصف الثاني)
  let quizTrend: 'improving' | 'declining' | 'stable' | 'insufficient_data' = 'insufficient_data';
  let trendPercentage = 0;
  if (quizTrendPoints.length >= 3) {
    const mid = Math.floor(quizTrendPoints.length / 2);
    const firstHalf = quizTrendPoints.slice(0, mid);
    const secondHalf = quizTrendPoints.slice(mid);
    const avgFirst = firstHalf.reduce((a, b) => a + b.score, 0) / firstHalf.length;
    const avgSecond = secondHalf.reduce((a, b) => a + b.score, 0) / secondHalf.length;
    const diff = avgSecond - avgFirst;
    trendPercentage = Math.round(diff);
    if (diff >= 4) quizTrend = 'improving';
    else if (diff <= -4) quizTrend = 'declining';
    else quizTrend = 'stable';
  }

  // ───────────────────────── تحليل نقاط القوة والضعف ─────────────────────────
  const strengths: StrengthItem[] = [];
  const weaknesses: WeaknessItem[] = [];
  const recommendations: string[] = [];

  for (const skill of skillsMastery) {
    if (skill.status === 'mastered') {
      strengths.push({
        conceptId: skill.conceptId,
        title: skill.skillName,
        score: skill.score,
        reason: `حقق الطالب درجة إتقان متميزة (${skill.score}%) وأكمل ${skill.lessonsCompleted} من ${skill.totalLessons} دروس.`,
        type: 'high_score',
      });
    } else if (skill.status === 'needs_focus') {
      // إيجاد درس مقترح للمراجعة في هذا المفهوم
      const matchingPath = paths.find((p) => p.courses.some((c) => c.conceptId === skill.conceptId));
      const firstUnfinishedLesson = matchingPath?.courses
        .find((c) => c.conceptId === skill.conceptId)
        ?.modules.flatMap((m) => m.lessons)
        .find((l) => !completedLessonIds.has(l.id as string));

      weaknesses.push({
        conceptId: skill.conceptId,
        title: skill.skillName,
        score: skill.score,
        reason: `الدرجات في تقييمات هذا المفهوم منخفضة (${skill.score}%) أو لم تكتمل الدروس الأساسية.`,
        recommendation: `يُوصى بمراجعة شروحات مفاهيم ${skill.skillName} وحل التمارين التفاعلية.`,
        suggestedLessonId: firstUnfinishedLesson?.id,
        suggestedLessonTitle: firstUnfinishedLesson?.title,
        suggestedPathId: matchingPath?.id,
      });
    }
  }

  // صياغة التوصيات الذكية المبنية على البيانات الواقعية
  if (strengths.length > 0) {
    recommendations.push(`أداؤك متميز في ${strengths.map((s) => `«${s.title}»`).join(' و')}؛ واصل البناء على هذه الأسس.`);
  }
  if (weaknesses.length > 0) {
    recommendations.push(`ركّز في الجلسات القادمة على مراجعة ${weaknesses.map((w) => `«${w.title}»`).join(' و')} لرفع معدل الفهم.`);
  }
  if (quizTrend === 'improving') {
    recommendations.push(`معدل إجاباتك في الاختبارات يرتفع بنسبة +${trendPercentage}% مقارنة بالمحاولات السابقة، حافظ على هذا الزخم!`);
  } else if (quizTrend === 'declining') {
    recommendations.push('لوحظ تراجع طفيف في نتائج الاختبارات الأخيرة، خذ وقتاً كافياً لمشاهدة الفيديو قبل بدء الاختبار.');
  }
  if (streakDays >= 3) {
    recommendations.push(`رائع! أنت تحافظ على سلسلة تعلّم لمدة ${streakDays} أيام متتالية.`);
  }

  // ───────────────────────── سجل النشاط الأخير ─────────────────────────
  const recentActivities: RecentActivityItem[] = [];
  // نأخذ آخر 15 حدثاً ذات صلة بالإنجازات
  const relevantEvents = sortedEvents
    .filter((e) => ['lesson_completed', 'attempt_submitted', 'diagnostic_completed'].includes(e.type))
    .slice(-15)
    .reverse();

  for (let i = 0; i < relevantEvents.length; i++) {
    const ev = relevantEvents[i]!;
    const lId = ev.payload['lessonId'] as string | undefined;
    const lessonInfo = lId ? lessonMap.get(lId) : undefined;

    if (ev.type === 'lesson_completed') {
      recentActivities.push({
        id: `act-${i}`,
        type: 'lesson_completed',
        title: lessonInfo ? `إكمال درس: ${lessonInfo.lesson.title}` : 'إكمال درس تعليمي',
        subtitle: lessonInfo?.path.title,
        occurredAt: ev.occurredAt.toISOString(),
        relativeTime: formatArabicRelativeTime(ev.occurredAt, now),
        pathId: lessonInfo?.path.id,
        lessonId: lId,
      });
    } else if (ev.type === 'attempt_submitted' && ev.payload['kind'] === 'quiz') {
      const score = typeof ev.payload['percent'] === 'number' ? ev.payload['percent'] : 0;
      recentActivities.push({
        id: `act-${i}`,
        type: 'quiz_completed',
        title: lessonInfo ? `اختبار: ${lessonInfo.lesson.title}` : 'إجراء اختبار قصير',
        subtitle: `النتيجة: ${score}%`,
        occurredAt: ev.occurredAt.toISOString(),
        relativeTime: formatArabicRelativeTime(ev.occurredAt, now),
        score,
        pathId: lessonInfo?.path.id,
        lessonId: lId,
      });
    } else if (ev.type === 'diagnostic_completed') {
      recentActivities.push({
        id: `act-${i}`,
        type: 'diagnostic_completed',
        title: 'اجتياز اختبار تشخيصي',
        subtitle: 'تحديد المستوى وتخطي المفاهيم المتقنة',
        occurredAt: ev.occurredAt.toISOString(),
        relativeTime: formatArabicRelativeTime(ev.occurredAt, now),
      });
    }
  }

  return {
    stats: {
      overallProgressPercent,
      totalEnrolledPaths: enrolledPathsCount,
      completedPaths: completedPathsCount,
      inProgressPaths: inProgressPathsCount,
      notStartedPaths: notStartedPathsCount,
      completedLessons: completedLessonIds.size,
      totalLessons: totalLessonsAcrossAllPaths,
      totalLearningMinutes,
      totalLearningHours,
      streakDays,
      lastActiveDate,
      quizAveragePercent,
      totalQuizzesTaken,
      passedQuizzesCount,
    },
    charts: {
      progressOverTime: {
        daily: progressDaily,
        weekly: progressWeekly,
        monthly: progressMonthly,
      },
      learningActivity: {
        daily: activityDaily,
        weekly: activityWeekly,
      },
      skillsMastery,
      pathDistribution,
      quizPerformance: {
        points: quizTrendPoints,
        averageScore: quizAveragePercent,
        trend: quizTrend,
        trendPercentage,
        totalAttempts: totalQuizzesTaken,
      },
    },
    enrolledPaths: detailedPaths,
    analysis: {
      strengths,
      weaknesses,
      recommendations,
    },
    recentActivities,
  };
}
