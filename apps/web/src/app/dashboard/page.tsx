/**
 * @file page.tsx
 * @description «اليوم»: مركز المتعلم اليومي يجمع خطة اليوم، متابعة الدرس، اقتراحات وكيل التعلّم بأسبابها، وتقدّم المسارات. بلا منطق عمل.
 */
import Link from 'next/link';
import { getAuth } from '../../composition/auth';
import { getContainer } from '../../composition/container';
import { EmptyState, PageHeader, ProgressBar, ProgressRing, StatTile, pageWidth } from '../../components/ui';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'اليوم — قلم' };

const actionLabels = {
  proceed: 'تقدّم',
  review_lesson: 'مراجعة الدرس',
  retake_quiz: 'إعادة الاختبار',
  alternative_lesson: 'درس بديل',
  spaced_review: 'مراجعة متباعدة',
} as const;

export default async function DashboardPage() {
  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) {
    return (
      <div className={`${pageWidth} py-20`}>
        <EmptyState
          title="سجّل الدخول لترى يومك وتقدمك"
          body="مساحة اليوم تجمع خطتك اليومية، وتقدمك في كل المسارات، واقتراحات الوكيل. سجّل الدخول ببريدك وكلمة المرور ورمز التحقق."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link href="/login?next=/dashboard" className="btn-filled">
                تسجيل الدخول
              </Link>
              <Link href="/signup?next=/dashboard" className="btn-outlined">
                إنشاء حساب
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const { getLearnerDashboard, getPersonalPlan } = await getContainer();
  const [dash, personalPlan] = await Promise.all([
    getLearnerDashboard.execute({ userId: user.id }),
    getPersonalPlan.execute({ userId: user.id }),
  ]);
  const { totals } = dash;
  const resume = dash.continueWith;
  const todayPlan = personalPlan?.plan?.today ?? null;
  const agenda = personalPlan?.agenda ?? null;

  return (
    <>
      <PageHeader
        eyebrow="اليوم"
        title="مرحبًا بعودتك"
        description="خطة يومك، متابعة درسك التالي، واقتراحات وكيل التعلّم في مكان واحد — مع سبب كل اقتراح."
        crumbs={[{ label: 'الرئيسية', href: '/' }, { label: 'اليوم' }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={personalPlan ? '/plan' : '/start'} className="btn-filled">
              {personalPlan ? 'تعديل خطتي الكاملة' : 'ابنِ خطتك الشخصية'}
            </Link>
            <Link href="/review" className="btn-tonal">
              المراجعة
            </Link>
          </div>
        }
      />

      <div className={`${pageWidth} space-y-12 pt-10`}>
        {personalPlan && todayPlan ? (
          <section aria-labelledby="today-plan-title" className="card-filled border-s-4 border-s-primary p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-label text-primary">خطة اليوم</p>
                <h2 id="today-plan-title" className="font-display text-headline mt-1 text-on-surface">
                  {personalPlan.goal.pathTitle}
                </h2>
                <p className="mt-1 text-sm text-on-surface-variant">
                  الأسبوع {todayPlan.week} · اليوم {todayPlan.day} · نحو {todayPlan.minutes + (agenda?.reviewMinutes ?? 0)} دقيقة
                </p>
              </div>
              <Link href="/plan" className="btn-outlined btn-sm shrink-0">
                تعديل خطتي الكاملة
              </Link>
            </div>
            {agenda?.isReturningAfterBreak && agenda.returnMessage ? (
              <p
                role="status"
                className="mt-4 rounded-md border border-outline-variant border-s-4 border-s-secondary bg-surface-container-lowest px-4 py-3 text-sm text-on-surface"
              >
                {agenda.returnMessage}
              </p>
            ) : null}
            {agenda && agenda.dueReviews.length > 0 ? (
              <div className="mt-4 rounded-md border border-outline-variant border-s-4 border-s-highlighter bg-surface-container-lowest p-4">
                <p className="font-display text-sm font-semibold text-on-surface">
                  ابدأ بهذه المراجعة قبل الدرس الجديد (نحو {agenda.reviewMinutes} دقائق)
                </p>
                <ul className="mt-2 space-y-1 text-sm">
                  {agenda.dueReviews.map((review) => (
                    <li key={review.lessonId} className="flex flex-wrap items-center justify-between gap-2">
                      <Link
                        href={`/paths/${personalPlan.goal.pathId}/lessons/${review.lessonId}`}
                        className="text-on-surface hover:text-primary hover:underline"
                      >
                        {review.lessonTitle}
                      </Link>
                      <span className="text-xs text-on-surface-variant">~{review.estimatedMinutes} د</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <ul className="mt-5 divide-y divide-outline-variant rounded-md border border-outline-variant bg-surface-container-lowest">
              {todayPlan.lessons.map((lesson) => {
                const statusLabel = { done: 'مكتمل', skipped: 'تم تخطيه', next: 'التالي', upcoming: 'ضمن اليوم' }[lesson.status];
                const chipClass =
                  lesson.status === 'done'
                    ? 'chip chip-primary'
                    : lesson.status === 'next'
                      ? 'chip chip-ai'
                      : 'chip';
                return (
                  <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <Link
                      href={`/paths/${personalPlan.goal.pathId}/lessons/${lesson.id}`}
                      className={`font-medium hover:text-primary hover:underline ${
                        lesson.status === 'done' || lesson.status === 'skipped'
                          ? 'text-on-surface-variant'
                          : 'text-on-surface'
                      }`}
                    >
                      {lesson.title}
                    </Link>
                    <span className={chipClass}>{statusLabel}</span>
                  </li>
                );
              })}
            </ul>
            {personalPlan.next ? (
              <div className="mt-5 flex flex-wrap gap-3">
                <Link
                  href={`/paths/${personalPlan.goal.pathId}/lessons/${personalPlan.next.id}`}
                  className="btn-filled"
                >
                  تابع: {personalPlan.next.title}
                </Link>
              </div>
            ) : null}
          </section>
        ) : personalPlan ? (
          <section aria-labelledby="plan-status-title" className="card-filled flex flex-wrap items-center justify-between gap-4 p-6">
            <div>
              <p className="text-label text-primary">خطتك الشخصية</p>
              <h2 id="plan-status-title" className="font-display text-title mt-1 text-on-surface">
                {personalPlan.goal.pathTitle}
              </h2>
              <p className="mt-1 text-sm text-on-surface-variant">
                {personalPlan.plan
                  ? 'أنجزت كل دروس خطتك الحالية. يمكنك تحديثها أو اختيار مسار جديد.'
                  : 'هدفك محفوظ — افتح صفحة الخطة لبناء جدولك الأسبوعي.'}
              </p>
            </div>
            <Link href="/plan" className="btn-filled shrink-0">
              افتح خطتي الكاملة
            </Link>
          </section>
        ) : (
          <section aria-labelledby="start-plan-title" className="card-filled flex flex-wrap items-center justify-between gap-4 p-6">
            <div>
              <p className="text-label text-secondary-strong">خطة اليوم</p>
              <h2 id="start-plan-title" className="font-display text-title mt-1 text-on-surface">
                لم تبنِ خطتك الشخصية بعد
              </h2>
              <p className="mt-1 text-sm text-on-surface-variant">
                أخبرنا بما يشغفك ووقتك اليومي لنرتّب لك دروسك ونقيس مستواك باختبار تشخيصي قصير.
              </p>
            </div>
            <Link href="/start" className="btn-filled shrink-0">
              ابدأ خطتك الشخصية
            </Link>
          </section>
        )}

        <section aria-label="ملخص تقدمك" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile value={String(totals.pathsStarted)} label="مسارات بدأتها" />
          <StatTile
            value={`${totals.lessonsCompleted}`}
            label="دروس أكملتها"
            hint={totals.lessonsSkipped > 0 ? `وتخطّيت ${totals.lessonsSkipped} بعد التشخيص` : `من ${totals.lessonsTotal}`}
          />
          <StatTile
            value={totals.quizAveragePercent === null ? '—' : `${totals.quizAveragePercent}%`}
            label="متوسط الاختبارات"
            hint={totals.quizAveragePercent === null ? 'لم تُجرِ اختبارًا بعد' : undefined}
          />
          <StatTile value={`${totals.lessonsTotal}`} label="دروس متاحة" />
        </section>

        {resume && resume.progress.nextLesson ? (
          <section aria-labelledby="resume-title" className="card-filled flex flex-wrap items-center justify-between gap-6 p-6">
            <ProgressRing percent={resume.progress.percent} label={`تقدمك في ${resume.path.title}`} size={88} />
            <div className="min-w-0 flex-1">
              <p className="text-label text-primary">تابع من حيث توقفت</p>
              <h2 id="resume-title" className="font-display text-title mt-1 text-on-surface">
                {resume.progress.nextLesson.title}
              </h2>
              <p className="mt-1 text-sm text-on-surface-variant">{resume.path.title}</p>
            </div>
            <Link href={`/paths/${resume.path.id}/lessons/${resume.progress.nextLesson.id}`} className="btn-filled">
              تابع الدرس
            </Link>
          </section>
        ) : null}

        {dash.attention.length > 0 ? (
          <section aria-labelledby="attention-title">
            <h2 id="attention-title" className="font-display text-headline text-on-surface">
              يحتاج انتباهك
            </h2>
            <ul className="mt-5 grid gap-4 md:grid-cols-2">
              {dash.attention.map(({ path, advice }) => (
                <li key={path.id} className="card-outlined border-s-4 border-s-highlighter p-5">
                  <span className="chip chip-ai">{actionLabels[advice!.decision.action]}</span>
                  <p className="font-display text-title mt-3 text-on-surface">{advice!.lessonTitle}</p>
                  <p className="mt-1 text-sm text-on-surface-variant">{path.title}</p>
                  <p className="mt-3 text-on-surface">
                    <span className="font-semibold">لماذا؟ </span>
                    {advice!.decision.reason}
                  </p>
                  <Link
                    href={`/paths/${path.id}/lessons/${advice!.decision.lessonId}`}
                    className="btn-outlined btn-sm mt-4"
                  >
                    افتح الدرس
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="paths-title">
          <h2 id="paths-title" className="font-display text-headline text-on-surface">
            مساراتك
          </h2>
          {dash.paths.length === 0 ? (
            <div className="mt-5">
              <EmptyState title="لا مسارات بعد" body="ابدأ بمسار من الدليل." />
            </div>
          ) : (
            <ul className="mt-5 grid gap-4 md:grid-cols-2">
              {dash.paths.map(({ path, progress }) => {
                const started = progress.completedCount + progress.skippedCount > 0;
                return (
                  <li key={path.id} className="card-outlined p-5">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/paths/${path.id}`} className="font-display text-title text-on-surface hover:text-primary">
                        {path.title}
                      </Link>
                      <span className={started ? 'chip chip-primary' : 'chip'}>{started ? 'جارٍ' : 'لم تبدأ'}</span>
                    </div>
                    <p className="mt-3 text-sm text-on-surface-variant">
                      أكملت {progress.completedCount} من {progress.totalCount}
                    </p>
                    <div className="mt-2">
                      <ProgressBar percent={progress.percent} label={`تقدمك في ${path.title}`} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
