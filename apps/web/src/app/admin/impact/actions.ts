'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { StudyCohort } from '@qalam/domain';
import { getAdminContainer } from '../../../composition/admin';

function parseOptionalNumber(raw: FormDataEntryValue | null): number | null {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : Number.NaN;
}

export async function saveStudyParticipantAction(formData: FormData): Promise<void> {
  const userId = String(formData.get('userId') ?? '');
  const cohort = String(formData.get('cohort') ?? 'organic') as StudyCohort;
  const preTestScore = parseOptionalNumber(formData.get('preTestScore'));
  const postTestScore = parseOptionalNumber(formData.get('postTestScore'));
  const satisfactionRating = parseOptionalNumber(formData.get('satisfactionRating'));
  const notes = String(formData.get('notes') ?? '');

  try {
    const admin = await getAdminContainer();
    await admin.saveStudyParticipant.execute({
      actor: admin.actor,
      userId,
      cohort,
      preTestScore,
      postTestScore,
      satisfactionRating,
      notes,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'تعذّر حفظ بيانات المشارك';
    redirect(`/admin/impact?error=${encodeURIComponent(msg)}`);
  }

  revalidatePath('/admin/impact');
  redirect('/admin/impact?saved=1');
}
