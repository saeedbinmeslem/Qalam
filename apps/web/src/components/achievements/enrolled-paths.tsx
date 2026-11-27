'use client';
/**
 * @file enrolled-paths.tsx
 * @description قسم مسارات التعلّم: يعرض جميع المسارات التي سجّل بها الطالب مع تفاصيل التقدم والوقت وزر المتابعة.
 */

import Link from 'next/link';
import type { DetailedPathProgress } from '@qalam/domain';
import { CoverArt } from '../cover-art';
import { ProgressBar } from '../ui';
import { formatDuration } from '../format';

interface EnrolledPathsProps {
  paths: DetailedPathProgress[];
}

export function EnrolledPaths({ paths }: EnrolledPathsProps) {
  if (paths.length === 0) return null;

  return (
    <section aria-labelledby="paths-progress-title" className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 id="paths-progress-title" className="font-display text-headline text-on-surface">
            تقدم المسارات التعليمية
          </h2>
          <p className="text-body mt-1 text-on-surface-variant">
            متابعة إتمام الدروس والمستويات في كل مسار تعليمي مسجل به
          </p>
        </div>
        <Link href="/paths" className="btn-text btn-sm">
          استكشف مسارات أخرى ‹
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {paths.map((p) => {
          const isCompleted = p.status === 'completed';
          const isInProgress = p.status === 'in_progress';

          return (
            <div
              key={p.pathId}
              className="card-outlined group flex flex-col overflow-hidden transition-all duration-200 hover:shadow-sm"
            >
              {/* غلاف المسار */}
              <div className="relative aspect-video w-full overflow-hidden bg-surface-container-high">
                <CoverArt seed={p.pathId} title={p.title} imageUrl={p.coverUrl} className="size-full object-cover" />
                <span className="absolute start-3 top-3">
                  <span className="chip chip-primary text-xs shadow-xs">{p.subject}</span>
                </span>
                <span className="absolute end-3 top-3">
                  {isCompleted ? (
                    <span className="chip chip-mastery text-xs shadow-xs">✓ مكتمل</span>
                  ) : isInProgress ? (
                    <span className="chip chip-progress text-xs shadow-xs">قيد التعلّم</span>
                  ) : (
                    <span className="chip text-xs shadow-xs">لم يبدأ</span>
                  )}
                </span>
              </div>

              {/* المحتوى */}
              <div className="flex flex-1 flex-col p-5">
                <Link
                  href={`/paths/${p.pathId}`}
                  className="font-display text-title line-clamp-1 text-on-surface hover:text-primary"
                >
                  {p.title}
                </Link>
                <p className="text-caption mt-1.5 line-clamp-2 text-on-surface-variant">
                  {p.description}
                </p>

                {/* مؤشرات الإنجاز */}
                <div className="mt-4 border-t border-outline-variant pt-3">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-on-surface-variant">نسبة الإنجاز</span>
                    <span className="tabular font-bold text-on-surface">{p.completionPercent}%</span>
                  </div>
                  <ProgressBar percent={p.completionPercent} label={`إنجاز ${p.title}`} />

                  <div className="mt-3 flex items-center justify-between text-xs text-on-surface-variant">
                    <span>
                      {p.completedLessons} من {p.totalLessons} درس
                    </span>
                    <span>
                      {p.timeSpentMinutes > 0 ? formatDuration(p.timeSpentMinutes * 60) : '—'}
                    </span>
                  </div>
                </div>

                {/* زر الإجراء */}
                <div className="mt-4 pt-2">
                  {p.nextLessonId ? (
                    <Link
                      href={`/paths/${p.pathId}/lessons/${p.nextLessonId}`}
                      className="btn-tonal btn-sm w-full justify-center"
                    >
                      تابع: {p.nextLessonTitle ?? 'الدرس التالي'}
                    </Link>
                  ) : (
                    <Link
                      href={`/paths/${p.pathId}`}
                      className="btn-outlined btn-sm w-full justify-center"
                    >
                      عرض المسار
                    </Link>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
