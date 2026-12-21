/**
 * @file page.tsx
 * @description صفحة الدرس: مقطع يوتيوب محدد بالبداية والنهاية، مع الملخص والمصدر والتنقل. بلا منطق عمل.
 */
import { QUIZ_PASS_PERCENT, createLessonId, createPathId } from '@qalam/domain';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { completeLessonAction, submitQuizAction, summarizeLessonAction, watchLessonAction } from './actions';
import { formatDuration } from '../../../../../components/format';
import { AskQalam } from '../../../../../components/ask-qalam';
import { InlinePending, PendingButton } from '../../../../../components/inline-pending';
import { LessonPlayer } from '../../../../../components/lesson-player';
import { getAuth } from '../../../../../composition/auth';
import { getContainer } from '../../../../../composition/container';

export const dynamic = 'force-dynamic';
// «اسأل قلم» والتلخيص إجراءان على هذه الصفحة وقد يستغرقان أكثر من دقيقة؛ 300ث أقصى ما تسمح به Vercel (Fluid compute).
// إن رفض النشر هذه القيمة على خطتكم فخفّضها إلى 60.
export const maxDuration = 300;

export default async function LessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ pathId: string; lessonId: string }>;
  searchParams: Promise<{ summaryError?: string; quizRequired?: string }>;
}) {
  const { pathId, lessonId } = await params;
  const { summaryError, quizRequired } = await searchParams;
  // صفحات الدروس تتطلب تسجيل الدخول لأن التقدم والأحداث تُسجَّل باسم المتعلم
  const auth = await getAuth();
  const user = await auth.getCurrentUser.execute();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/paths/${pathId}/lessons/${lessonId}`)}`);
  }

  const { getLesson, getLessonQuiz, getPathProgress, recordLearningEvent } = await getContainer();

  const result = await getLesson
    .execute({ pathId: createPathId(pathId), lessonId: createLessonId(lessonId) })
    .catch(() => null);
  if (!result) notFound();

  const { pathTitle, module, lesson, previous, next } = result;
  await recordLearningEvent.execute({
    userId: user.id,
    type: 'lesson_opened',
    payload: { pathId, lessonId },
  });
  const progress = await getPathProgress.execute({ userId: user.id, pathId: createPathId(pathId) });
  const alreadyCompleted = progress.completedLessonIds.has(lessonId);
  const alreadyWatched = progress.watchedLessonIds.has(lessonId);
  const lastQuizPercent = progress.quizPercentByLesson.get(lessonId);
  const passedQuiz = lastQuizPercent !== undefined && lastQuizPercent >= QUIZ_PASS_PERCENT;
  const quiz = await getLessonQuiz.execute({ lessonId });
  const hasQuiz = quiz.length > 0;
  const lessonHref = (id: string) => `/paths/${pathId}/lessons/${id}`;

  return (
    <div className="mx-auto max-w-4xl px-5 py-12 md:px-8 md:py-16">
      <nav aria-label="مسار التنقل" className="text-sm text-on-surface-variant">
        <Link href={`/paths/${pathId}`} className="hover:underline">
          {pathTitle}
        </Link>{' '}
        / {module.title}
      </nav>

      <h1 className="mt-4 font-display text-display text-on-surface">
        {lesson.title}
      </h1>
      <p className="mt-1 text-on-surface-variant">
        شاهد هذا المقطع فقط ({formatDuration(lesson.segment.durationSeconds)}) من الفيديو.
      </p>

      <div className="mt-6">
        <LessonPlayer lesson={lesson} />
      </div>

      {lesson.studyGuide || lesson.notes ? (
        <div className="mt-4">
          {lesson.studyGuide ? (
            <Link href={`/paths/${pathId}/lessons/${lessonId}/summary`} className="btn-outlined btn-sm">
              اقرأ ملخص الدرس (وحمّله PDF)
            </Link>
          ) : (
            <form action={summarizeLessonAction} data-inline-loader>
              <input type="hidden" name="pathId" value={pathId} />
              <input type="hidden" name="lessonId" value={lessonId} />
              <PendingButton className="btn-outlined btn-sm">لخّص لي الدرس بالذكاء الاصطناعي</PendingButton>
              <span className="ms-3 text-xs text-on-surface-variant">تقرأه بدل المشاهدة، ويمكنك حفظه PDF.</span>
              <InlinePending label="قلم يلخّص الدرس… يمكنك التصفح ريثما ينتهي" />
            </form>
          )}
          {summaryError ? (
            <p role="alert" className="mt-2 text-sm text-error">
              {summaryError}
            </p>
          ) : null}
        </div>
      ) : null}

      {lesson.summary ? (
        <section className="mt-8 max-w-[40rem]">
          <h2 className="font-display text-lg font-semibold text-on-surface">ما ستخرج به</h2>
          <p className="mt-2 text-on-surface-variant">{lesson.summary}</p>
        </section>
      ) : null}

      {lesson.notes || lesson.studyGuide || lesson.summary ? <AskQalam pathId={pathId} lessonId={lessonId} /> : null}

      {hasQuiz ? (
        <section id="quiz-section" tabIndex={-1} className="mt-10 max-w-[40rem] scroll-mt-8 focus:outline-none" aria-labelledby="quiz-title">
          <h2 id="quiz-title" className="font-display text-xl font-semibold text-on-surface">
            اختبر فهمك
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            عدد الأسئلة: {quiz.length}. اختر إجابة واحدة لكل سؤال. درجة الاجتياز: {QUIZ_PASS_PERCENT}%، ويُسجَّل الدرس كمكتمل تلقائيًا عند الاجتياز.
          </p>
          {quizRequired === '1' && !passedQuiz ? (
            <p role="alert" className="mt-3 rounded-md border border-error/40 bg-error-container/30 px-3 py-2 text-sm text-error">
              لهذا الدرس اختبار معتمد؛ اجتَزه بنسبة {QUIZ_PASS_PERCENT}% على الأقل لإتمام الدرس.
            </p>
          ) : null}
          <form action={submitQuizAction} className="mt-5 space-y-6">
            <input type="hidden" name="pathId" value={pathId} />
            <input type="hidden" name="lessonId" value={lessonId} />
            {quiz.map((question, index) => (
              <fieldset key={question.id} className="card-outlined p-4">
                <legend className="px-1 font-medium text-on-surface">
                  {index + 1}. {question.prompt}
                </legend>
                <div className="mt-2 space-y-2">
                  {question.choices.map((choice, i) => (
                    <label key={i} className="flex cursor-pointer items-start gap-3 rounded-md p-2 hover:bg-surface-container-low">
                      <input type="radio" name={`q_${question.id}`} value={i} required className="mt-1.5" />
                      <span>{choice}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            <button
              type="submit"
              className="btn-tonal"
            >
              تسليم الإجابات
            </button>
          </form>
        </section>
      ) : null}

      <p className="mt-8 text-sm text-on-surface-variant">
        تقدمك في المسار: {progress.completedCount} من {progress.totalCount} ({progress.percent}%)
      </p>
      {hasQuiz && passedQuiz ? (
        <p role="status" className="mt-2 inline-block chip chip-progress">
          أتقنتَ الدرس ✓
        </p>
      ) : alreadyCompleted && (!hasQuiz || lastQuizPercent === undefined) ? (
        <p role="status" className="mt-2 inline-block chip chip-progress">
          ✓ أكملت هذا الدرس
        </p>
      ) : hasQuiz && lastQuizPercent !== undefined ? (
        <p role="status" className="mt-2 inline-block chip chip-warn">
          آخر نتيجة: {lastQuizPercent}% — لم تبلغ درجة الاجتياز ({QUIZ_PASS_PERCENT}%)
          {alreadyWatched ? ' · شوهد فقط' : ''}
        </p>
      ) : hasQuiz && alreadyWatched ? (
        <p role="status" className="mt-2 inline-block chip chip-warn">
          شوهد فقط · بانتظار اجتياز الاختبار
        </p>
      ) : null}

      {hasQuiz ? (
        passedQuiz ? (
          <div className="mt-6">
            <Link href={next ? lessonHref(next.id) : `/paths/${pathId}`} className="btn-filled">
              {next ? 'الانتقال إلى الدرس التالي' : 'العودة إلى المسار'}
            </Link>
          </div>
        ) : alreadyCompleted ? (
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <a href="#quiz-section" className="btn-filled">
              {lastQuizPercent !== undefined ? 'أعد الاختبار للتحقق من فهمك' : 'اختبر فهمك'}
            </a>
            <Link
              href={next ? lessonHref(next.id) : `/paths/${pathId}`}
              className="text-sm text-on-surface-variant underline underline-offset-4 hover:text-on-surface"
            >
              {next ? 'الانتقال إلى الدرس التالي' : 'العودة إلى المسار'}
            </Link>
          </div>
        ) : (
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <a href="#quiz-section" className="btn-filled">
              اختبر فهمك لإتمام الدرس
            </a>
            <form action={watchLessonAction}>
              <input type="hidden" name="pathId" value={pathId} />
              <input type="hidden" name="lessonId" value={lessonId} />
              <input type="hidden" name="nextLessonId" value={next?.id ?? ''} />
              <button
                type="submit"
                className="text-sm text-on-surface-variant underline underline-offset-4 hover:text-on-surface"
              >
                تخطّ الآن (تابِع المشاهدة فقط)
              </button>
            </form>
          </div>
        )
      ) : (
        <form action={completeLessonAction} className="mt-6">
          <input type="hidden" name="pathId" value={pathId} />
          <input type="hidden" name="lessonId" value={lessonId} />
          <input type="hidden" name="nextLessonId" value={next?.id ?? ''} />
          <button
            type="submit"
            className="btn-filled"
          >
            {alreadyCompleted
              ? next
                ? 'الانتقال إلى الدرس التالي'
                : 'العودة إلى المسار'
              : next
                ? 'أكملت الدرس، انتقل إلى التالي'
                : 'أكملت الدرس'}
          </button>
        </form>
      )}

      <nav aria-label="الدروس" className="mt-12 flex justify-between gap-4 border-t border-outline-variant pt-6">
        {previous ? (
          <Link href={lessonHref(previous.id)} className="text-on-surface hover:underline">
            <span className="block text-sm text-on-surface-variant">الدرس السابق</span>
            {previous.title}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={lessonHref(next.id)} className="text-end text-on-surface hover:underline">
            <span className="block text-sm text-on-surface-variant">الدرس التالي</span>
            {next.title}
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </div>
  );
}
