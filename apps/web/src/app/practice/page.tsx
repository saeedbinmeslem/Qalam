/**
 * @file page.tsx
 * @description التمارين العملية (PRD-15 — Python & C++): تعرض التمارين المعتمدة الفعلية
 * مع حالة محرّك التقييم المعزول (`services/evaluator`) بصدق دون تنفيذ كود داخل خادم Next.js.
 */
import Link from 'next/link';
import type { ExerciseLanguage } from '@qalam/domain';
import { PRACTICE_TABS, SectionTabs } from '../../components/section-tabs';
import { EmptyState, PageHeader, pageWidth } from '../../components/ui';
import { getContainer } from '../../composition/container';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'التمارين العملية — قلم' };

export default async function PracticePage({
  searchParams,
}: {
  searchParams: Promise<{ lang?: string }>;
}) {
  const { lang } = await searchParams;
  const language = lang === 'python' || lang === 'cpp' ? (lang as ExerciseLanguage) : undefined;
  const { listExercises, evaluatorConfigured } = await getContainer();
  const exercises = await listExercises.execute(language ? { language } : {});

  return (
    <>
      <PageHeader
        eyebrow="تدرّب"
        title="التمارين العملية"
        description="اكتب كود Python أو C++ حقيقيًا، يُشغَّل داخل محرّك معزول بحدود صارمة ويصنّف الخطأ لوكيل التعلّم."
        crumbs={[{ label: 'الرئيسية', href: '/' }, { label: 'التمارين العملية' }]}
      />
      <SectionTabs tabs={PRACTICE_TABS} activeHref="/practice" label="أقسام التدريب" />

      <div className={`${pageWidth} space-y-8 pt-8`}>
        {!evaluatorConfigured ? (
          <p
            role="note"
            className="rounded-md border border-outline-variant border-s-4 border-s-highlighter bg-tertiary-container p-4 text-sm text-on-tertiary-container"
          >
            تنبيه شفافية: خدمة التقييم المعزولة (`services/evaluator` عبر Docker) غير مرتبطة حاليًا
            (`EVALUATOR_URL` غير مضبوط). التمارين جاهزة للتصفّح وكتابة الحل في محرر Monaco، وبمجرد تشغيل
            الخدمة يعمل التصحيح الفوري مباشرة.
          </p>
        ) : (
          <p className="chip chip-primary">محرّك التقييم المعزول متصل (Python · C++)</p>
        )}

        <div className="flex flex-wrap gap-2" aria-label="تصفية باللغة">
          <Link href="/practice" className={!language ? 'chip chip-primary' : 'chip'}>
            الكل
          </Link>
          <Link href="/practice?lang=python" className={language === 'python' ? 'chip chip-primary' : 'chip'}>
            Python
          </Link>
          <Link href="/practice?lang=cpp" className={language === 'cpp' ? 'chip chip-primary' : 'chip'}>
            C++
          </Link>
        </div>

        {exercises.length === 0 ? (
          <EmptyState
            title="لا توجد تمارين معتمدة مطابقة بعد"
            body="يمكن لصاحب المنصة إضافة التمارين واعتمادها من لوحة التحكم."
            action={
              <Link href="/practice" className="btn-tonal">
                عرض كل التمارين
              </Link>
            }
          />
        ) : (
          <ul className="grid gap-5 md:grid-cols-2">
            {exercises.map((ex) => (
              <li key={ex.id} className="card-outlined flex flex-col gap-3 p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="chip chip-primary">
                    {ex.language === 'cpp' ? 'C++20' : 'Python 3.12'}
                  </span>
                  <span className="text-xs text-on-surface-variant">
                    {ex.totalTestCount} حالات اختبار
                  </span>
                </div>
                <h2 className="font-display text-title text-on-surface">{ex.title}</h2>
                <p className="line-clamp-2 text-sm text-on-surface-variant">{ex.prompt}</p>
                <div className="mt-auto pt-2">
                  <Link href={`/practice/${ex.id}`} className="btn-filled btn-sm">
                    ابدأ الحل
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
