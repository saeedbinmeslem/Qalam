/**
 * @file admin-course.tsx
 * @description مكوّنات إدارة الكورس في لوحة التحكم: الوحدة بدروسها، والكورس بوحداته.
 * تُعرض داخل صفحة الكورس؛ و`back` هو مسار العودة بعد كل إجراء (حتى يبقى المالك في صفحة الكورس).
 */
import { SaveButton } from './save-button';
import { formatTimecode, type Course, type LearningPath, type Module } from '@qalam/domain';
import Link from 'next/link';
import {
  addLessonAction,
  addModuleAction,
  approveLessonsAction,
  approveQuizzesAction,
  deleteCourseAction,
  deleteLessonAction,
  deleteModuleAction,
  moveCourseAction,
  moveLessonAction,
  moveModuleAction,
  publishCourseAction,
  publishLessonAction,
  publishModuleAction,
  updateCourseAction,
  updateModuleAction,
} from '../app/admin/actions';
import {
  ContainerStatusChip,
  LessonStatusChip,
  getApprovalState,
  unpublishCourseMessage,
  unpublishLessonMessage,
  unpublishModuleMessage,
} from './admin-approval';
import { Card, Field, ReviewBadge, dangerButton, ghostButton, inputClass, primaryButton } from './admin-ui';
import { ApproveDialog } from './approve-dialog';
import { ConfirmSubmit } from './confirm-submit';
import { LessonThumb, courseCoverUrl } from './cover-art';
import { CoverField } from './cover-field';
import { formatDuration } from './format';
import { LessonFields } from './lesson-fields';

