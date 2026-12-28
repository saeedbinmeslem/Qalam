/**
 * @file learning-agent-rules.ts
 * @description قواعد قرار وكيل التعلّم (SPEC §6–7). نقية وحتمية بلا I/O: أحداث المتعلم + المسار ← قرار واحد بسببه.
 * مبدأ المشروع: القرار يُبنى على أدلة مسجَّلة (نتائج اختبارات، إكمال، تخطٍّ)، لا على افتراض أن المشاهدة تعني الفهم.
 *
 * القواعد (بالأولوية):
 *  1. آخر محاولة اختبار على درس فاشلة (دون النجاح):
 *     - فشل واحد            ← `retake_quiz` (راجع الملاحظات ثم أعد الاختبار)
 *     - فشلان متتاليان      ← `review_lesson` (راجع الدرس ثم أعد الاختبار قبل المتابعة) — مثال SPEC §7
 *     - ثلاثة فأكثر         ← `alternative_lesson` (درس آخر على نفس المفهوم؛ وإن لم يوجد فمراجعة الدرس)
 *  2. مراجعة متباعدة (إن مُرّر `now`): درس اجتاز اختباره وحان موعد مراجعته ← `spaced_review` (الأكثر تأخرًا أولًا).
 *     الفواصل بالأيام 1، 3، 7، 14، 30 حسب عدد مرات النجاح في أيام مختلفة؛ ونجاح المراجعة يطيل الفاصل.
 *  3. غير ذلك ← `proceed` إلى أول درس غير مكتمل ولا متخطى (null إذا انتهى المسار).
 * النجاح يمسح سلسلة الفشل لذلك الدرس.
 */

import type { LearningPath } from '../entities/learning-path.js';
import type { Lesson } from '../entities/lesson.js';
import { getErrorCategoryLabel } from '../entities/exercise.js';
import type { LearningEvent } from '../value-objects/learning-event.js';
import { calculatePathProgress } from './path-progress.js';

/** نسبة النجاح في الاختبار القصير (٪) */
export const QUIZ_PASS_PERCENT = 70;

export type AgentAction = 'proceed' | 'review_lesson' | 'retake_quiz' | 'alternative_lesson' | 'spaced_review';

/** فواصل المراجعة المتباعدة بالأيام؛ بعد آخر فاصل يبقى الأخير */
export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30] as const;
const DAY_MS = 86_400_000;

export interface AgentDecision {
  action: AgentAction;
  /** الدرس المعني (للتقدم: الدرس التالي) */
  lessonId: string;
  /** للدرس البديل فقط */
  alternativeLessonId?: string;
  /** سبب القرار بالعربية: يظهر للمتعلم («لماذا اقترحنا هذا؟») ويُسجَّل مع الحدث */
  reason: string;
  /** بصمة الأدلة التي بُني عليها القرار؛ نفس البصمة = نفس القرار فلا يُسجَّل مرتين */
  evidenceKey: string;
  consecutiveFailures: number;
  /** نسبة آخر محاولة على الدرس المعني إن وُجدت */
  lastPercent?: number;
}

interface QuizAttempt {
  lessonId: string;
  percent: number;
  at: number;
}

function quizAttempts(events: readonly LearningEvent[], inPath: ReadonlySet<string>): QuizAttempt[] {
  const attempts: QuizAttempt[] = [];
  for (const e of events) {
    if (e.type !== 'attempt_submitted' || e.payload['kind'] !== 'quiz') continue;
    const lessonId = e.payload['lessonId'];
    const percent = e.payload['percent'];
    if (typeof lessonId !== 'string' || !inPath.has(lessonId) || typeof percent !== 'number') continue;
    attempts.push({ lessonId, percent, at: e.occurredAt.getTime() });
  }
  // الترتيب مستقر: المتساوي زمنيًا يبقى بترتيب وصوله
  return attempts.sort((a, b) => a.at - b.at);
}

/** «منذ …» بعدّ عربي صحيح (مفرد/مثنى/جمع) */
function daysAgo(days: number): string {
  if (days === 0) return 'اليوم';
  if (days === 1) return 'منذ يوم';
  if (days === 2) return 'منذ يومين';
  return days <= 10 ? `منذ ${days} أيام` : `منذ ${days} يومًا`;
}

