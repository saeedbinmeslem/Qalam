/**
 * @file page.tsx
 * @description تعديل درس ومراجعته: معاينة المقطع كما سيراه المتعلم، ثم اعتماد الدرس أو تعديله.
 * اعتماد الدرس قرار المالك وحده بعد المشاهدة؛ وأي تعديل على المحتوى يسحب الاعتماد تلقائيًا.
 */
import { SaveButton } from '../../../../../../components/save-button';
import { BackLink } from '../../../../../../components/back-link';
import { createLessonId, createPathId, formatTimecode } from '@qalam/domain';
import { notFound } from 'next/navigation';
import {
  LessonStatusChip,
  revokeReviewMessage,
  unpublishLessonMessage,
} from '../../../../../../components/admin-approval';
import {
  Card,
  ErrorBanner,
  Field,
  ReviewBadge,
  dangerButton,
  ghostButton,
  primaryButton,
} from '../../../../../../components/admin-ui';
import { LessonFields } from '../../../../../../components/lesson-fields';
import { LessonPlayer } from '../../../../../../components/lesson-player';
import { getAdminContainer } from '../../../../../../composition/admin';
import { ConfirmSubmit } from '../../../../../../components/confirm-submit';
import {
  addQuestionAction,
  approveAllQuestionsAction,
  approveQuestionAction,
  deleteQuestionAction,
  draftNotesAction,
  generateQuestionsAction,
  publishLessonAction,
  saveStudyGuideAction,
  setLessonReviewAction,
  updateLessonAction,
  updateQuestionAction,
} from '../../../../actions';

