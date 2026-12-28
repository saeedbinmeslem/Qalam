'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { ExerciseLanguage } from '@qalam/domain';
import { getAdminContainer } from '../../../composition/admin';

export async function saveExerciseAction(formData: FormData): Promise<void> {
  const title = String(formData.get('title') ?? '');
  const prompt = String(formData.get('prompt') ?? '');
  const language = String(formData.get('language') ?? 'python') as ExerciseLanguage;
  const pathId = String(formData.get('pathId') ?? '');
  const lessonId = String(formData.get('lessonId') ?? '');
  const conceptId = String(formData.get('conceptId') ?? '');
  const starterCode = String(formData.get('starterCode') ?? '');
  const sampleInput = String(formData.get('sampleInput') ?? '');
  const sampleOutput = String(formData.get('sampleOutput') ?? '');

  try {
    const admin = await getAdminContainer();
    await admin.saveExercise.execute({
      actor: admin.actor,
      pathId,
      lessonId,
      conceptId,
      title,
      prompt,
      language,
      starterCode,
      testCases: [
        { id: 'tc-1', input: sampleInput, expectedOutput: sampleOutput, isHidden: false },
      ],
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'تعذّر حفظ التمرين';
    redirect(`/admin/exercises?error=${encodeURIComponent(msg)}`);
  }
  revalidatePath('/admin/exercises');
  revalidatePath('/practice');
  redirect('/admin/exercises?saved=1');
}

export async function setExerciseStatusAction(formData: FormData): Promise<void> {
  const exerciseId = String(formData.get('exerciseId') ?? '');
  const approved = formData.get('approved') === 'true';
  try {
    const admin = await getAdminContainer();
    await admin.setExerciseStatus.execute({ actor: admin.actor, exerciseId, approved });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'تعذّر تحديث حالة التمرين';
    redirect(`/admin/exercises?error=${encodeURIComponent(msg)}`);
  }
  revalidatePath('/admin/exercises');
  revalidatePath('/practice');
  redirect('/admin/exercises');
}

export async function deleteExerciseAction(formData: FormData): Promise<void> {
  const exerciseId = String(formData.get('exerciseId') ?? '');
  try {
    const admin = await getAdminContainer();
    await admin.deleteExercise.execute({ actor: admin.actor, exerciseId });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'تعذّر حذف التمرين';
    redirect(`/admin/exercises?error=${encodeURIComponent(msg)}`);
  }
  revalidatePath('/admin/exercises');
  revalidatePath('/practice');
  redirect('/admin/exercises');
}
