/**
 * @file page.tsx
 * @description صفحة الدرس كمساحة عمل منقسمة (Workspace): المشغّل مثبّتًا مع معلومات المصدر والتنقل (60% يمين في RTL)،
 * وتبويبات «الملخص / اسأل قلم / اختبر فهمك» في العمود المقابل (40% يسار في RTL). بلا منطق عمل.
 */
import { QUIZ_PASS_PERCENT, createLessonId, createPathId, parseStudyGuide } from '@qalam/domain';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { completeLessonAction, submitQuizAction, summarizeLessonAction, watchLessonAction } from './actions';
import { AskQalam } from '../../../../../components/ask-qalam';
import { formatDuration } from '../../../../../components/format';
import { InlinePending, PendingButton } from '../../../../../components/inline-pending';
import { LessonPlayer } from '../../../../../components/lesson-player';
import {
  AskMomentButton,
  LessonPlayerProvider,
  ResumePositionBanner,
} from '../../../../../components/lesson-player-controller';
import { TimestampedText } from '../../../../../components/timestamped-text';
import {
  LessonWorkspaceTabs,
  OpenWorkspaceTabLink,
  type LessonWorkspaceTabId,
} from '../../../../../components/lesson-workspace-tabs';
import { getAuth } from '../../../../../composition/auth';
import { getContainer } from '../../../../../composition/container';

export const dynamic = 'force-dynamic';
// «اسأل قلم» والتلخيص إجراءان على هذه الصفحة وقد يستغرقان أكثر من دقيقة؛ 300ث أقصى ما تسمح به Vercel (Fluid compute).
// إن رفض النشر هذه القيمة على خطتكم فخفّضها إلى 60.
export const maxDuration = 300;

function resolveInitialTab({
  tab,
  hasSummaryError,
  quizRequired,
}: {
  tab?: string;
  hasSummaryError: boolean;
  quizRequired: boolean;
}): LessonWorkspaceTabId {
  // عند وجود خطأ في التلخيص يُفتح تبويب «الملخص» تلقائيًا لعرض الرسالة للمتعلم
  if (hasSummaryError) return 'summary';
  // عند التحويل الإلزامي لإتمام الاختبار يُفتح تبويب «اختبر فهمك» تلقائيًا
  if (quizRequired) return 'quiz';
  if (tab === 'summary' || tab === 'ask' || tab === 'quiz') return tab;
  return 'summary';
}