export default async function AdminLessonPage({
  params,
  searchParams,
}: {
  params: Promise<{ pathId: string; lessonId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { pathId, lessonId } = await params;
  const { error } = await searchParams;
  const admin = await getAdminContainer();

  const result = await admin.getPath.execute({ pathId: createPathId(pathId) }).catch(() => null);
  const found = result?.path.findLesson(createLessonId(lessonId));
  if (!result || !found) notFound();
  const { lesson, course } = found;
  const questions = await admin.listLessonQuestions.execute({ actor: admin.actor, lessonId });
  const draftCount = questions.filter((q) => !q.isApproved).length;
  const here = `/admin/paths/${pathId}/lessons/${lessonId}`;
  const courseHref = `/admin/paths/${pathId}/courses/${course.id}`;

  return (
    <>
      <ErrorBanner message={error} />
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <BackLink href={courseHref}>
            {result.path.title} / {course.title}
          </BackLink>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="mt-1 font-display text-headline text-on-surface">{lesson.title}</h1>
            <LessonStatusChip lesson={lesson} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!lesson.isPublished || !lesson.reviewedByHuman ? (
            <form action={publishLessonAction}>
              <input type="hidden" name="pathId" value={pathId} />
              <input type="hidden" name="lessonId" value={lessonId} />
              <input type="hidden" name="returnTo" value={here} />
              <input type="hidden" name="publish" value="true" />
              <button type="submit" className={primaryButton}>
                اعتماد ونشر الدرس
              </button>
            </form>
          ) : null}
          {lesson.isPublished ? (
            <form action={publishLessonAction}>
              <input type="hidden" name="pathId" value={pathId} />
              <input type="hidden" name="lessonId" value={lessonId} />
              <input type="hidden" name="returnTo" value={here} />
              <input type="hidden" name="publish" value="false" />
              <ConfirmSubmit message={unpublishLessonMessage(lesson.title)} className={ghostButton}>
                سحب نشر الدرس
              </ConfirmSubmit>
            </form>
          ) : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <LessonPlayer lesson={lesson} />
          <Card title="المراجعة البشرية">
            <p className="mb-3 flex items-center gap-3 text-sm text-on-surface-variant">
              الحالة الحالية: <ReviewBadge reviewed={lesson.reviewedByHuman} />
            </p>
            <p className="mb-4 text-sm text-on-surface-variant">
              المقطع {formatTimecode(lesson.segment.startSeconds)}–{formatTimecode(lesson.segment.endSeconds)}. سحب نشر
              الدرس مؤقتًا لا يمحو سجل المراجعة البشرية، بينما تعديل المحتوى أو الملخص يسحب النشر ووسم المراجعة معًا.
            </p>
            {lesson.reviewedByHuman ? (
              <form action={setLessonReviewAction}>
                <input type="hidden" name="pathId" value={pathId} />
                <input type="hidden" name="lessonId" value={lessonId} />
                <input type="hidden" name="returnTo" value={here} />
                <input type="hidden" name="reviewed" value="false" />
                <ConfirmSubmit message={revokeReviewMessage(lesson.title)} className={ghostButton}>
                  سحب وسم المراجعة
                </ConfirmSubmit>
              </form>
            ) : (
              <p className="text-xs text-on-surface-variant">
                شاهد المقطع وتحقق من جودته ثم اضغط «اعتماد ونشر الدرس» في أعلى الصفحة لمنح المراجعة والنشر معًا.
              </p>
            )}
          </Card>
          <Card title="ملاحظات المصدر">
            <p className="mb-3 text-sm text-on-surface-variant">
              تُبنى عليها أسئلة الاختبار. يقرأ الذكاء الاصطناعي المقطع من يوتيوب ويكتب مسودة بما قيل فيه فقط؛
              <strong> راجعها وصحّحها بعد مشاهدة المقطع</strong> قبل توليد الأسئلة.
            </p>
            <form action={draftNotesAction}>
              <input type="hidden" name="pathId" value={pathId} />
              <input type="hidden" name="lessonId" value={lessonId} />
              <button type="submit" className={ghostButton} disabled={Boolean(lesson.notes)} title={lesson.notes ? 'للدرس ملاحظات بالفعل' : undefined}>
                ولّد مسودة الملاحظات من الفيديو
              </button>
              {lesson.notes ? <span className="ms-3 text-xs text-on-surface-variant">مكتوبة (عدّلها من «بيانات الدرس»)</span> : null}
            </form>
          </Card>
        </div>

        <Card title="بيانات الدرس">
          <form action={updateLessonAction} className="space-y-4">
            <input type="hidden" name="pathId" value={pathId} />
            <input type="hidden" name="lessonId" value={lessonId} />
            <input type="hidden" name="returnTo" value={courseHref} />
            <LessonFields
              defaults={{
                title: lesson.title,
                videoUrl: lesson.mediaUrl ? undefined : lesson.sourceUrl,
                mediaUrl: lesson.mediaUrl,
                start: formatTimecode(lesson.segment.startSeconds),
                end: formatTimecode(lesson.segment.endSeconds),
                channelName: lesson.channelName,
                language: lesson.language,
                summary: lesson.summary,
                notes: lesson.notes,
              }}
            />
            <SaveButton className={primaryButton}>
              حفظ التعديلات
            </SaveButton>
            <p className="text-xs text-on-surface-variant">أي تعديل على المحتوى يسحب النشر ووسم المراجعة معًا ليُراجَع الدرس من جديد.</p>
          </form>
        </Card>
      </div>

      <div className="mt-10">
        <Card title="ملخص للقراءة (و PDF)">
          <p className="mb-4 text-sm text-on-surface-variant">
            لمن يفضّل القراءة على المشاهدة. يُولَّد الملخص تلقائيًا عندما يضغط المتعلم «لخّص لي الدرس» (من «ملاحظاتك» فقط)، ثم يُحفظ هنا لتراجعه وتعدّله أو
            تكتب ملخصًا بنفسك. صيغة التحرير: سطر <code dir="ltr">## عنوان</code> يبدأ قسمًا، و<code dir="ltr">- نقطة</code> لعنصر فيه.
          </p>
          <form action={saveStudyGuideAction} className="space-y-3">
            <input type="hidden" name="pathId" value={pathId} />
            <input type="hidden" name="lessonId" value={lessonId} />
            <Field label="نص الملخص" name="guide" defaultValue={lesson.studyGuide} rows={10} hint="اتركه فارغًا لإخفاء الملخص عن المتعلم. أي تعديل يسحب اعتماد مراجعة الدرس." />
            <SaveButton className={primaryButton}>
              حفظ الملخص
            </SaveButton>
          </form>
        </Card>
      </div>

      <div className="mt-10">
        <Card title="أسئلة الاختبار">
          <p className="mb-4 text-sm text-on-surface-variant">
            يولّد الذكاء الاصطناعي مسودات أسئلة من «ملاحظاتك» أعلاه فقط. لا يرى المتعلم أي سؤال قبل أن تعتمده أنت، وتعديل السؤال
            يعيده مسودة.
          </p>

          <form action={generateQuestionsAction} className="mb-6 flex flex-wrap items-end gap-3">
            <input type="hidden" name="pathId" value={pathId} />
            <input type="hidden" name="lessonId" value={lessonId} />
            <label className="block">
              <span className="block text-sm font-medium text-on-surface">عدد الأسئلة</span>
              <input type="number" name="count" defaultValue={3} min={1} max={8} className="field w-24" />
            </label>
            <button type="submit" className={primaryButton} disabled={!lesson.notes} title={lesson.notes ? undefined : 'اكتب ملاحظات الدرس أولًا'}>
              ولّد أسئلة بالذكاء الاصطناعي
            </button>
            {lesson.notes ? null : <span className="text-sm text-error">اكتب ملاحظات الدرس واحفظها أولًا.</span>}
          </form>

          <details className="mb-6 card-filled p-4">
            <summary className="cursor-pointer font-medium text-on-surface">أو اكتب سؤالًا بنفسك</summary>
            <form action={addQuestionAction} className="mt-4 space-y-3">
              <input type="hidden" name="pathId" value={pathId} />
              <input type="hidden" name="lessonId" value={lessonId} />
              <Field label="نص السؤال" name="prompt" required rows={2} />
              <fieldset>
                <legend className="text-sm font-medium text-on-surface">الخيارات (3 إلى 5، اختر الصحيح)</legend>
                <div className="mt-2 space-y-2">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input type="radio" name="correctIndex" value={i} defaultChecked={i === 0} aria-label={`الخيار ${i + 1} هو الصحيح`} />
                      <input name="choice" className="field" aria-label={`الخيار ${i + 1}`} />
                    </div>
                  ))}
                </div>
              </fieldset>
              <Field label="الشرح" name="explanation" rows={2} />
              <button type="submit" className={primaryButton}>
                إضافة السؤال (مسودة)
              </button>
            </form>
          </details>

          {questions.length === 0 ? (
            <p className="text-sm text-on-surface-variant">لا أسئلة بعد.</p>
          ) : (
            <>
            {draftCount > 0 ? (
              <form action={approveAllQuestionsAction} className="mb-4 flex flex-wrap items-center gap-3">
                <input type="hidden" name="pathId" value={pathId} />
                <input type="hidden" name="lessonId" value={lessonId} />
                <button type="submit" className={primaryButton}>
                  راجعتُ الأسئلة وأعتمدها كلها ({draftCount})
                </button>
                <span className="text-xs text-on-surface-variant">يعتمد كل المسودات دفعة واحدة؛ راجعها أولًا.</span>
              </form>
            ) : null}
            <ul className="space-y-4">
              {questions.map((q, index) => (
                <li key={q.id} className="card-outlined p-4">
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-on-surface">سؤال {index + 1}</span>
                    {q.isApproved ? (
                      <span className="chip chip-primary">معتمد</span>
                    ) : (
                      <span className="chip chip-warn">مسودة</span>
                    )}
                    <span className="text-on-surface-variant">{q.origin === 'ai' ? 'من الذكاء الاصطناعي' : 'يدوي'}</span>
                  </div>

                  <form action={updateQuestionAction} className="space-y-3">
                    <input type="hidden" name="pathId" value={pathId} />
                    <input type="hidden" name="lessonId" value={lessonId} />
                    <input type="hidden" name="questionId" value={q.id} />
                    <Field label="نص السؤال" name="prompt" defaultValue={q.prompt} required rows={2} />
                    <fieldset>
                      <legend className="text-sm font-medium text-on-surface">الخيارات (اختر الصحيح)</legend>
                      <div className="mt-2 space-y-2">
                        {q.choices.map((choice, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <input type="radio" name="correctIndex" value={i} defaultChecked={i === q.correctIndex} aria-label={`الخيار ${i + 1} هو الصحيح`} />
                            <input name="choice" defaultValue={choice} className="field" aria-label={`الخيار ${i + 1}`} />
                          </div>
                        ))}
                      </div>
                    </fieldset>
                    <Field label="الشرح" name="explanation" defaultValue={q.explanation} rows={2} />
                    <SaveButton className={ghostButton}>
                      حفظ التعديل (يعيده مسودة)
                    </SaveButton>
                  </form>

                  <div className="mt-3 flex flex-wrap gap-2 border-t border-outline-variant pt-3">
                    {q.isApproved ? null : (
                      <form action={approveQuestionAction}>
                        <input type="hidden" name="pathId" value={pathId} />
                        <input type="hidden" name="lessonId" value={lessonId} />
                        <input type="hidden" name="questionId" value={q.id} />
                        <button type="submit" className={primaryButton}>
                          راجعتُ السؤال وأعتمده
                        </button>
                      </form>
                    )}
                    <form action={deleteQuestionAction}>
                      <input type="hidden" name="pathId" value={pathId} />
                      <input type="hidden" name="lessonId" value={lessonId} />
                      <input type="hidden" name="questionId" value={q.id} />
                      <ConfirmSubmit message="حذف هذا السؤال؟" className={dangerButton}>
                        حذف
                      </ConfirmSubmit>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
