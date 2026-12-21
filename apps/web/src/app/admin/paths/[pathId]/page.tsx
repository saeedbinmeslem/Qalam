/**
 * @file page.tsx
 * @description محرر المسار: بياناته ومفاهيمه، وتحت كل مفهوم كورساته، وفي كل كورس وحداته ودروسه.
 * الهيكل: مسار ← مفهوم ← كورس ← وحدة ← درس (الدرس لا يُنسب لمفهوم بمفرده، بل يتبع كورسًا يتبع مفهومًا).
 */
import { SaveButton } from '../../../../components/save-button';
import { BackLink } from '../../../../components/back-link';
import { createPathId } from '@qalam/domain';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  Card,
  ErrorBanner,
  Field,
  dangerButton,
  ghostButton,
  inputClass,
  primaryButton,
} from '../../../../components/admin-ui';
import {
  ContainerStatusChip,
  getApprovalState,
  unpublishCourseMessage,
} from '../../../../components/admin-approval';
import { ApproveDialog } from '../../../../components/approve-dialog';
import { ConfirmSubmit } from '../../../../components/confirm-submit';
import { formatDuration } from '../../../../components/format';
import { ImportSourceCard } from '../../../../components/import-source-card';
import { getAdminContainer } from '../../../../composition/admin';
import { CoverArt, courseCoverUrl } from '../../../../components/cover-art';
import { CoverField } from '../../../../components/cover-field';
import {
  addCourseAction,
  approveLessonsAction,
  approveQuizzesAction,
  deletePathAction,
  publishCourseAction,
  publishPathAction,
  updatePathAction,
} from '../../actions';

/** إجراءات هذه الصفحة (الاستيراد والإكمال الخلفي) تعمل تحت هذه المهلة */
export const maxDuration = 300;

