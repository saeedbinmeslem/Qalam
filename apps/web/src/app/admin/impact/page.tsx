/**
 * @file page.tsx
 * @description لوحة قياس الأثر للمدير فقط (PRD-16 / SPEC §10): مقارنة مجموعتي قلم والضابطة،
 * الفصل بين المكتمل والمتخطى تشخيصيًا، توزيع قرارات الوكيل، وتصدير CSV مجهّل الهوية.
 */
import Link from 'next/link';
import { AdminPageHeader, Card, ErrorBanner, inputClass, primaryButton } from '../../../components/admin-ui';
import { StatTile } from '../../../components/ui';
import { getAdminContainer } from '../../../composition/admin';
import { saveStudyParticipantAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'قياس الأثر — لوحة التحكم' };

const cohortLabels = {
  qalam: 'مجموعة قلم',
  control: 'المجموعة الضابطة (يوتيوب وحده)',
  organic: 'متعلمون عامون',
} as const;

const actionLabels = {
  proceed: 'تقدّم',
  retake_quiz: 'إعادة اختبار',
  review_lesson: 'مراجعة الدرس',
  alternative_lesson: 'درس بديل',
  spaced_review: 'مراجعة متباعدة',
} as const;

const fmtPct = (v: number | null) => (v === null ? '—' : `${v}%`);
const fmtNum = (v: number | null) => (v === null ? '—' : String(v));

