/**
 * @file page.tsx
 * @description غرفة حل التمرين العملي بمحرر Monaco (PRD-15 — Python & C++).
 */
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CodeExerciseRunner } from '../../../components/code-exercise-runner';
import { PageHeader, pageWidth } from '../../../components/ui';
import { getAuth } from '../../../composition/auth';
import { getContainer } from '../../../composition/container';

export const dynamic = 'force-dynamic';

export default async function ExerciseDetailPage({
  params,
}: {
  params: Promise<{ exerciseId: string }>;
}) {
  const { exerciseId } = await params;
  const user = await (await getAuth()).getCurrentUser.execute();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/practice/${exerciseId}`)}`);

  const { getExercise, evaluatorConfigured } = await getContainer();
  const exercise = await getExercise.execute({ exerciseId });
  if (!exercise) notFound();

  return (
    <>
      <PageHeader
        eyebrow={exercise.language === 'cpp' ? 'تمرين C++20' : 'تمرين Python 3.12'}
        title={exercise.title}
        description={exercise.prompt}
        crumbs={[
          { label: 'الرئيسية', href: '/' },
          { label: 'التمارين العملية', href: '/practice' },
          { label: exercise.title },
        ]}
        actions={
          <Link href="/practice" className="btn-outlined btn-sm">
            كل التمارين
          </Link>
        }
      />

      <div className={`${pageWidth} py-8`}>
        <CodeExerciseRunner
          exerciseId={exercise.id}
          pathId={exercise.pathId}
          lessonId={exercise.lessonId}
          language={exercise.language}
          starterCode={exercise.starterCode}
          publicTestCases={exercise.publicTestCases}
          totalTestCount={exercise.totalTestCount}
          evaluatorConfigured={evaluatorConfigured}
        />
      </div>
    </>
  );
}
