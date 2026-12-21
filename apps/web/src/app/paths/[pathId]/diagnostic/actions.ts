'use server';

/**
 * @file actions.ts
 * @description تسليم الاختبار التشخيصي: يصحّح في الخادم ويحفظ المحاولة بمعرّف `attemptId` مع قرارات التخطي بأسبابها،
 * ثم يفتح صفحة النتيجة برابط قصير بلا إجابات في الرابط.
 */
import { after } from 'next/server';
import { redirect } from 'next/navigation';
import { getAuth } from '../../../../composition/auth';
import { getContainer } from '../../../../composition/container';

export async function submitDiagnosticAction(formData: FormData): Promise<void> {
  const pathId = String(formData.get('pathId') ?? '');
  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) redirect('/login');

  const answers: Record<string, number> = {};
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith('q_') || typeof value !== 'string') continue;
    const raw = value.trim();
    if (!/^\d+$/.test(raw)) continue;
    answers[key.slice(2)] = Number(raw);
  }

  const { submitDiagnostic, buildPersonalPlan } = await getContainer();
  const { attemptId } = await submitDiagnostic.execute({ userId: user.id, pathId, answers });
  // الخطة تُبنى من نتيجة التشخيصي (إن أجرى المتعلم التعارف)؛ فشلها لا يمنع عرض النتيجة
  const planned = await buildPersonalPlan.execute({ userId: user.id, withAi: false }).then(() => true, () => false);
  if (planned) after(() => buildPersonalPlan.execute({ userId: user.id }).catch(() => null));

  redirect(`/paths/${pathId}/diagnostic?attempt=${encodeURIComponent(attemptId)}`);
}