export default async function AdminImpactPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { error, saved } = await searchParams;
  const admin = await getAdminContainer();
  const { report, participants } = await admin.getImpactReport.execute({ actor: admin.actor });

  return (
    <>
      <ErrorBanner message={error} />
      {saved === '1' ? (
        <p role="status" className="mb-6 rounded-md bg-secondary-container p-4 text-sm text-on-secondary-container">
          تم حفظ بيانات المشارك في الدراسة بنجاح.
        </p>
      ) : null}

      <AdminPageHeader
        title="قياس الأثر"
        description="تقرير تجريبي مبني على الأحداث المسجّلة فعليًا، مع فصل الدروس المكتملة عن المتخطاة تشخيصيًا."
        actions={
          <Link href="/api/admin/impact-export" className="btn-tonal">
            تصدير CSV مجهّل الهوية
          </Link>
        }
      />

      <p
        role="note"
        className={`mb-8 rounded-md border p-4 text-sm ${
          report.smallSampleWarning
            ? 'border-outline-variant border-s-4 border-s-highlighter bg-tertiary-container text-on-tertiary-container'
            : 'border-outline-variant border-s-4 border-s-secondary bg-surface-container-low text-on-surface'
        }`}
      >
        {report.sampleNote}
      </p>

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatTile value={String(report.totalLearners)} label="متعلمون نشطون" />
        <StatTile
          value={fmtPct(report.overallAvgCompletionPercent)}
          label="متوسط إكمال المسار"
          hint={
            report.overallMedianCompletionPercent !== null
              ? `الوسيط: ${report.overallMedianCompletionPercent}% (دون المتخطى)`
              : 'مكتمل فعليًا فقط'
          }
        />
        <StatTile
          value={fmtPct(report.reviewFollowup.improvementRatePercent)}
          label="تحسّن بعد المراجعة"
          hint={`${report.reviewFollowup.learnersImprovedAfterIntervention} من ${report.reviewFollowup.learnersWithIntervention} متعلمين`}
        />
        <StatTile
          value={`${report.estimatedMinutesSavedByDiagnostic} د`}
          label="وقت موفَّر بالتشخيصي"
          hint={`${report.totalSkippedLessons} دروس متخطاة`}
        />
        <StatTile
          value={report.avgSatisfactionRating === null ? '—' : `${report.avgSatisfactionRating} / 5`}
          label="متوسط رضا المتعلم"
          hint={`${report.satisfactionCount} تقييمات`}
        />
      </div>

      <div className="space-y-8">
        <Card title="مقارنة المجموعات (قلم vs قوائم يوتيوب)">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-start text-sm">
              <thead>
                <tr className="border-b border-outline-variant text-on-surface-variant">
                  <th className="py-3 pe-4 text-start font-medium">المجموعة</th>
                  <th className="py-3 px-3 text-start font-medium">المشاركون</th>
                  <th className="py-3 px-3 text-start font-medium">متوسط الإكمال</th>
                  <th className="py-3 px-3 text-start font-medium">الوسيط</th>
                  <th className="py-3 px-3 text-start font-medium">قبلي</th>
                  <th className="py-3 px-3 text-start font-medium">بعدي</th>
                  <th className="py-3 px-3 text-start font-medium">الفارق</th>
                  <th className="py-3 ps-3 text-start font-medium">الرضا</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {report.cohorts.map((cohort) => (
                  <tr key={cohort.cohort}>
                    <td className="py-3 pe-4 font-medium text-on-surface">{cohortLabels[cohort.cohort]}</td>
                    <td className="tabular py-3 px-3">{cohort.participantCount}</td>
                    <td className="tabular py-3 px-3">{fmtPct(cohort.avgCompletionPercent)}</td>
                    <td className="tabular py-3 px-3">{fmtPct(cohort.medianCompletionPercent)}</td>
                    <td className="tabular py-3 px-3">{fmtNum(cohort.avgPreTestScore)}</td>
                    <td className="tabular py-3 px-3">{fmtNum(cohort.avgPostTestScore)}</td>
                    <td className="tabular py-3 px-3 font-semibold text-primary">
                      {cohort.avgScoreGain === null
                        ? '—'
                        : `${cohort.avgScoreGain >= 0 ? '+' : ''}${cohort.avgScoreGain}`}
                    </td>
                    <td className="tabular py-3 ps-3">
                      {cohort.avgSatisfaction === null ? '—' : `${cohort.avgSatisfaction} / 5`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-xs text-on-surface-variant">
            متوسط أول محاولة اختبار قصير: {fmtPct(report.quizFirstAttemptAvg)} · آخر محاولة:{' '}
            {fmtPct(report.quizLatestAttemptAvg)} · إجمالي الدروس المكتملة فعليًا:{' '}
            {report.totalCompletedLessons}
          </p>
        </Card>

        <Card title="توزيع قرارات وكيل التعلّم">
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {(Object.keys(actionLabels) as Array<keyof typeof actionLabels>).map((action) => (
              <div key={action} className="rounded-md border border-outline-variant bg-surface-container-low p-4">
                <dt className="text-xs text-on-surface-variant">{actionLabels[action]}</dt>
                <dd className="tabular mt-1 font-display text-2xl font-bold text-primary">
                  {report.agentDecisionCounts[action]}
                </dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card title="إضافة أو تحديث مشارك في الدراسة">
          <form action={saveStudyParticipantAction} className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className="block text-label text-on-surface">
                معرّف المستخدم (User ID) <span className="text-error">*</span>
              </span>
              <input name="userId" required dir="ltr" placeholder="uuid" className={inputClass} />
            </label>
            <label className="block">
              <span className="block text-label text-on-surface">المجموعة</span>
              <select name="cohort" defaultValue="qalam" className={inputClass}>
                <option value="qalam">مجموعة قلم</option>
                <option value="control">المجموعة الضابطة (يوتيوب وحده)</option>
                <option value="organic">متعلم عام</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-label text-on-surface">الاختبار القبلي (0–100)</span>
              <input name="preTestScore" type="number" min={0} max={100} step={0.5} className={inputClass} />
            </label>
            <label className="block">
              <span className="block text-label text-on-surface">الاختبار البعدي (0–100)</span>
              <input name="postTestScore" type="number" min={0} max={100} step={0.5} className={inputClass} />
            </label>
            <label className="block">
              <span className="block text-label text-on-surface">رضا المتعلم (1–5)</span>
              <input name="satisfactionRating" type="number" min={1} max={5} step={1} className={inputClass} />
            </label>
            <label className="block">
              <span className="block text-label text-on-surface">ملاحظات داخلية (لا تُصدَّر في CSV)</span>
              <input name="notes" maxLength={500} className={inputClass} />
            </label>
            <div className="md:col-span-2">
              <button type="submit" className={primaryButton}>
                حفظ بيانات المشارك
              </button>
            </div>
          </form>

          {participants.length > 0 ? (
            <div className="mt-6 border-t border-outline-variant pt-4">
              <p className="mb-2 text-xs text-on-surface-variant">
                المشاركون المسجّلون ({participants.length}) — تُعرض أول 8 خانات فقط من المعرّف:
              </p>
              <ul className="divide-y divide-outline-variant text-sm">
                {participants.map((p) => (
                  <li key={p.userId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span dir="ltr" className="font-mono text-xs text-on-surface-variant">
                      {p.userId.slice(0, 8)}…
                    </span>
                    <span className="chip">{cohortLabels[p.cohort]}</span>
                    <span className="tabular text-xs text-on-surface-variant">
                      قبلي: {fmtNum(p.preTestScore)} · بعدي: {fmtNum(p.postTestScore)} · رضا:{' '}
                      {fmtNum(p.satisfactionRating)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      </div>
    </>
  );
}