export interface DueReviewItem {
  lessonId: string;
  /** عدد الميلي ثانية منذ تجاوز الموعد المستحق */
  overdueMs: number;
  /** عدد الأيام المنقضية منذ آخر نجاح في اختبار هذا الدرس */
  daysSince: number;
  /** فاصل المراجعة المستحق (أحد قيم REVIEW_INTERVAL_DAYS) */
  intervalDays: number;
}

/**
 * يستخرج كل الدروس التي اجتاز المتعلم اختبارها وحان موعد مراجعتها المتباعدة، مرتّبة من الأشد تأخرًا أولًا.
 * يُستخدم داخل وكيل التعلّم (لأكثر درس تأخرًا) وداخل خطة اليوم وتذكيرات البريد (بحد أقصى يومي مثل 3 دروس).
 */
export function listDueReviews(
  path: LearningPath,
  events: readonly LearningEvent[],
  now: Date,
  limit?: number,
): DueReviewItem[] {
  const inPath = new Set(path.modules.flatMap((m) => m.lessons.map((l) => l.id as string)));
  const attempts = quizAttempts(events, inPath);
  return collectDueReviews(attempts, now.getTime(), limit);
}

/** كل المراجعات المستحقة (مرتبة من الأشد تأخرًا) من محاولات مرتّبة زمنيًا */
function collectDueReviews(attempts: readonly QuizAttempt[], now: number, limit?: number): DueReviewItem[] {
  // نتجنّب اقتراح مراجعة متباعدة لدرس فشل آخر اختبار له (قاعدة إعادة الاختبار أولى)
  const lastByLesson = new Map<string, QuizAttempt>();
  const passes = new Map<string, QuizAttempt[]>();
  for (const a of attempts) {
    lastByLesson.set(a.lessonId, a);
    if (a.percent >= QUIZ_PASS_PERCENT) passes.set(a.lessonId, [...(passes.get(a.lessonId) ?? []), a]);
  }
  const items: DueReviewItem[] = [];
  for (const [lessonId, list] of passes) {
    const latestAttempt = lastByLesson.get(lessonId);
    if (latestAttempt && latestAttempt.percent < QUIZ_PASS_PERCENT) continue;
    const days = new Set(list.map((a) => Math.floor(a.at / DAY_MS)));
    const intervalDays = REVIEW_INTERVAL_DAYS[Math.min(days.size, REVIEW_INTERVAL_DAYS.length) - 1]!;
    const last = list[list.length - 1]!;
    const overdueMs = now - (last.at + intervalDays * DAY_MS);
    if (overdueMs >= 0) {
      items.push({
        lessonId,
        overdueMs,
        daysSince: Math.floor((now - last.at) / DAY_MS),
        intervalDays,
      });
    }
  }
  items.sort((a, b) => b.overdueMs - a.overdueMs);
  return typeof limit === 'number' ? items.slice(0, Math.max(0, limit)) : items;
}

interface CodeAttempt {
  lessonId: string;
  conceptId?: string;
  verdict: string;
  errorCategory?: string;
  at: number;
}

function codeAttempts(events: readonly LearningEvent[], inPath: ReadonlySet<string>): CodeAttempt[] {
  const attempts: CodeAttempt[] = [];
  for (const e of events) {
    if (e.type !== 'attempt_submitted' || e.payload['kind'] !== 'code') continue;
    const lessonId = e.payload['lessonId'];
    const verdict = e.payload['verdict'];
    if (typeof lessonId !== 'string' || !inPath.has(lessonId) || typeof verdict !== 'string') continue;
    attempts.push({
      lessonId,
      verdict,
      ...(typeof e.payload['conceptId'] === 'string' ? { conceptId: e.payload['conceptId'] } : {}),
      ...(typeof e.payload['errorCategory'] === 'string' ? { errorCategory: e.payload['errorCategory'] } : {}),
      at: e.occurredAt.getTime(),
    });
  }
  return attempts.sort((a, b) => a.at - b.at);
}

/** أكثر درس متأخر عن موعد مراجعته (اجتاز اختباره ومرّ الفاصل المستحق بعد آخر نجاح) */
function mostOverdueReview(attempts: readonly QuizAttempt[], now: number): DueReviewItem | undefined {
  return collectDueReviews(attempts, now, 1)[0];
}

