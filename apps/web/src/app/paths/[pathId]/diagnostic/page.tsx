/**
 * @file page.tsx
 * @description الاختبار التشخيصي: بلا `attempt` يعرض الأسئلة خطوة بخطوة (عبر DiagnosticRunner)،
 * ومعه يعرض نتيجة المحاولة المحفوظة في الخادم والوقت الموفَّر والدروس المتخطاة بأسبابها (بلا إجابات في الرابط).
 * الأسئلة معتمدة فقط.
 */
import Link from 'next/link';
import { BackLink } from '../../../../components/back-link';
import { DiagnosticRunner } from '../../../../components/diagnostic-runner';
import { formatApproxMinutes, skippedLessonsSummary } from '../../../../components/format';
import { MIN_DIAGNOSTIC_QUESTIONS } from '@qalam/domain';
import { notFound, redirect } from 'next/navigation';
import { getAuth } from '../../../../composition/auth';
import { getContainer } from '../../../../composition/container';
import { submitDiagnosticAction } from './actions';

export const dynamic = 'force-dynamic';
// الصياغة بالذكاء الاصطناعي تجري بعد الاستجابة (after) وقد تستغرق دقيقة على Gemini المجاني
export const maxDuration = 60;

export default async function DiagnosticPage({
  params,
  searchParams,
}: {
  params: Promise<{ pathId: string }>;
  searchParams: Promise<{ attempt?: string }>;
}) {
  const { pathId } = await params;
  const { attempt } = await searchParams;
  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/paths/${pathId}/diagnostic`)}`);

  const { getDiagnostic, getDiagnosticAttemptResult } = await getContainer();
  const questions = await getDiagnostic.execute({ pathId }).catch(() => null);
  if (!questions) notFound();
  const back = `/paths/${pathId}`;

  if (attempt) {
    const outcome = await getDiagnosticAttemptResult.execute({ userId: user.id, pathId, attemptId: attempt });
    if (!outcome) {
      return (
        <div className="mx-auto max-w-2xl px-5 md:px-8 py-16">
          <h1 className="font-display text-headline text-on-surface">نتيجة الاختبار التشخيصي</h1>
          <p className="mt-3 text-on-surface-variant">لم يُعثر على هذه المحاولة أو لا تملك صلاحية عرضها.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={`/paths/${pathId}/diagnostic`} className="btn-filled">
              العودة إلى الاختبار التشخيصي
            </Link>
            <Link href={back} className="btn-outlined">
              العودة إلى المسار
            </Link>
          </div>
        </div>
      );
    }
    const { result, skippedLessons, savedMinutes } = outcome;
    return (
      <div className="mx-auto max-w-2xl px-5 md:px-8 py-12">
        <h1 className="font-display text-display text-on-surface">نتيجة الاختبار التشخيصي</h1>
        <p role="status" className="mt-3 text-xl text-on-surface">
          أجبتَ صحيحًا على {result.correct} من {result.total} ({result.percent}%)
        </p>

        {skippedLessons.length > 0 && savedMinutes > 0 ? (
          <div className="card-filled mt-6 border border-outline-variant border-s-4 border-s-highlighter p-5">
            <span className="chip chip-mastery">وقت موفَّر</span>
            <p className="mt-2.5 font-display text-lg font-bold leading-snug text-on-surface sm:text-xl">
              وفّرتَ على نفسك نحو{' '}
              <span className="tabular text-tertiary">{formatApproxMinutes(savedMinutes)}</span>{' '}
              <span className="font-normal text-on-surface-variant">
                ({skippedLessonsSummary(skippedLessons.length)})
              </span>
            </p>
            <p className="mt-1.5 text-xs text-on-surface-variant">
              تقدير يشمل مشاهدة كل درس مع التوقف والمراجعة والاختبار القصير.
            </p>
          </div>
        ) : null}

        <section className="mt-8" aria-labelledby="plan-title">
          <h2 id="plan-title" className="font-display text-xl font-semibold text-on-surface">
            ما قررناه لخطتك
          </h2>
          {skippedLessons.length === 0 ? (
            <p className="mt-2 text-on-surface-variant">لم نجد ما يكفي من الأدلة لتخطي أي درس، فستبدأ من الدرس الأول. هذا طبيعي.</p>
          ) : (
            <>
              <p className="mt-2 text-on-surface-variant">تخطّينا هذه الدروس لأنك أثبتّ إتقان مفاهيمها، وهذه الأسباب:</p>
              <ul className="mt-3 space-y-3">
                {skippedLessons.map((s) => (
                  <li key={s.lessonId} className="card-outlined p-4">
                    <p className="font-medium text-on-surface">{s.title}</p>
                    <p className="mt-1 text-sm text-on-surface-variant">{s.reason}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/plan" className="btn-filled">
            شاهد خطتي اليومية والأسبوعية
          </Link>
          <Link href={back} className="btn-outlined">
            متابعة المسار
          </Link>
        </div>
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-5 md:px-8 py-16">
        <p className="text-on-surface-variant">لا يوجد اختبار تشخيصي لهذا المسار بعد. ابدأ من الدرس الأول.</p>
        <div className="mt-4"><BackLink href={back}>العودة إلى المسار</BackLink></div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-5 md:px-8 py-12">
      <BackLink href={back}>المسار</BackLink>
      <h1 className="mt-2 font-display text-display text-on-surface">الاختبار التشخيصي</h1>
      <p className="mt-2 text-on-surface-variant">
        عدد الأسئلة: {questions.length}. نقيس ما تعرفه الآن لنتخطى لك ما أتقنته. لا تخمّن: اضغط «لا أعرف — تخطَّ هذا السؤال»
        إن لم تكن متأكدًا، فالخطأ لا يضرّك، بل يعني فقط أن الدرس سيبقى في خطتك.
      </p>
      {questions.length < MIN_DIAGNOSTIC_QUESTIONS ? (
        <p className="mt-2 text-sm text-on-surface-variant">
          هذا الاختبار {questions.length} سؤالًا فقط لأن المنصة لم تعتمد بعد ما يكفي من أسئلة هذا المسار ({MIN_DIAGNOSTIC_QUESTIONS} هو المستهدف)، فنتيجته دليل أقل.
        </p>
      ) : (
        <p className="mt-2 text-sm text-on-surface-variant">الأسئلة موزعة على كورسات المسار كلها لنقيس فهمك الفعلي قبل كتابة خطتك.</p>
      )}
      <DiagnosticRunner pathId={pathId} questions={questions} action={submitDiagnosticAction} />
    </div>
  );
}
