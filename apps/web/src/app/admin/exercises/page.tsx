/**
 * @file page.tsx
 * @description إدارة التمارين العملية (Python & C++) للمدير فقط مع اعتماد بشري قبل الظهور للمتعلم (PRD-15).
 */
import { AdminPageHeader, Card, ErrorBanner, dangerButton, ghostButton, inputClass, primaryButton } from '../../../components/admin-ui';
import { getAdminContainer } from '../../../composition/admin';
import { deleteExerciseAction, saveExerciseAction, setExerciseStatusAction } from './actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'التمارين العملية — لوحة التحكم' };

export default async function AdminExercisesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const { error, saved } = await searchParams;
  const admin = await getAdminContainer();
  const exercises = await admin.listExercises.execute({ actor: admin.actor });

  return (
    <>
      <ErrorBanner message={error} />
      {saved === '1' ? (
        <p role="status" className="mb-6 rounded-md bg-secondary-container p-4 text-sm text-on-secondary-container">
          تم حفظ التمرين كمسودة — راجعه ثم اضغط «اعتماد» لإظهاره للمتعلمين.
        </p>
      ) : null}

      <AdminPageHeader
        title="التمارين العملية (Python · C++)"
        description="أضف تمارين برمجية مرتبطة بدروسك ومفاهيمك. لا يظهر أي تمرين للمتعلم قبل الاعتماد البشري."
      />

      <div className="space-y-8">
        <Card title={`التمارين المسجّلة (${exercises.length})`}>
          {exercises.length === 0 ? (
            <p className="text-sm text-on-surface-variant">لا توجد تمارين بعد.</p>
          ) : (
            <ul className="divide-y divide-outline-variant">
              {exercises.map((ex) => (
                <li key={ex.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-semibold text-on-surface">{ex.title}</span>
                      <span className="chip">{ex.language === 'cpp' ? 'C++' : 'Python'}</span>
                      <span className={ex.status === 'approved' ? 'chip chip-primary' : 'chip chip-warn'}>
                        {ex.status === 'approved' ? 'معتمد ✓' : 'مسودة'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-on-surface-variant">
                      المسار: {ex.pathId} · الدرس: {ex.lessonId} · المفهوم: {ex.conceptId} · الاختبارات:{' '}
                      {ex.testCases.length}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <form action={setExerciseStatusAction}>
                      <input type="hidden" name="exerciseId" value={ex.id} />
                      <input type="hidden" name="approved" value={ex.status === 'approved' ? 'false' : 'true'} />
                      <button type="submit" className={ex.status === 'approved' ? ghostButton : primaryButton}>
                        {ex.status === 'approved' ? 'إرجاع لمسودة' : 'اعتماد'}
                      </button>
                    </form>
                    <form action={deleteExerciseAction}>
                      <input type="hidden" name="exerciseId" value={ex.id} />
                      <button type="submit" className={dangerButton}>
                        حذف
                      </button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="إضافة تمرين عملي جديد">
          <form action={saveExerciseAction} className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className="block text-label text-on-surface">العنوان *</span>
              <input name="title" required className={inputClass} />
            </label>
            <label className="block">
              <span className="block text-label text-on-surface">اللغة *</span>
              <select name="language" defaultValue="python" className={inputClass}>
                <option value="python">Python 3.12</option>
                <option value="cpp">C++20</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-label text-on-surface">معرّف المسار (pathId) *</span>
              <input name="pathId" required dir="ltr" className={inputClass} />
            </label>
            <label className="block">
              <span className="block text-label text-on-surface">معرّف الدرس (lessonId) *</span>
              <input name="lessonId" required dir="ltr" className={inputClass} />
            </label>
            <label className="block md:col-span-2">
              <span className="block text-label text-on-surface">معرّف المفهوم (conceptId) *</span>
              <input name="conceptId" required dir="ltr" className={inputClass} />
            </label>
            <label className="block md:col-span-2">
              <span className="block text-label text-on-surface">وصف التمرين *</span>
              <textarea name="prompt" rows={3} required className={inputClass} />
            </label>
            <label className="block md:col-span-2">
              <span className="block text-label text-on-surface">كود البداية (Starter Code)</span>
              <textarea name="starterCode" rows={4} dir="ltr" className={`${inputClass} font-mono text-xs`} />
            </label>
            <label className="block">
              <span className="block text-label text-on-surface">مدخل حالة الاختبار الأولى</span>
              <textarea name="sampleInput" rows={2} dir="ltr" className={`${inputClass} font-mono text-xs`} />
            </label>
            <label className="block">
              <span className="block text-label text-on-surface">المخرج المتوقع *</span>
              <textarea name="sampleOutput" rows={2} required dir="ltr" className={`${inputClass} font-mono text-xs`} />
            </label>
            <div className="md:col-span-2">
              <button type="submit" className={primaryButton}>
                حفظ التمرين كمسودة
              </button>
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