/** زر نموذج صغير يحمل حقولًا مخفية ويستدعي إجراءً */
function MiniForm({
  action,
  fields,
  label,
  title,
  back,
  className = ghostButton,
}: {
  action: (data: FormData) => Promise<void>;
  fields: Record<string, string>;
  label: string;
  title?: string;
  back: string;
  className?: string;
}) {
  return (
    <form action={action}>
      {Object.entries({ ...fields, returnTo: back }).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" className={className} aria-label={title ?? label} title={title}>
        {label}
      </button>
    </form>
  );
}

/** وحدة بدروسها: ترتيب، مراجعة، اعتماد، حذف، إضافة درس، تعديل الوحدة */
function ModuleCard({
  path,
  module,
  back,
  draftQuizzes,
}: {
  path: LearningPath;
  module: Module;
  back: string;
  draftQuizzes: Record<string, number>;
}) {
  const state = getApprovalState(module);
  const pendingQuizzes = module.lessons.reduce((sum, l) => sum + (draftQuizzes[l.id] ?? 0), 0);
  return (
    <Card
      title={`${module.orderIndex}. ${module.title}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <ContainerStatusChip entity={module} />
          {!state.fullyApproved ? (
            <ApproveDialog
              action={approveLessonsAction}
              fields={{ pathId: path.id, moduleId: module.id, returnTo: back }}
              mode="lessons"
              scope="الوحدة"
              triggerLabel="اعتماد الوحدة"
              pathTitle={path.title}
              totalLessons={state.total}
              pendingLessons={state.pending}
              pendingQuizzes={pendingQuizzes}
              className={primaryButton}
            />
          ) : null}
          {module.isPublished ? (
            <form action={publishModuleAction}>
              <input type="hidden" name="pathId" value={path.id} />
              <input type="hidden" name="moduleId" value={module.id} />
              <input type="hidden" name="publish" value="false" />
              <input type="hidden" name="returnTo" value={back} />
              <ConfirmSubmit message={unpublishModuleMessage(module)} className={ghostButton}>
                سحب اعتماد الوحدة
              </ConfirmSubmit>
            </form>
          ) : null}
          {state.fullyApproved && pendingQuizzes > 0 ? (
            <ApproveDialog
              action={approveQuizzesAction}
              fields={{ pathId: path.id, moduleId: module.id, returnTo: back }}
              mode="quizzes"
              scope="الوحدة"
              pendingLessons={0}
              pendingQuizzes={pendingQuizzes}
              className={ghostButton}
            />
          ) : null}
          <MiniForm action={moveModuleAction} fields={{ pathId: path.id, moduleId: module.id, direction: 'up' }} label="▲" title="تقديم الوحدة" back={back} />
          <MiniForm action={moveModuleAction} fields={{ pathId: path.id, moduleId: module.id, direction: 'down' }} label="▼" title="تأخير الوحدة" back={back} />
        </div>
      }
    >
      {module.description ? <p className="-mt-2 mb-4 text-sm text-on-surface-variant">{module.description}</p> : null}

      {module.lessons.length === 0 ? (
        <p className="text-sm text-on-surface-variant">لا دروس في هذه الوحدة بعد.</p>
      ) : (
        <ul className="divide-y divide-rule card-outlined">
          {module.lessons.map((lesson, index) => (
            <li key={lesson.id} className="grid gap-3 p-3 md:grid-cols-[7rem_1fr_auto] md:items-center">
              <LessonThumb
                videoId={lesson.youtubeVideoId}
                seed={path.id}
                title={lesson.title}
                className="hidden aspect-video w-full rounded-sm md:block"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/admin/paths/${path.id}/lessons/${lesson.id}`} className="font-medium text-on-surface hover:underline">
                    {index + 1}. {lesson.title}
                  </Link>
                  <LessonStatusChip lesson={lesson} />
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-on-surface-variant">
                  <span dir="ltr">
                    {formatTimecode(lesson.segment.startSeconds)}–{formatTimecode(lesson.segment.endSeconds)}
                  </span>
                  <span>{formatDuration(lesson.segment.durationSeconds)}</span>
                  <span>{lesson.channelName}</span>
                  <ReviewBadge reviewed={lesson.reviewedByHuman} />
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <MiniForm action={moveLessonAction} fields={{ pathId: path.id, lessonId: lesson.id, direction: 'up' }} label="▲" title="تقديم الدرس" back={back} />
                <MiniForm action={moveLessonAction} fields={{ pathId: path.id, lessonId: lesson.id, direction: 'down' }} label="▼" title="تأخير الدرس" back={back} />
                <Link href={`/admin/paths/${path.id}/lessons/${lesson.id}`} className={ghostButton}>
                  تعديل ومراجعة
                </Link>
                {!lesson.isPublished || !lesson.reviewedByHuman ? (
                  <MiniForm
                    action={publishLessonAction}
                    fields={{ pathId: path.id, lessonId: lesson.id, publish: 'true' }}
                    label="اعتماد ونشر"
                    className={primaryButton}
                    back={back}
                  />
                ) : null}
                {lesson.isPublished ? (
                  <form action={publishLessonAction}>
                    <input type="hidden" name="pathId" value={path.id} />
                    <input type="hidden" name="lessonId" value={lesson.id} />
                    <input type="hidden" name="publish" value="false" />
                    <input type="hidden" name="returnTo" value={back} />
                    <ConfirmSubmit message={unpublishLessonMessage(lesson.title)} className={ghostButton}>
                      سحب النشر
                    </ConfirmSubmit>
                  </form>
                ) : null}
                <form action={deleteLessonAction}>
                  <input type="hidden" name="pathId" value={path.id} />
                  <input type="hidden" name="lessonId" value={lesson.id} />
                  <input type="hidden" name="returnTo" value={back} />
                  <ConfirmSubmit message={`حذف الدرس «${lesson.title}»؟`} className={dangerButton}>
                    حذف
                  </ConfirmSubmit>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      <details className="mt-4 card-filled p-4">
        <summary className="cursor-pointer font-medium text-on-surface">إضافة درس إلى هذه الوحدة</summary>
        <form action={addLessonAction} className="mt-4 space-y-4">
          <input type="hidden" name="pathId" value={path.id} />
          <input type="hidden" name="moduleId" value={module.id} />
          <input type="hidden" name="returnTo" value={back} />
          <LessonFields />
          <button type="submit" className={primaryButton}>
            إضافة الدرس
          </button>
          <p className="text-xs text-on-surface-variant">يُضاف الدرس «مسودة» ولا يظهر للمتعلمين إلا بعد اعتماده.</p>
        </form>
      </details>

      <details className="mt-3 card-filled p-4">
        <summary className="cursor-pointer font-medium text-on-surface">تعديل الوحدة أو حذفها</summary>
        <form action={updateModuleAction} className="mt-4 grid gap-4 md:grid-cols-2">
          <input type="hidden" name="pathId" value={path.id} />
          <input type="hidden" name="moduleId" value={module.id} />
          <input type="hidden" name="returnTo" value={back} />
          <Field label="عنوان الوحدة" name="title" defaultValue={module.title} required />
          <Field label="وصف الوحدة" name="description" defaultValue={module.description} />
          <div>
            <SaveButton className={primaryButton}>
              حفظ الوحدة
            </SaveButton>
          </div>
        </form>
        <form action={deleteModuleAction} className="mt-4 border-t border-outline-variant pt-4">
          <input type="hidden" name="pathId" value={path.id} />
          <input type="hidden" name="moduleId" value={module.id} />
          <input type="hidden" name="returnTo" value={back} />
          <ConfirmSubmit message={`حذف الوحدة «${module.title}» مع ${module.lessonsCount} من الدروس؟`} className={dangerButton}>
            حذف الوحدة وكل دروسها
          </ConfirmSubmit>
        </form>
      </details>
    </Card>
  );
}

/** كورس بوحداته، مع تعديله ونقله إلى مفهوم آخر وإضافة وحدة */
export function CourseSection({
  path,
  course,
  concepts,
  draftQuizzes,
}: {
  path: LearningPath;
  course: Course;
  concepts: Array<{ id: string; name: string }>;
  /** عدد الأسئلة المسودّة لكل درس (الدروس بلا مسودات غائبة) */
  draftQuizzes: Record<string, number>;
}) {
  const back = `/admin/paths/${path.id}/courses/${course.id}`;
  const state = getApprovalState(course);
  const pendingQuizzes = Object.values(draftQuizzes).reduce((sum, n) => sum + n, 0);
  return (
    <section className="card-outlined p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-4">
        <div>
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
          {course.description ? <p className="mt-1 text-sm text-on-surface-variant">{course.description}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!state.fullyApproved ? (
            <ApproveDialog
              action={approveLessonsAction}
              fields={{ pathId: path.id, courseId: course.id, returnTo: back }}
              mode="lessons"
              scope="الكورس"
              triggerLabel="اعتماد الكورس للنشر"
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
                سحب اعتماد الكورس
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
          <MiniForm action={moveCourseAction} fields={{ pathId: path.id, courseId: course.id, direction: 'up' }} label="▲" title="تقديم الكورس" back={back} />
          <MiniForm action={moveCourseAction} fields={{ pathId: path.id, courseId: course.id, direction: 'down' }} label="▼" title="تأخير الكورس" back={back} />
        </div>
      </div>

      <div className="space-y-4">
        {course.modules.map((module) => (
          <ModuleCard key={module.id} path={path} module={module} back={back} draftQuizzes={draftQuizzes} />
        ))}
      </div>

      <details className="mt-4 card-filled p-4">
        <summary className="cursor-pointer font-medium text-on-surface">وحدة جديدة في هذا الكورس</summary>
        <form action={addModuleAction} className="mt-4 grid gap-4 md:grid-cols-2">
          <input type="hidden" name="pathId" value={path.id} />
          <input type="hidden" name="courseId" value={course.id} />
          <input type="hidden" name="returnTo" value={back} />
          <Field label="عنوان الوحدة" name="title" required />
          <Field label="وصف الوحدة" name="description" />
          <div>
            <button type="submit" className={primaryButton}>
              إضافة الوحدة
            </button>
          </div>
        </form>
      </details>

      <details className="mt-3 card-filled p-4">
        <summary className="cursor-pointer font-medium text-on-surface">تعديل الكورس أو نقله أو حذفه</summary>
        <form action={updateCourseAction} className="mt-4 grid gap-4 md:grid-cols-2">
          <input type="hidden" name="pathId" value={path.id} />
          <input type="hidden" name="courseId" value={course.id} />
          <input type="hidden" name="returnTo" value={back} />
          <Field label="عنوان الكورس" name="title" defaultValue={course.title} required />
          <label className="block">
            <span className="block text-sm font-medium text-on-surface">المفهوم</span>
            <select name="conceptId" defaultValue={course.conceptId} className={inputClass}>
              {concepts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="md:col-span-2">
            <Field label="وصف الكورس" name="description" defaultValue={course.description} />
          </div>
          <div className="md:col-span-2">
            <CoverField seed={path.id} target={{ pathId: path.id, courseId: course.id }} title={course.title} defaultValue={course.coverUrl} fallbackUrl={courseCoverUrl({ modules: course.modules })} />
          </div>
          <div>
            <SaveButton className={primaryButton}>
              حفظ الكورس
            </SaveButton>
          </div>
        </form>
        <form action={deleteCourseAction} className="mt-4 border-t border-outline-variant pt-4">
          <input type="hidden" name="pathId" value={path.id} />
          <input type="hidden" name="courseId" value={course.id} />
          <ConfirmSubmit
            message={`حذف الكورس «${course.title}» مع ${course.modules.length} وحدة و${course.lessonsCount} درس؟`}
            className={dangerButton}
          >
            حذف الكورس بكل وحداته ودروسه
          </ConfirmSubmit>
        </form>
      </details>
    </section>
  );
}
