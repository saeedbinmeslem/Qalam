/**
 * @file page.tsx
 * @description نتيجة الاختبار القصير: تُقرأ من المحاولة المحفوظة في الخادم عبر `attempt` (بلا إجابات في الرابط)،
 * مع قرار وكيل التعلّم الفوري وسجل المحاولات السابقة للدرس.
 */
import Link from 'next/link';
import { QUIZ_PASS_PERCENT, createPathId, type AgentAction } from '@qalam/domain';
import type { AgentAdvice, QuizAttemptSummary } from '@qalam/application';
import { redirect } from 'next/navigation';
import { getAuth } from '../../../../../../composition/auth';
import { getContainer } from '../../../../../../composition/container';

export const dynamic = 'force-dynamic';

const actionLabels: Record<AgentAction, string> = {
  proceed: 'تقدّم',
  review_lesson: 'مراجعة الدرس',
  retake_quiz: 'إعادة الاختبار',
  alternative_lesson: 'درس بديل',
  spaced_review: 'مراجعة متباعدة',
};

function getAgentCta(advice: AgentAdvice, pathId: string): { href: string; label: string } {
  const lessonHref = (id: string) => `/paths/${pathId}/lessons/${id}`;
  switch (advice.decision.action) {
    case 'proceed':
      return {
        href: lessonHref(advice.decision.lessonId),
        label: `انتقل إلى الدرس التالي: ${advice.lessonTitle}`,
      };
    case 'retake_quiz':
      return {
        href: `${lessonHref(advice.decision.lessonId)}#quiz-section`,
        label: 'أعد الاختبار',
      };
    case 'review_lesson':
      return {
        href: lessonHref(advice.decision.lessonId),
        label: 'راجع الدرس ثم أعد الاختبار',
      };
    case 'alternative_lesson': {
      const targetId = advice.decision.alternativeLessonId ?? advice.decision.lessonId;
      const targetTitle = advice.alternativeLessonTitle ?? advice.lessonTitle;
      return {
        href: lessonHref(targetId),
        label: `جرّب الدرس البديل: ${targetTitle}`,
      };
    }
    case 'spaced_review':
      return {
        href: `${lessonHref(advice.decision.lessonId)}#quiz-section`,
        label: `ابدأ المراجعة المستحقة: ${advice.lessonTitle}`,
      };
  }
}

const dateTimeFormatter = new Intl.DateTimeFormat('ar', { dateStyle: 'medium', timeStyle: 'short' });

