'use client';
/**
 * @file strengths-weaknesses.tsx
 * @description قسم تحليل نقاط القوة ومجالات التحسين والتوصيات الذكية المبنية على بيانات الاختبارات الفعلية.
 */

import Link from 'next/link';
import type { StrengthsAndWeaknesses } from '@qalam/domain';

interface StrengthsWeaknessesProps {
  analysis: StrengthsAndWeaknesses;
}

export function StrengthsWeaknesses({ analysis }: StrengthsWeaknessesProps) {
  const { strengths, weaknesses, recommendations } = analysis;

  const hasContent = strengths.length > 0 || weaknesses.length > 0 || recommendations.length > 0;
  if (!hasContent) return null;

  return (
    <section aria-labelledby="analysis-title" className="space-y-6">
      <div>
        <h2 id="analysis-title" className="font-display text-headline text-on-surface">
          تحليل الأداء ونقاط التطوير
        </h2>
        <p className="text-body mt-1 text-on-surface-variant">
          رؤى ذكية مبنية على إجاباتك في التقييمات ومعدلات إتقان المفاهيم
        </p>
      </div>

      {/* التوصيات العامة الذكية إن وجدت */}
      {recommendations.length > 0 && (
        <div className="card-filled border-s-4 border-s-secondary-strong p-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 text-secondary-strong">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
            </span>
            <div className="space-y-1">
              <p className="font-semibold text-primary">توصيات مخصصة لك الآن:</p>
              <ul className="space-y-1 text-sm text-on-surface">
                {recommendations.map((rec, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-secondary-strong" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* عمودان: نقاط القوة ومجالات التحسين */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* عمود نقاط القوة */}
        <div className="card-outlined flex flex-col p-6">
          <div className="flex items-center gap-2 border-b border-outline-variant pb-3 text-secondary-strong">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
            <h3 className="font-display text-title text-on-surface">نقاط القوة والإتقان</h3>
          </div>

          {strengths.length === 0 ? (
            <p className="text-caption my-auto py-8 text-center text-on-surface-variant">
              أكمل مزيداً من الاختبارات القصيرة لتحديد المفاهيم التي تميزت بها.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-outline-variant">
              {strengths.map((item, idx) => (
                <li key={idx} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-semibold text-on-surface">{item.title}</span>
                    <span className="chip chip-mastery !px-2 !py-0.5 text-xs">
                      {item.score}% إتقان
                    </span>
                  </div>
                  <p className="text-caption mt-1.5 text-on-surface-variant">{item.reason}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* عمود مجالات التحسين */}
        <div className="card-outlined flex flex-col p-6">
          <div className="flex items-center gap-2 border-b border-outline-variant pb-3 text-amber-600 dark:text-amber-400">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <h3 className="font-display text-title text-on-surface">مجالات تحتاج تركيزاً</h3>
          </div>

          {weaknesses.length === 0 ? (
            <p className="text-caption my-auto py-8 text-center text-on-surface-variant">
              رائع! لا توجد مفاهيم متعثرة حالياً، جميع درجاتك في النطاق الممتاز.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-outline-variant">
              {weaknesses.map((item, idx) => (
                <li key={idx} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-semibold text-on-surface">{item.title}</span>
                    <span className="chip chip-warn !px-2 !py-0.5 text-xs">
                      {item.score}%
                    </span>
                  </div>
                  <p className="text-caption mt-1 text-on-surface-variant">{item.reason}</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-caption font-medium text-amber-700 dark:text-amber-300">
                      💡 {item.recommendation}
                    </span>
                    {item.suggestedPathId && item.suggestedLessonId && (
                      <Link
                        href={`/paths/${item.suggestedPathId}/lessons/${item.suggestedLessonId}`}
                        className="btn-tonal btn-sm text-xs shrink-0"
                      >
                        راجع الدرس ‹
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
