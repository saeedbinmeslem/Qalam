'use server';

/**
 * @file actions.ts
 * @description إكمال الدرس: يسجّل حدث الإكمال عبر use case ثم ينتقل للدرس التالي أو للمسار.
 */
import { createPathId } from '@qalam/domain';
import { redirect } from 'next/navigation';
import { getAuth } from '../../../../../composition/auth';
import { getLessonSummarizer } from '../../../../../composition/admin';
import { getContainer } from '../../../../../composition/container';

/** يصحّح الاختبار في الخادم ويحفظ المحاولة بمعرّف `attemptId`، ثم يفتح صفحة النتيجة برابط قصير */
export async function submitQuizAction(formData: FormData): Promise<void> {
  const pathId = String(formData.get('pathId') ?? '');
  const lessonId = String(formData.get('lessonId') ?? '');

  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) redirect('/login');

  const answers: Record<string, number> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith('q_')) answers[key.slice(2)] = Number(value);
  }

  const { submitQuiz, learningAgent } = await getContainer();
  const { attemptId } = await submitQuiz.execute({ userId: user.id, pathId, lessonId, answers });
  // الوكيل يقرأ النتيجة الجديدة ويسجّل قراره؛ فشله لا يمنع عرض نتيجة الاختبار
  await learningAgent.run({ userId: user.id, pathId: createPathId(pathId) }).catch(() => null);

  redirect(`/paths/${pathId}/lessons/${lessonId}/quiz?attempt=${encodeURIComponent(attemptId)}`);
}

export async function completeLessonAction(formData: FormData): Promise<void> {
  const pathId = String(formData.get('pathId') ?? '');
  const lessonId = String(formData.get('lessonId') ?? '');
  const nextLessonId = String(formData.get('nextLessonId') ?? '');

  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) redirect('/login');

  const { completeLesson } = await getContainer();
  const res = await completeLesson.execute({ userId: user.id, pathId, lessonId });
  if (!res.completed) {
    redirect(`/paths/${pathId}/lessons/${lessonId}?quizRequired=1#quiz-section`);
  }

  redirect(nextLessonId ? `/paths/${pathId}/lessons/${nextLessonId}` : `/paths/${pathId}`);
}

/** تخطّي اختبار الدرس مؤقتًا لمتابعة المشاهدة فقط: يسجّل `lesson_watched` ولا يحتسبه مكتملًا */
export async function watchLessonAction(formData: FormData): Promise<void> {
  const pathId = String(formData.get('pathId') ?? '');
  const lessonId = String(formData.get('lessonId') ?? '');
  const nextLessonId = String(formData.get('nextLessonId') ?? '');

  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) redirect('/login');

  const { recordLearningEvent } = await getContainer();
  await recordLearningEvent.execute({
    userId: user.id,
    type: 'lesson_watched',
    payload: { pathId, lessonId },
  });

  redirect(nextLessonId ? `/paths/${pathId}/lessons/${nextLessonId}` : `/paths/${pathId}`);
}

/** زر «لخّص الدرس»: يولّد الملخص بالذكاء الاصطناعي عند الطلب فقط، ثم يفتح صفحة الملخص */
export async function summarizeLessonAction(formData: FormData): Promise<void> {
  const pathId = String(formData.get('pathId') ?? '');
  const lessonId = String(formData.get('lessonId') ?? '');
  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) redirect('/login');

  const lessonPage = `/paths/${pathId}/lessons/${lessonId}`;
  let destination = `${lessonPage}/summary`;
  try {
    await (await getLessonSummarizer()).execute({ userId: user.id, pathId, lessonId });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'تعذّر التلخيص الآن';
    destination = `${lessonPage}?summaryError=${encodeURIComponent(message)}`;
  }
  redirect(destination);
}