function AttemptsHistory({
  attempts,
  currentAttemptId,
  pathId,
  lessonId,
}: {
  attempts: QuizAttemptSummary[];
  currentAttemptId?: string;
  pathId: string;
  lessonId: string;
}) {
  if (attempts.length === 0) return null;
  const currentIndex = currentAttemptId ? attempts.findIndex((a) => a.attemptId === currentAttemptId) : -1;
  // القائمة مرتّبة من الأحدث إلى الأقدم، فالمحاولة الأقدم مباشرة هي في الفهرس التالي
  const previousAttempt = currentIndex >= 0 ? attempts[currentIndex + 1] : undefined;
  const currentAttempt = currentIndex >= 0 ? attempts[currentIndex] : undefined;
  const delta = currentAttempt && previousAttempt ? currentAttempt.percent - previousAttempt.percent : null;

  return (
    <details className="card-outlined mt-6 p-4" open={attempts.length <= 3}>
      <summary className="cursor-pointer font-display font-semibold text-on-surface">
        محاولاتك السابقة ({attempts.length})
      </summary>
      {delta !== null ? (
        <p className="mt-2 text-sm text-on-surface-variant">
          {delta > 0
            ? `تحسّن بمقدار +${delta}% عن المحاولة السابقة (${previousAttempt!.percent}%).`
            : delta < 0
              ? `تراجع بمقدار ${delta}% عن المحاولة السابقة (${previousAttempt!.percent}%).`
              : `نفس نتيجة المحاولة السابقة (${previousAttempt!.percent}%).`}
        </p>
      ) : null}
      <ul className="mt-3 divide-y divide-outline-variant">
        {attempts.map((item) => {
          const isCurrent = item.attemptId === currentAttemptId;
          const isPass = item.percent >= QUIZ_PASS_PERCENT;
          return (
            <li key={item.attemptId} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-medium text-on-surface">
                  {item.correct} من {item.total} ({item.percent}%)
                  {isCurrent ? <span className="ms-2 text-xs text-primary">· المحاولة المعروضة</span> : null}
                </p>
                <p className="text-xs text-on-surface-variant">{dateTimeFormatter.format(item.occurredAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`chip ${isPass ? 'chip-progress' : 'chip-warn'}`}>
                  {isPass ? 'اجتياز' : 'لم تجتز'}
                </span>
                {isCurrent ? null : (
                  <Link
                    href={`/paths/${pathId}/lessons/${lessonId}/quiz?attempt=${encodeURIComponent(item.attemptId)}`}
                    className="btn-outlined btn-sm"
                  >
                    عرض التفاصيل
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

export default async function QuizResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ pathId: string; lessonId: string }>;
  searchParams: Promise<{ attempt?: string }>;
}) {
  const { pathId, lessonId } = await params;
  const { attempt } = await searchParams;
  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) redirect('/login');

  const { getQuizAttemptResult, listLessonQuizAttempts, learningAgent } = await getContainer();
  const back = `/paths/${pathId}/lessons/${lessonId}`;
  const [attemptResult, attempts] = await Promise.all([
    attempt ? getQuizAttemptResult.execute({ userId: user.id, lessonId, attemptId: attempt }) : Promise.resolve(null),
    listLessonQuizAttempts.execute({ userId: user.id, lessonId }),
  ]);

  if (!attemptResult) {
    return (
      <div className="mx-auto max-w-2xl px-5 md:px-8 py-16">
        <h1 className="font-display text-headline text-on-surface">نتيجة الاختبار</h1>
        <p className="mt-3 text-on-surface-variant">
          {attempt
            ? 'لم يُعثر على هذه المحاولة أو لا تملك صلاحية عرضها.'
            : 'لم تُحدَّد محاولة لعرض نتيجتها. ابدأ الاختبار من صفحة الدرس.'}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href={`${back}#quiz-section`} className="btn-filled">
            الذهاب إلى الاختبار
          </Link>
          <Link href={back} className="btn-outlined">
            العودة إلى الدرس
          </Link>
        </div>
        <AttemptsHistory attempts={attempts} pathId={pathId} lessonId={lessonId} />
      </div>
    );
  }

  const { result, occurredAt } = attemptResult;

  let advice: AgentAdvice | null = null;
  let agentOk = true;
  try {
    // يعيد نفس القرار بلا تسجيل مكرّر أو استدعاء نموذج عند تطابق الأدلة
    advice = await learningAgent.run({ userId: user.id, pathId: createPathId(pathId) });
  } catch {
    agentOk = false;
  }
  const cta = advice ? getAgentCta(advice, pathId) : null;
  const passed = result.percent >= QUIZ_PASS_PERCENT;

  return (
    <div className="mx-auto max-w-2xl px-5 md:px-8 py-12">
      <h1 className="font-display text-display text-on-surface">نتيجة الاختبار</h1>
      <p className="mt-1 text-xs text-on-surface-variant">تاريخ المحاولة: {dateTimeFormatter.format(occurredAt)}</p>
      <p role="status" className="mt-3 text-xl text-on-surface">
        أجبتَ صحيحًا على {result.correct} من {result.total} ({result.percent}%)
      </p>
      <p className="mt-1 text-on-surface-variant">
        {result.percent === 100
          ? 'ممتاز! أتقنتَ هذا الدرس.'
          : result.percent >= QUIZ_PASS_PERCENT
            ? 'اجتزتَ الاختبار! يمكنك المتابعة للدرس التالي (مع مراجعة أي خطأ).'
            : `لم تبلغ درجة الاجتياز (${QUIZ_PASS_PERCENT}%). راجع الدرس أو الأسئلة الخاطئة وأعد المحاولة.`}
      </p>
      {passed ? (
        <p role="status" className="mt-3 inline-block chip chip-progress">
          أتقنتَ الدرس ✓
        </p>
      ) : null}

      {advice && cta ? (
        <section aria-labelledby="agent-decision-title" className="card-filled mt-6 border-s-4 border-violet p-6">
          <span className="chip chip-ai">{actionLabels[advice.decision.action]}</span>
          <h2 id="agent-decision-title" className="mt-3 font-display text-lg font-semibold text-on-surface">
            خطوتك التالية (قرار وكيل قلم)
          </h2>
          <p className="mt-2 text-on-surface">{advice.decision.reason}</p>
          {advice.explanation ? <p className="mt-2 text-sm text-on-surface-variant">{advice.explanation}</p> : null}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link href={cta.href} className="btn-filled">
              {cta.label}
            </Link>
            <Link href={back} className="btn-outlined">
              العودة إلى الدرس
            </Link>
          </div>
        </section>
      ) : agentOk && passed ? (
        <section aria-labelledby="path-done-title" className="card-filled mt-6 border-s-4 border-secondary-strong p-6">
          <span className="chip chip-mastery">اكتمل المسار</span>
          <h2 id="path-done-title" className="mt-3 font-display text-lg font-semibold text-on-surface">
            أحسنت! أنهيتَ جميع دروس هذا المسار
          </h2>
          <p className="mt-2 text-on-surface-variant">
            اجتزتَ آخر درس متبقٍ في المسار بنسبة {result.percent}%. يمكنك العودة لصفحة المسار لمراجعة تقدمك.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link href={`/paths/${pathId}`} className="btn-filled">
              العودة إلى المسار
            </Link>
            <Link href={back} className="btn-outlined">
              العودة إلى الدرس
            </Link>
          </div>
        </section>
      ) : null}

      <AttemptsHistory attempts={attempts} currentAttemptId={attemptResult.attemptId} pathId={pathId} lessonId={lessonId} />

      <ol className="mt-8 space-y-5">
        {result.results.map((r, index) => (
          <li key={r.questionId} className="card-outlined p-4">
            <p className="font-medium text-on-surface">
              {index + 1}. {r.prompt}{' '}
              <span className={r.isCorrect ? 'text-secondary-strong' : 'text-error'}>{r.isCorrect ? '✓ صحيح' : '✗ خطأ'}</span>
            </p>
            <ul className="mt-2 space-y-1 text-sm">
              {r.choices.map((choice, i) => (
                <li
                  key={i}
                  className={
                    i === r.correctIndex
                      ? 'font-medium text-secondary-strong'
                      : i === r.chosenIndex
                        ? 'text-error line-through'
                        : 'text-on-surface-variant'
                  }
                >
                  {i === r.correctIndex ? '✓ ' : i === r.chosenIndex ? '✗ ' : '• '}
                  {choice}
                  {i === r.chosenIndex ? ' (اختيارك)' : ''}
                </li>
              ))}
            </ul>
            {r.explanation ? <p className="mt-3 text-sm text-on-surface-variant">{r.explanation}</p> : null}
          </li>
        ))}
      </ol>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        {cta ? (
          <Link href={cta.href} className="btn-filled">
            {cta.label}
          </Link>
        ) : null}
        <Link href={back} className={cta ? 'btn-outlined' : 'btn-filled'}>
          العودة إلى الدرس
        </Link>
      </div>
    </div>
  );
}