export function decideNextStep(path: LearningPath, events: readonly LearningEvent[], now?: Date): AgentDecision | null {
  const lessons = path.modules.flatMap((m) => m.lessons);
  const byId = new Map<string, Lesson>(lessons.map((l) => [l.id as string, l]));
  const progress = calculatePathProgress(path, events);
  const attempts = quizAttempts(events, new Set(byId.keys()));
  const practicalAttempts = codeAttempts(events, new Set(byId.keys()));

  // فحص فشل التمارين العملية (PRD-15): آخر محاولة كود غير مقبولة تحفّز مراجعة مرتبطة بنوع الخطأ
  const lastCodeByLesson = new Map<string, CodeAttempt>();
  for (const a of practicalAttempts) lastCodeByLesson.set(a.lessonId, a);
  const blockedCode = [...lastCodeByLesson.values()]
    .filter((a) => a.verdict !== 'accepted')
    .sort((a, b) => b.at - a.at)[0];

  // آخر محاولة فاشلة لم تُمسَح بنجاح لاحق على نفس الدرس: الأحدث أولًا
  const lastAttemptByLesson = new Map<string, QuizAttempt>();
  for (const a of attempts) lastAttemptByLesson.set(a.lessonId, a);
  const blocked = [...lastAttemptByLesson.values()]
    .filter((a) => a.percent < QUIZ_PASS_PERCENT)
    .sort((a, b) => b.at - a.at)[0];

  const tail = `${attempts.length}:${progress.completedCount}:${progress.skippedCount}`;

  // إذا كانت أحدث محاولة متعثرة هي تمرين كود (وليس اختبارًا نظريًا أحدث منه)، يذكر الوكيل نوع الخطأ صراحةً
  if (blockedCode && (!blocked || blockedCode.at > blocked.at)) {
    const lesson = byId.get(blockedCode.lessonId)!;
    let codeFailures = 0;
    for (let i = practicalAttempts.length - 1; i >= 0; i--) {
      const a = practicalAttempts[i]!;
      if (a.lessonId !== blockedCode.lessonId) continue;
      if (a.verdict === 'accepted') break;
      codeFailures++;
    }
    const categoryLabel = getErrorCategoryLabel(blockedCode.errorCategory);
    const errorPhrase = categoryLabel ? ` بسبب خطأ «${categoryLabel}»` : '';
    const codeTail = `${tail}:c${practicalAttempts.length}`;

    if (codeFailures >= 3) {
      const here = path.findLesson(lesson.id);
      const alternative = lessons.find((l) => {
        const other = path.findLesson(l.id);
        return other && here && other.course.id !== here.course.id && other.course.conceptId === here.course.conceptId;
      });
      if (alternative) {
        return {
          action: 'alternative_lesson',
          lessonId: lesson.id as string,
          alternativeLessonId: alternative.id as string,
          consecutiveFailures: codeFailures,
          reason: `لاحظنا تكرار تعثّرك في التمرين العملي لدرس «${lesson.title}»${errorPhrase} (${codeFailures} محاولات). جرّب الدرس البديل «${alternative.title}» على نفس المفهوم ثم أعد التمرين.`,
          evidenceKey: `code_alt:${lesson.id}:${alternative.id}:${blockedCode.errorCategory ?? ''}:${codeTail}`,
        };
      }
    }
    return {
      action: 'review_lesson',
      lessonId: lesson.id as string,
      consecutiveFailures: codeFailures,
      reason:
        codeFailures >= 2
          ? `لاحظنا تكرار تعثّرك في التمرين العملي لدرس «${lesson.title}»${errorPhrase} (${codeFailures} محاولات). راجع الدرس ثم أعد المحاولة.`
          : `لم يجتز تمرينك العملي لدرس «${lesson.title}» كل الاختبارات${errorPhrase}. راجع نقطة الدرس وأعد التمرين.`,
      evidenceKey: `code_review:${lesson.id}:${blockedCode.errorCategory ?? ''}:${codeTail}`,
    };
  }

  if (blocked) {
    const lesson = byId.get(blocked.lessonId)!;
    let failures = 0;
    for (let i = attempts.length - 1; i >= 0; i--) {
      const a = attempts[i]!;
      if (a.lessonId !== blocked.lessonId) continue;
      if (a.percent >= QUIZ_PASS_PERCENT) break;
      failures++;
    }
    const base = { lessonId: lesson.id as string, consecutiveFailures: failures, lastPercent: blocked.percent };

    if (failures >= 3) {
      // البديل: درس من كورس آخر يغطي المفهوم نفسه (شرح مختلف لنفس الموضوع)
      const here = path.findLesson(lesson.id);
      const alternative = lessons.find((l) => {
        const other = path.findLesson(l.id);
        return other && here && other.course.id !== here.course.id && other.course.conceptId === here.course.conceptId;
      });
      if (alternative) {
        return {
          ...base,
          action: 'alternative_lesson',
          alternativeLessonId: alternative.id as string,
          reason: `تعثّرتَ ${failures} مرات متتالية في اختبار «${lesson.title}» (آخرها ${blocked.percent}%). جرّب درسًا من كورس آخر على نفس المفهوم هو «${alternative.title}»، فقد يناسبك أسلوبه أكثر، ثم أعد الاختبار.`,
          evidenceKey: `alternative_lesson:${lesson.id}:${alternative.id}:${tail}`,
        };
      }
      return {
        ...base,
        action: 'review_lesson',
        reason: `تعثّرتَ ${failures} مرات متتالية في اختبار «${lesson.title}» (آخرها ${blocked.percent}%) ولا يوجد درس بديل على نفس المفهوم بعد. راجع الدرس بتمهّل ثم أعد الاختبار قبل المتابعة.`,
        evidenceKey: `review_lesson:${lesson.id}::${tail}`,
      };
    }
    if (failures === 2) {
      return {
        ...base,
        action: 'review_lesson',
        reason: `لم تجتز اختبار «${lesson.title}» في محاولتين متتاليتين (آخرها ${blocked.percent}%، والنجاح ${QUIZ_PASS_PERCENT}%). راجع الدرس ثم أعد الاختبار قبل المتابعة.`,
        evidenceKey: `review_lesson:${lesson.id}::${tail}`,
      };
    }
    return {
      ...base,
      action: 'retake_quiz',
      reason: `حصلتَ على ${blocked.percent}% في اختبار «${lesson.title}» والنجاح ${QUIZ_PASS_PERCENT}%. راجع الأسئلة التي أخطأتَ فيها ثم أعد الاختبار.`,
      evidenceKey: `retake_quiz:${lesson.id}::${tail}`,
    };
  }

  const due = now ? mostOverdueReview(attempts, now.getTime()) : undefined;
  if (due) {
    const lesson = byId.get(due.lessonId)!;
    const since = daysAgo(due.daysSince);
    return {
      action: 'spaced_review',
      lessonId: lesson.id as string,
      consecutiveFailures: 0,
      reason: `اجتزتَ اختبار «${lesson.title}» ${since}، وحسب جدول المراجعة المتباعدة حان وقت مراجعته لتثبيت ما تعلمته. أعد اختباره قبل المتابعة.`,
      evidenceKey: `spaced_review:${lesson.id}::${tail}`,
    };
  }

  const next = progress.nextLesson;
  if (!next) return null;

  const lastAttempt = attempts[attempts.length - 1];
  const passedLesson = lastAttempt ? byId.get(lastAttempt.lessonId) : undefined;
  let reason: string;
  if (passedLesson && lastAttempt) {
    reason = `اجتزتَ اختبار «${passedLesson.title}» بنسبة ${lastAttempt.percent}%، فلا مانع من المتابعة إلى «${next.title}».`;
  } else if (progress.completedCount + progress.skippedCount === 0) {
    reason = `لا توجد لدينا أدلة بعد على مستواك، فنبدأ من أول درس: «${next.title}».`;
  } else {
    const skipped = progress.skippedCount > 0 ? ` وتخطّيتَ ${progress.skippedCount} بالاختبار التشخيصي` : '';
    reason = `أكملتَ ${progress.completedCount} من ${progress.totalCount}${skipped} دون تعثّر في اختبار، فالدرس التالي هو «${next.title}».`;
  }
  return {
    action: 'proceed',
    lessonId: next.id as string,
    reason,
    consecutiveFailures: 0,
    ...(lastAttempt ? { lastPercent: lastAttempt.percent } : {}),
    evidenceKey: `proceed:${next.id}::${tail}`,
  };
}
