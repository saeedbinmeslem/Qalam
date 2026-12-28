'use server';

import type { AgentAdvice, EvaluateCodeResponse } from '@qalam/application';
import { getAuth } from '../../../composition/auth';
import { getContainer } from '../../../composition/container';

export interface ExerciseSubmitState {
  evaluation?: EvaluateCodeResponse;
  advice?: AgentAdvice | null;
  error?: string;
}

export async function submitExerciseAction(
  _prev: ExerciseSubmitState,
  formData: FormData,
): Promise<ExerciseSubmitState> {
  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) return { error: 'سجّل الدخول لتسليم حلك وتشغيل التقييم المعزول.' };

  const exerciseId = String(formData.get('exerciseId') ?? '').trim();
  const studentCode = String(formData.get('studentCode') ?? '');
  if (!exerciseId) return { error: 'معرّف التمرين مفقود.' };

  try {
    const { submitExerciseAttempt } = await getContainer();
    const result = await submitExerciseAttempt.execute({
      userId: user.id,
      exerciseId,
      studentCode,
    });
    return result;
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'تعذّر تقييم الحل الآن.' };
  }
}
