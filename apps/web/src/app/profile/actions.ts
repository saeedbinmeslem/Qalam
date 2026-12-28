'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getAuth } from '../../composition/auth';
import { getContainer } from '../../composition/container';

export async function updateReminderPreferencesAction(formData: FormData): Promise<void> {
  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) redirect('/login?next=/profile');

  const remindersEnabled = formData.get('remindersEnabled') === 'on';
  const weeklyDigestEnabled = formData.get('weeklyDigestEnabled') === 'on';

  const { updateReminderPreferences } = await getContainer();
  await updateReminderPreferences.execute({
    userId: user.id,
    email: user.email,
    remindersEnabled,
    weeklyDigestEnabled,
  });

  revalidatePath('/profile');
  redirect('/profile?saved=reminders');
}