export default async function LessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ pathId: string; lessonId: string }>;
  searchParams: Promise<{ summaryError?: string; quizRequired?: string; tab?: string }>;
}) {
  const { pathId, lessonId } = await params;
  const { summaryError, quizRequired, tab } = await searchParams;
  // صفحات الدروس تتطلب تسجيل الدخول لأن التقدم والأحداث تُسجَّل باسم المتعلم
  const auth = await getAuth();
  const user = await auth.getCurrentUser.execute();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(`/paths/${pathId}/lessons/${lessonId}`)}`);
  }

  const { getLesson, getLessonPosition, getLessonQuiz, getPathProgress, listLessonQuizAttempts, recordLearningEvent } = await getContainer();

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
  const [progress, quiz, savedPosition, quizAttempts] = await Promise.all([
    getPathProgress.execute({ userId: user.id, pathId: createPathId(pathId) }),
    getLessonQuiz.execute({ lessonId }),
    getLessonPosition.execute({ userId: user.id, pathId, lessonId }),
    listLessonQuizAttempts.execute({ userId: user.id, lessonId }),
  ]);
  const latestQuizAttempt = quizAttempts[0];
  const wrongQuizCount = latestQuizAttempt ? Math.max(0, latestQuizAttempt.total - latestQuizAttempt.correct) : 0;
  const alreadyCompleted = progress.completedLessonIds.has(lessonId);
  const alreadyWatched = progress.watchedLessonIds.has(lessonId);
  const lastQuizPercent = progress.quizPercentByLesson.get(lessonId);
  const passedQuiz = lastQuizPercent !== undefined && lastQuizPercent >= QUIZ_PASS_PERCENT;
  const hasQuiz = quiz.length > 0;
  const hasAskMaterial = Boolean(lesson.notes || lesson.studyGuide || lesson.summary);
  const hasSummaryError = Boolean(summaryError);
  const isQuizRequired = quizRequired === '1';
  const studyGuideSections = lesson.studyGuide ? parseStudyGuide(lesson.studyGuide) : [];
  const lessonHref = (id: string) => `/paths/${pathId}/lessons/${id}`;
  const initialTab = resolveInitialTab({ tab, hasSummaryError, quizRequired: isQuizRequired });

  const statusChip =
    hasQuiz && passedQuiz ? (
      <span role="status" className="chip chip-progress">
        أتقنتَ الدرس ✓
      </span>
    ) : alreadyCompleted && (!hasQuiz || lastQuizPercent === undefined) ? (
      <span role="status" className="chip chip-progress">
        ✓ أكملت هذا الدرس
      </span>
    ) : hasQuiz && lastQuizPercent !== undefined ? (
      <span role="status" className="chip chip-warn">
        آخر نتيجة: {lastQuizPercent}% — يحتاج اجتياز ({QUIZ_PASS_PERCENT}%)
        {alreadyWatched ? ' · شوهد فقط' : ''}
      </span>
    ) : hasQuiz && alreadyWatched ? (
      <span role="status" className="chip chip-warn">
        شوهد فقط · بانتظار الاختبار
      </span>
    ) : hasQuiz ? (
      <span className="chip chip-warn">يحتاج اختبارًا</span>
    ) : null;

  const summaryPanel = (
    <div className="space-y-5">
      {summaryError ? (
        <p role="alert" className="rounded-[var(--radius-sm)] border border-error/40 bg-error-container/30 px-3 py-2 text-sm text-error">
          {summaryError}
        </p>
      ) : null}

      {lesson.summary ? (
        <section aria-labelledby="brief-summary-title">
          <h2 id="brief-summary-title" className="font-display text-base font-semibold text-on-surface">
            الملخص الموجز
          </h2>
          <p className="mt-1.5 text-sm leading-7 text-on-surface-variant">
            <TimestampedText text={lesson.summary} />
          </p>
        </section>
      ) : null}

      {lesson.studyGuide ? (
        <section
          aria-labelledby="study-guide-title"
          className={lesson.summary ? 'border-t border-outline-variant pt-4' : undefined}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="study-guide-title" className="font-display text-base font-semibold text-on-surface">
              ملخص الدرس التفصيلي
            </h2>
            <Link href={`/paths/${pathId}/lessons/${lessonId}/summary`} className="btn-outlined btn-sm">
              افتح صفحة PDF
            </Link>
          </div>
          <div className="mt-4 space-y-5">
            {studyGuideSections.map((section, index) => (
              <div key={index} className="space-y-1.5">
                {section.heading ? (
                  <h3 className="font-display text-sm font-semibold text-on-surface">{section.heading}</h3>
                ) : null}
                {section.paragraphs.map((paragraph, i) => (
                  <p key={i} className="text-sm leading-7 text-on-surface">
                    <TimestampedText text={paragraph} />
                  </p>
                ))}
                {section.points.length > 0 ? (
                  <ul className="list-disc space-y-1 ps-5 text-sm leading-7 text-on-surface">
                    {section.points.map((point, i) => (
                      <li key={i}>
                        <TimestampedText text={point} />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))}
          </div>
          <p className="mt-5 border-t border-outline-variant pt-3 text-xs text-on-surface-variant">
            أُعدّ هذا الملخص بواسطة «قلم» بالذكاء الاصطناعي اعتمادًا على محتوى الدرس؛ الفيديو هو المرجع الأصلي.
          </p>
        </section>
      ) : lesson.notes ? (
        <div className={lesson.summary ? 'border-t border-outline-variant pt-4' : undefined}>
          <form action={summarizeLessonAction} data-inline-loader className="space-y-2">
            <input type="hidden" name="pathId" value={pathId} />
            <input type="hidden" name="lessonId" value={lessonId} />
            <PendingButton className="btn-outlined btn-sm">لخّص لي الدرس بالذكاء الاصطناعي</PendingButton>
            <p className="text-xs text-on-surface-variant">تقرأه بجانب الفيديو، ويمكنك فتحه وحفظه PDF.</p>
            <InlinePending label="قلم يلخّص الدرس… يمكنك التصفح ريثما ينتهي" />
          </form>
        </div>
      ) : !lesson.summary ? (
        <p className="text-sm leading-7 text-on-surface-variant">
          لا يتوفر ملخص نصي لهذا الدرس حاليًا. شاهد المقطع المحدد بجانب هذه اللوحة للاطلاع على محتوى الدرس.
        </p>
      ) : null}
    </div>
  );

  const askPanel = hasAskMaterial ? (
    <AskQalam pathId={pathId} lessonId={lessonId} embedded wrongQuizCount={wrongQuizCount} />
  ) : (
    <section aria-labelledby="ask-empty-title" className="border-s-4 border-outline-variant ps-4">
      <h2 id="ask-empty-title" className="font-display text-base font-semibold text-on-surface">
        اسأل قلم غير متاح لهذا الدرس بعد
      </h2>
      <p className="mt-1.5 text-sm leading-7 text-on-surface-variant">
        يجيب «قلم» من مادة الدرس النصية فقط ولا يخمّن خارجها. لا تتوفر ملاحظات أو ملخص نصي لهذا الدرس حاليًا، وسيُفعَّل
        المساعد تلقائيًا فور إضافتها.
      </p>
    </section>
  );

  const quizPanel = hasQuiz ? (
    <section id="quiz-section" tabIndex={-1} className="scroll-mt-24 focus:outline-none" aria-labelledby="quiz-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="quiz-title" className="font-display text-lg font-semibold text-on-surface">
          اختبر فهمك
        </h2>
        {passedQuiz ? (
          <span className="chip chip-progress">اجتزت الاختبار ✓ ({lastQuizPercent}%)</span>
        ) : lastQuizPercent !== undefined ? (
          <span className="chip chip-warn">آخر نتيجة: {lastQuizPercent}%</span>
        ) : null}
      </div>
      <p className="mt-1.5 text-sm leading-6 text-on-surface-variant">
        عدد الأسئلة: {quiz.length}. اختر إجابة واحدة لكل سؤال. درجة الاجتياز: {QUIZ_PASS_PERCENT}%، ويُسجَّل الدرس كمكتمل
        تلقائيًا عند الاجتياز.
      </p>
      {isQuizRequired && !passedQuiz ? (
        <p role="alert" className="mt-3 rounded-[var(--radius-sm)] border border-error/40 bg-error-container/30 px-3 py-2 text-sm text-error">
          لهذا الدرس اختبار معتمد؛ اجتَزه بنسبة {QUIZ_PASS_PERCENT}% على الأقل لإتمام الدرس.
        </p>
      ) : null}
      <form action={submitQuizAction} className="mt-4 space-y-4">
        <input type="hidden" name="pathId" value={pathId} />
        <input type="hidden" name="lessonId" value={lessonId} />
        {quiz.map((question, index) => (
          <fieldset key={question.id} className="card-outlined p-3.5 sm:p-4">
            <legend className="px-1 text-sm font-semibold text-on-surface">
              {index + 1}. {question.prompt}
            </legend>
            <div className="mt-2 space-y-1.5">
              {question.choices.map((choice, i) => (
                <label
                  key={i}
                  className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] p-2 text-sm leading-6 hover:bg-surface-container-low"
                >
                  <input type="radio" name={`q_${question.id}`} value={i} required className="mt-1.5 shrink-0" />
                  <span>{choice}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <button type="submit" className="btn-tonal w-full sm:w-auto">
          تسليم الإجابات
        </button>
      </form>
    </section>
  ) : (
    <section id="quiz-section" tabIndex={-1} className="scroll-mt-24 focus:outline-none" aria-labelledby="quiz-empty-title">
      <h2 id="quiz-empty-title" className="font-display text-base font-semibold text-on-surface">
        لا توجد أسئلة معتمدة لهذا الدرس بعد
      </h2>
      <p className="mt-1.5 text-sm leading-7 text-on-surface-variant">
        لم يعتمد صاحب المسار أسئلة لهذا الدرس حتى الآن. يمكنك متابعة المشاهدة وإكمال الدرس مباشرة من العمود الرئيسي.
      </p>
    </section>
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-6 md:px-8 md:py-8">
      <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-on-surface-variant">
        <Link href={`/paths/${pathId}`} className="hover:text-primary hover:underline">
          {pathTitle}
        </Link>
        <span aria-hidden="true">/</span>
        <span>{module.title}</span>
      </nav>

      <header className="mb-6 mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h1 className="font-display text-headline text-on-surface md:text-display">{lesson.title}</h1>
        <p className="text-sm text-on-surface-variant">
          شاهد هذا المقطع فقط ({formatDuration(lesson.segment.durationSeconds)}).
        </p>
      </header>

      <LessonPlayerProvider
        pathId={pathId}
        lessonId={lessonId}
        startSeconds={lesson.segment.startSeconds}
        endSeconds={lesson.segment.endSeconds}
        initialSavedSeconds={savedPosition?.seconds ?? null}
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-8">
          {/* العمود الرئيسي (60% — يمين في RTL): المشغّل مثبّتًا وتحته اسم القناة/المصدر وشريط المعلومات والتنقل */}
          <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:p-1">
            <ResumePositionBanner />
            <LessonPlayer lesson={lesson} />
            <div className="flex flex-wrap items-center gap-2">
              <AskMomentButton />
            </div>

          <section aria-label="معلومات الدرس والتنقل" className="card-outlined space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-on-surface-variant">
                <span className="tabular font-medium text-on-surface">
                  المدة: {formatDuration(lesson.segment.durationSeconds)}
                </span>
                <span aria-hidden="true" className="text-outline-variant">
                  ·
                </span>
                <span className="tabular">
                  تقدم المسار: {progress.completedCount} من {progress.totalCount} ({progress.percent}%)
                </span>
              </div>
              {statusChip}
            </div>

            {lesson.summary ? (
              <div className="border-t border-outline-variant pt-3">
                <h2 className="text-xs font-semibold text-on-surface-variant">ما ستخرج به</h2>
                <p className="mt-1 text-sm leading-7 text-on-surface">{lesson.summary}</p>
              </div>
            ) : null}

            <div className="border-t border-outline-variant pt-3">
              {hasQuiz ? (
                passedQuiz ? (
                  <Link href={next ? lessonHref(next.id) : `/paths/${pathId}`} className="btn-filled btn-sm">
                    {next ? 'الانتقال إلى الدرس التالي' : 'العودة إلى المسار'}
                  </Link>
                ) : alreadyCompleted ? (
                  <div className="flex flex-wrap items-center gap-4">
                    <OpenWorkspaceTabLink tab="quiz" targetId="quiz-section" className="btn-filled btn-sm">
                      {lastQuizPercent !== undefined ? 'أعد الاختبار للتحقق من فهمك' : 'اختبر فهمك'}
                    </OpenWorkspaceTabLink>
                    <Link
                      href={next ? lessonHref(next.id) : `/paths/${pathId}`}
                      className="text-sm text-on-surface-variant underline underline-offset-4 hover:text-on-surface"
                    >
                      {next ? 'الانتقال إلى الدرس التالي' : 'العودة إلى المسار'}
                    </Link>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-4">
                    <OpenWorkspaceTabLink tab="quiz" targetId="quiz-section" className="btn-filled btn-sm">
                      اختبر فهمك لإتمام الدرس
                    </OpenWorkspaceTabLink>
                    <form action={watchLessonAction}>
                      <input type="hidden" name="pathId" value={pathId} />
                      <input type="hidden" name="lessonId" value={lessonId} />
                      <input type="hidden" name="nextLessonId" value={next?.id ?? ''} />
                      <button
                        type="submit"
                        className="cursor-pointer text-sm text-on-surface-variant underline underline-offset-4 hover:text-on-surface"
                      >
                        تخطّ الآن (تابِع المشاهدة فقط)
                      </button>
                    </form>
                  </div>
                )
              ) : (
                <form action={completeLessonAction}>
                  <input type="hidden" name="pathId" value={pathId} />
                  <input type="hidden" name="lessonId" value={lessonId} />
                  <input type="hidden" name="nextLessonId" value={next?.id ?? ''} />
                  <button type="submit" className="btn-filled btn-sm">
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
            </div>

            <nav aria-label="الدروس" className="flex items-stretch justify-between gap-3 border-t border-outline-variant pt-3">
              {previous ? (
                <Link
                  href={lessonHref(previous.id)}
                  className="group min-w-0 flex-1 rounded-[var(--radius-sm)] px-2 py-1.5 text-start transition-colors hover:bg-surface-container-low"
                >
                  <span className="block text-xs text-on-surface-variant">الدرس السابق</span>
                  <span className="block truncate text-sm font-medium text-on-surface group-hover:text-primary">
                    {previous.title}
                  </span>
                </Link>
              ) : (
                <span className="flex-1" />
              )}
              {next ? (
                <Link
                  href={lessonHref(next.id)}
                  className="group min-w-0 flex-1 rounded-[var(--radius-sm)] px-2 py-1.5 text-end transition-colors hover:bg-surface-container-low"
                >
                  <span className="block text-xs text-on-surface-variant">الدرس التالي</span>
                  <span className="block truncate text-sm font-medium text-on-surface group-hover:text-primary">
                    {next.title}
                  </span>
                </Link>
              ) : (
                <span className="flex-1" />
              )}
            </nav>
          </section>
        </div>

        {/* العمود الجانبي التفاعلي (40% — يسار في RTL) */}
        <LessonWorkspaceTabs
          key={lessonId}
          initialTab={initialTab}
          hasSummaryError={hasSummaryError}
          quizRequired={isQuizRequired}
          quizCount={quiz.length}
          quizPassed={passedQuiz}
          summaryPanel={summaryPanel}
          askPanel={askPanel}
          quizPanel={quizPanel}
        />
      </div>
      </LessonPlayerProvider>
    </div>
  );
}
