'use client';
/**
 * @file quiz-trend-chart.tsx
 * @description مخطط اتجاه أداء الاختبارات القصيرة عبر الزمن مع مؤشر المعدل وخط الاتجاه العام.
 */

import { useState } from 'react';
import { QUIZ_PASS_PERCENT, type QuizPerformanceData } from '@qalam/domain';

interface QuizTrendChartProps {
  data: QuizPerformanceData;
}

export function QuizTrendChart({ data }: QuizTrendChartProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const { points, averageScore, trend, trendPercentage, totalAttempts } = data;

  const width = 800;
  const height = 240;
  const padStart = 50;
  const padEnd = 24;
  const padTop = 30;
  const padBottom = 35;

  const chartW = width - padStart - padEnd;
  const chartH = height - padTop - padBottom;

  const n = points.length;

  const coords = points.map((p, idx) => {
    const x = n <= 1 ? padStart + chartW / 2 : padStart + (idx / (n - 1)) * chartW;
    const y = padTop + chartH - (p.score / 100) * chartH;
    return { x, y, point: p };
  });

  // مسار الخط الرابط بين درجات الاختبارات
  const linePath = coords.length > 1
    ? coords.reduce((acc, c, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`, '')
    : '';

  // خط المعدل العام
  const avgY = averageScore !== null ? padTop + chartH - (averageScore / 100) * chartH : null;

  const activeCoord = hoverIndex !== null ? coords[hoverIndex] : null;

  return (
    <div className="card-outlined relative overflow-hidden p-6">
      {/* الترويسة مع شارة الاتجاه */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-violet" />
            <h3 className="font-display text-title text-on-surface">اتجاه أداء الاختبارات القصيرة</h3>
          </div>
          <p className="text-caption mt-0.5 text-on-surface-variant">
            سجل نتائج تقييم الفهم لكل درس، ومتوسط التحصيل العام
          </p>
        </div>

        {/* مؤشر الاتجاه العام */}
        <div className="flex items-center gap-3">
          {averageScore !== null && (
            <div className="text-left">
              <span className="text-caption text-on-surface-variant">المعدل العام: </span>
              <span className="tabular font-bold text-on-surface">{averageScore}%</span>
            </div>
          )}

          {trend === 'improving' && (
            <span className="chip chip-progress flex items-center gap-1 text-xs">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
                <polyline points="17 6 23 6 23 12" />
              </svg>
              <span>تحسن مستمر (+{trendPercentage}%)</span>
            </span>
          )}

          {trend === 'declining' && (
            <span className="chip chip-warn flex items-center gap-1 text-xs">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="23 18 13.5 8.5 8.5 13.5 1 6" />
                <polyline points="17 18 23 18 23 12" />
              </svg>
              <span>تراجع طفيف ({trendPercentage}%)</span>
            </span>
          )}

          {trend === 'stable' && (
            <span className="chip chip-primary flex items-center gap-1 text-xs">
              <span>أداء مستقر ومتقارب</span>
            </span>
          )}

          {trend === 'insufficient_data' && (
            <span className="chip text-xs">
              <span>{totalAttempts === 0 ? 'لا توجد اختبارات' : 'قيد جمع البيانات'}</span>
            </span>
          )}
        </div>
      </div>

      {totalAttempts === 0 ? (
        <div className="flex h-44 flex-col items-center justify-center text-center">
          <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-outline" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
          <p className="font-display mt-2 text-title text-on-surface">لم تقدم أي اختبار بعد</p>
          <p className="text-caption mt-1 max-w-sm text-on-surface-variant">
            عند إكمال دروسك وخوض الاختبارات القصيرة، ستظهر هنا نتائجك وتطور درجاتك تلقائياً.
          </p>
        </div>
      ) : (
        <div className="relative mt-5 w-full">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-auto w-full select-none overflow-visible"
            onMouseLeave={() => setHoverIndex(null)}
          >
            {/* خطوط الشبكة المرجعية (0%, 50%, خط النجاح, 100%) */}
            {[0, 50, QUIZ_PASS_PERCENT, 100].map((val) => {
              const y = padTop + chartH - (val / 100) * chartH;
              const isPassLine = val === QUIZ_PASS_PERCENT;
              return (
                <g key={val}>
                  <line
                    x1={padStart}
                    y1={y}
                    x2={width - padEnd}
                    y2={y}
                    stroke={isPassLine ? 'var(--color-secondary)' : 'var(--color-outline-variant)'}
                    strokeDasharray={isPassLine ? '2 2' : '4 4'}
                    strokeWidth={isPassLine ? '1.5' : '1'}
                    strokeOpacity={isPassLine ? '0.7' : '0.4'}
                  />
                  <text
                    x={padStart - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="tabular text-[10px] fill-[var(--color-on-surface-variant)]"
                  >
                    {val}%
                  </text>
                </g>
              );
            })}

            {/* خط المعدل العام إن وُجد */}
            {avgY !== null && (
              <g>
                <line
                  x1={padStart}
                  y1={avgY}
                  x2={width - padEnd}
                  y2={avgY}
                  stroke="var(--color-violet-strong)"
                  strokeWidth="1.5"
                  strokeDasharray="5 3"
                />
                <text
                  x={width - padEnd + 4}
                  y={avgY + 4}
                  className="tabular text-[10px] font-bold fill-[var(--color-violet-strong)]"
                >
                  المعدل
                </text>
              </g>
            )}

            {/* خط الدرجات */}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="var(--color-outline)"
                strokeWidth="2"
                strokeDasharray="4 4"
                className="opacity-60"
              />
            )}

            {/* النقاط الفعلية للاختبارات */}
            {coords.map((c, idx) => {
              const isHovered = hoverIndex === idx;
              const isPass = c.point.score >= QUIZ_PASS_PERCENT;
              const isHigh = c.point.score >= 85;

              const fillColor = isHigh
                ? 'var(--color-secondary-strong)'
                : isPass
                ? 'var(--color-highlighter)'
                : 'var(--color-error)';

              return (
                <g
                  key={idx}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverIndex(idx)}
                  tabIndex={0}
                  role="button"
                  aria-label={`${c.point.lessonTitle}: ${c.point.score}%`}
                >
                  <circle cx={c.x} cy={c.y} r="16" fill="transparent" />

                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isHovered ? '7' : '5'}
                    fill={fillColor}
                    stroke="var(--color-surface-container-lowest)"
                    strokeWidth="2.5"
                    className="transition-all duration-150"
                  />

                  {/* نص تاريخ الاختبار أسفل المحور */}
                  <text
                    x={c.x}
                    y={padTop + chartH + 18}
                    textAnchor="middle"
                    className="text-[10px] fill-[var(--color-on-surface-variant)]"
                  >
                    {c.point.dateFormatted}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* نافذة تفاصيل الاختبار (Tooltip) */}
          {activeCoord && (
            <div
              className="pointer-events-none absolute z-10 rounded-lg border border-outline-variant bg-surface-container-lowest p-3 text-xs shadow-md"
              style={{
                left: `${(activeCoord.x / width) * 100}%`,
                top: `${Math.max(10, (activeCoord.y / height) * 100 - 40)}%`,
                transform: 'translate(-50%, -100%)',
                minWidth: '180px',
              }}
            >
              <p className="font-semibold text-primary">{activeCoord.point.lessonTitle}</p>
              <p className="text-caption mt-0.5 text-on-surface-variant">{activeCoord.point.pathTitle}</p>
              <div className="mt-2 space-y-1 border-t border-outline-variant pt-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">الدرجة:</span>
                  <span className={`tabular font-bold ${activeCoord.point.score >= QUIZ_PASS_PERCENT ? 'text-secondary-strong' : 'text-error'}`}>
                    {activeCoord.point.score}%
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">المعدل التراكمي:</span>
                  <span className="tabular text-on-surface">{activeCoord.point.rollingAverage}%</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-on-surface-variant">التاريخ:</span>
                  <span className="text-on-surface-variant">{activeCoord.point.dateFormatted}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
