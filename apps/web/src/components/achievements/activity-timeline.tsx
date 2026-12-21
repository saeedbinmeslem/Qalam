'use client';
/**
 * @file activity-timeline.tsx
 * @description خط زمني يعرض أحدث الأنشطة التعليمية للطالب (دروس مكتملة، اختبارات، تشخيص).
 */

import Link from 'next/link';
import { QUIZ_PASS_PERCENT, type RecentActivityItem } from '@qalam/domain';

interface ActivityTimelineProps {
  activities: RecentActivityItem[];
}

export function ActivityTimeline({ activities }: ActivityTimelineProps) {
  if (activities.length === 0) return null;

  return (
    <section aria-labelledby="activity-timeline-title" className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 id="activity-timeline-title" className="font-display text-headline text-on-surface">
            سجل النشاط التعليمي الأخير
          </h2>
          <p className="text-body mt-1 text-on-surface-variant">
            تتبع خطوات تعلّمك اليومية والاختبارات المنجزة مؤخراً
          </p>
        </div>
      </div>

      <div className="card-outlined divide-y divide-outline-variant overflow-hidden">
        {activities.map((act) => {
          const isQuiz = act.type === 'quiz_completed';
          const isLesson = act.type === 'lesson_completed';

          return (
            <div key={act.id} className="flex items-center justify-between gap-4 p-4 transition-colors hover:bg-surface-container-low">
              <div className="flex items-center gap-3 min-w-0">
                {/* الأيقونة الدلالية */}
                <span
                  className={`grid size-10 shrink-0 place-items-center rounded-lg ${
                    isQuiz
                      ? 'bg-violet-container text-violet-strong'
                      : isLesson
                      ? 'bg-secondary-container text-secondary-strong'
                      : 'bg-primary-container text-on-primary-container'
                  }`}
                >
                  {isQuiz ? (
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="16" y1="13" x2="8" y2="13" />
                      <line x1="16" y1="17" x2="8" y2="17" />
                    </svg>
                  ) : isLesson ? (
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="10" />
                      <line x1="12" y1="16" x2="12" y2="12" />
                      <line x1="12" y1="8" x2="12.01" y2="8" />
                    </svg>
                  )}
                </span>

                {/* تفاصيل الحدث */}
                <div className="min-w-0">
                  <p className="font-semibold text-on-surface truncate">{act.title}</p>
                  <p className="text-caption text-on-surface-variant truncate">
                    {act.subtitle ?? (isLesson ? 'درس تعليمي' : isQuiz ? 'اختبار تقييمي' : 'نشاط')}
                  </p>
                </div>
              </div>

              {/* النتيجة والتوقيت النسبي */}
              <div className="flex shrink-0 items-center gap-4 text-start">
                {act.score !== undefined && (
                  <span
                    className={`tabular font-display text-sm font-bold ${
                      act.score >= QUIZ_PASS_PERCENT ? 'text-secondary-strong' : 'text-error'
                    }`}
                  >
                    {act.score}%
                  </span>
                )}
                <span className="text-caption text-on-surface-variant min-w-[70px] text-end">
                  {act.relativeTime}
                </span>

                {act.pathId && act.lessonId && (
                  <Link
                    href={`/paths/${act.pathId}/lessons/${act.lessonId}`}
                    className="btn-text btn-sm !p-1.5 text-on-surface-variant hover:text-primary"
                    aria-label={`افتح ${act.title}`}
                  >
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="15 18 9 12 15 6" />
                    </svg>
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