export default async function AdminPathPage({
  params,
  searchParams,
}: {
  params: Promise<{ pathId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { pathId } = await params;
  const { error } = await searchParams;
  const admin = await getAdminContainer();

  const result = await admin.getPath.execute({ pathId: createPathId(pathId) }).catch(() => null);
  if (!result) notFound();
  const { path } = result;
  const concepts = await admin.listConcepts.execute({ actor: admin.actor, pathId: path.id });
  const conceptOptions = concepts.map((c) => ({ id: c.id as string, name: c.name }));
  const draftQuizEntries = await Promise.all(
    path.courses.map(async (course) => {
      const counts = await admin.countDraftQuestions.execute({
        actor: admin.actor,
        pathId: path.id,
        courseId: course.id,
      });
      return [course.id as string, Object.values(counts).reduce((sum, n) => sum + n, 0)] as const;
    }),
  );
  const draftQuizzesByCourse = new Map<string, number>(draftQuizEntries);

  return (
    <>
      <ErrorBanner message={error} />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <BackLink href="/admin">كل المسارات</BackLink>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-headline text-on-surface">{path.title}</h1>
            <span className={path.isPublished ? 'chip chip-primary' : 'chip chip-warn'}>
              {path.isPublished ? 'معتمد على المنصة ✓' : 'مسودة (غير معتمد)'}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <form action={publishPathAction}>
            <input type="hidden" name="pathId" value={path.id} />
            <input type="hidden" name="publish" value={path.isPublished ? 'false' : 'true'} />
            <input type="hidden" name="returnTo" value={`/admin/paths/${path.id}`} />
            <button type="submit" className={path.isPublished ? ghostButton : primaryButton}>
              {path.isPublished ? 'سحب اعتماد المسار' : 'اعتماد المسار للمنصة'}
            </button>
          </form>
          <Link href={`/admin/concepts?path=${path.id}`} className={ghostButton}>
            مفاهيم المسار
          </Link>
          <Link href={`/paths/${path.id}`} className={ghostButton}>
            عرض كما يراه المتعلم
          </Link>
        </div>
      </div>

      <Card title="بيانات المسار">
        <form action={updatePathAction} className="grid gap-4 md:grid-cols-2">
          <input type="hidden" name="pathId" value={path.id} />
          <Field label="عنوان المسار" name="title" defaultValue={path.title} required />
          <Field label="المجال" name="subject" defaultValue={path.subject} required />
          <div className="md:col-span-2">
            <Field label="الهدف التعليمي" name="targetGoal" defaultValue={path.targetGoal} required />
          </div>
          <div className="md:col-span-2">
            <Field label="وصف المسار" name="description" defaultValue={path.description} rows={3} />
          </div>
          <div className="md:col-span-2">
            <CoverField seed={path.id} target={{ pathId: path.id }} title={path.title} defaultValue={path.coverUrl} />
          </div>
          <div>
            <SaveButton className={primaryButton}>
              حفظ بيانات المسار
            </SaveButton>
          </div>
        </form>
      </Card>

      <ImportSourceCard pathId={path.id} concepts={conceptOptions} />

      <h2 className="mb-4 mt-12 font-display text-xl font-bold text-on-surface">المفاهيم والكورسات</h2>
      {concepts.length === 0 ? (
        <p className="text-on-surface-variant">
          لا مفاهيم في هذا المسار بعد. استورد قائمة (ينشئ النموذج المفهوم) أو{' '}
          <Link href={`/admin/concepts?path=${path.id}`} className="underline">
            أضف مفهومًا
          </Link>
          .
        </p>
      ) : null}
      <div className="space-y-8">
        {concepts.map((concept) => {
          const courses = path.courses.filter((c) => c.conceptId === concept.id);
          return (
            <section key={concept.id} aria-labelledby={`concept-${concept.id}`}>
              <h3 id={`concept-${concept.id}`} className="font-display text-lg font-bold text-on-surface">
                المفهوم: {concept.name}
              </h3>
              {concept.description ? <p className="mb-3 text-sm text-on-surface-variant">{concept.description}</p> : null}
              <div className="space-y-4">
                {courses.length === 0 ? <p className="text-sm text-on-surface-variant">لا كورسات في هذا المفهوم بعد.</p> : null}
                {courses.map((course) => {
                  const state = getApprovalState(course);
                  const pendingQuizzes = draftQuizzesByCourse.get(course.id) ?? 0;
                  const back = `/admin/paths/${path.id}`;
                  return (
                    <article
                      key={course.id}
                      className="card-outlined flex flex-col overflow-hidden transition hover:border-outline sm:flex-row"
                    >
                      <Link href={`/admin/paths/${path.id}/courses/${course.id}`} className="flex min-w-0 flex-1 gap-4">
                        <CoverArt
                          seed={path.id}
                          title={course.title}
                          imageUrl={courseCoverUrl(course)}
                          className="hidden w-40 shrink-0 sm:block"
                        />
                        <div className="min-w-0 flex-1 p-5">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-display text-lg font-bold text-on-surface">
                              {course.orderIndex}. {course.title}
                            </h4>
                            <ContainerStatusChip entity={course} />
                          </div>
                          <p className="mt-1 text-xs text-on-surface-variant">
                            {course.modules.length} وحدة · {course.lessonsCount} درس · {formatDuration(course.totalDurationSeconds)}
                            {state.pending > 0 ? ` · ${state.pending} بانتظار الاعتماد` : course.lessonsCount > 0 ? ' · كل الدروس معتمدة' : ''}
                          </p>
                          {course.description ? <p className="mt-2 text-sm text-on-surface-variant">{course.description}</p> : null}
                        </div>
                      </Link>
                      <div className="flex flex-wrap items-center gap-2 border-t border-outline-variant p-4 sm:shrink-0 sm:flex-col sm:items-end sm:justify-center sm:border-s sm:border-t-0">
                        {!state.fullyApproved ? (
                          <ApproveDialog
                            action={approveLessonsAction}
                            fields={{ pathId: path.id, courseId: course.id, returnTo: back }}
                            mode="lessons"
                            scope="الكورس"
                            triggerLabel="اعتماد الكورس"
                            pathTitle={path.title}
                            modulesCount={course.modules.length}
                            totalLessons={course.lessonsCount}
                            pendingLessons={state.pending}
                            pendingQuizzes={pendingQuizzes}
                            className={primaryButton}
                          />
                        ) : null}
                        {course.isPublished ? (
                          <form action={publishCourseAction}>
                            <input type="hidden" name="pathId" value={path.id} />
                            <input type="hidden" name="courseId" value={course.id} />
                            <input type="hidden" name="publish" value="false" />
                            <input type="hidden" name="returnTo" value={back} />
                            <ConfirmSubmit message={unpublishCourseMessage(course)} className={ghostButton}>
                              سحب الاعتماد
                            </ConfirmSubmit>
                          </form>
                        ) : null}
                        {state.fullyApproved && pendingQuizzes > 0 ? (
                          <ApproveDialog
                            action={approveQuizzesAction}
                            fields={{ pathId: path.id, courseId: course.id, returnTo: back }}
                            mode="quizzes"
                            scope="الكورس"
                            pendingLessons={0}
                            pendingQuizzes={pendingQuizzes}
                            className={ghostButton}
                          />
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}

        {conceptOptions.length > 0 ? (
          <Card title="كورس جديد (يدويًا)">
            <form action={addCourseAction} className="grid gap-4 md:grid-cols-2">
              <input type="hidden" name="pathId" value={path.id} />
              <Field label="عنوان الكورس" name="title" required />
              <label className="block">
                <span className="block text-sm font-medium text-on-surface">المفهوم</span>
                <select name="conceptId" required className={inputClass}>
                  {conceptOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="md:col-span-2">
                <Field label="وصف الكورس" name="description" />
              </div>
              <div>
                <button type="submit" className={primaryButton}>
                  إضافة الكورس
                </button>
              </div>
            </form>
          </Card>
        ) : null}
      </div>

      <div className="mt-12 border-t border-outline-variant pt-6">
        <form action={deletePathAction}>
          <input type="hidden" name="pathId" value={path.id} />
          <ConfirmSubmit
            message={`حذف المسار «${path.title}» نهائيًا مع كل مفاهيمه وكورساته ودروسه؟`}
            className={dangerButton}
          >
            حذف المسار نهائيًا
          </ConfirmSubmit>
        </form>
      </div>
    </>
  );
}
