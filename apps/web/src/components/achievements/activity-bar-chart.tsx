'use client';
/**
 * @file activity-bar-chart.tsx
 * @description مخطط أعمدة تفاعلي لنشاط التعلّم: عدد الدروس ووقت التعلّم (يومي / أسبوعي).
 */

import { useState } from 'react';
import type { LearningActivityCharts, ActivityDataPoint } from '@qalam/domain';

interface ActivityBarChartProps {
  data: LearningActivityCharts;
}

export function ActivityBarChart({ data }: ActivityBarChartProps) {
  const [period, setPeriod] = useState<'daily' | 'weekly'>('daily');
  const [metric, setMetric] = useState<'lessons' | 'time'>('lessons');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const items: ActivityDataPoint[] = data[period] || [];

  const width = 600;
  const height = 260;
  const padStart = 45;
  const padEnd = 20;
  const padTop = 25;
  const padBottom = 35;

  const chartW = width - padStart - padEnd;
  const chartH = height - padTop - padBottom;

  // إيجاد القيمة القصوى حسب المقياس
  const rawValues = items.map((it) => (metric === 'lessons' ? it.completedLessons : it.studyMinutes));
  const maxVal = Math.max(metric === 'lessons' ? 4 : 30, ...rawValues);

  const barCount = items.length;
  const barGap = 12;
  const totalGaps = (barCount - 1) * barGap;
  const barWidth = Math.max(16, Math.min(36, (chartW - totalGaps) / (barCount || 1)));

  const activeItem = hoverIndex !== null ? items[hoverIndex] : null;

  return (
    <div className="card-outlined relative overflow-hidden p-6">
      {/* الترويسة والتحكم */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-secondary" />
            <h3 className="font-display text-title text-on-surface">نشاط التعلّم</h3>
          </div>
          <p className="text-caption mt-0.5 text-on-surface-variant">
            كثافة الإنجاز والوقت المستغرق في الدراسة
          </p>
        </div>

        {/* أزرار التبديل */}
        <div className="flex flex-wrap items-center gap-2">
          {/* مقياس الدروس / الوقت */}
          <div className="flex rounded-lg bg-surface-container p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => { setMetric('lessons'); setHoverIndex(null); }}
              className={`rounded px-2.5 py-1 transition-colors ${
                metric === 'lessons'
                  ? 'bg-surface-container-lowest font-semibold text-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              الدروس
            </button>
            <button
              type="button"
              onClick={() => { setMetric('time'); setHoverIndex(null); }}
              className={`rounded px-2.5 py-1 transition-colors ${
                metric === 'time'
                  ? 'bg-surface-container-lowest font-semibold text-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              الدقائق
            </button>
          </div>

          {/* الفترة يومي / أسبوعي */}
          <div className="flex rounded-lg bg-surface-container p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => { setPeriod('daily'); setHoverIndex(null); }}
              className={`rounded px-2.5 py-1 transition-colors ${
                period === 'daily'
                  ? 'bg-surface-container-lowest font-semibold text-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              أسبوع (7 أيام)
            </button>
            <button
              type="button"
              onClick={() => { setPeriod('weekly'); setHoverIndex(null); }}
              className={`rounded px-2.5 py-1 transition-colors ${
                period === 'weekly'
                  ? 'bg-surface-container-lowest font-semibold text-primary shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              أسابيع
            </button>
          </div>
        </div>
      </div>

      {/* مساحة رسم الأعمدة */}
      <div className="relative mt-5 w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none overflow-visible"
          onMouseLeave={() => setHoverIndex(null)}
        >
          {/* خطوط الشبكة الأفقية */}
          {[0, 0.5, 1].map((ratio) => {
            const y = padTop + chartH * (1 - ratio);
            const labelVal = Math.round(maxVal * ratio);
            return (
              <g key={ratio}>
                <line
                  x1={padStart}
                  y1={y}
                  x2={width - padEnd}
                  y2={y}
                  stroke="var(--color-outline-variant)"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                  strokeOpacity="0.5"
                />
                <text
                  x={padStart - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="tabular text-[10px] fill-[var(--color-on-surface-variant)]"
                >
                  {labelVal}
                  {metric === 'time' ? 'د' : ''}
                </text>
              </g>
            );
          })}

          {/* الأعمدة */}
          {items.map((item, idx) => {
            const val = metric === 'lessons' ? item.completedLessons : item.studyMinutes;
            const barH = (val / (maxVal || 1)) * chartH;
            const x = padStart + idx * (barWidth + barGap) + barGap / 2;
            const y = padTop + chartH - barH;
            const isHovered = hoverIndex === idx;

            const barColor =
              metric === 'lessons'
                ? isHovered
                  ? 'var(--color-secondary-strong)'
                  : 'var(--color-secondary)'
                : isHovered
                ? 'var(--color-violet-strong)'
                : 'var(--color-violet)';

            return (
              <g
                key={idx}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIndex(idx)}
                tabIndex={0}
                role="button"
                aria-label={`${item.label}: ${val} ${metric === 'lessons' ? 'دروس' : 'دقيقة'}`}
              >
                {/* خلفية العمود عند التمرير */}
                <rect
                  x={x - 4}
                  y={padTop}
                  width={barWidth + 8}
                  height={chartH}
                  fill="var(--color-surface-container)"
                  opacity={isHovered ? 0.35 : 0}
                  rx="6"
                  className="transition-opacity duration-150"
                />

                {/* العمود الفعلي */}
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={Math.max(3, barH)}
                  rx="4"
                  fill={barColor}
                  className="transition-all duration-300"
                />

                {/* نص المحور السيني */}
                <text
                  x={x + barWidth / 2}
                  y={padTop + chartH + 18}
                  textAnchor="middle"
                  className="text-[10px] fill-[var(--color-on-surface-variant)]"
                >
                  {item.label}
                </text>
              </g>
            );
          })}
        </svg>

        {/* نافذة تفاصيل العمود */}
        {activeItem && hoverIndex !== null && (
          <div
            className="pointer-events-none absolute z-10 rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5 text-xs shadow-md"
            style={{
              left: `${((padStart + hoverIndex * (barWidth + barGap) + barWidth / 2) / width) * 100}%`,
              top: '15%',
              transform: 'translate(-50%, 0)',
              minWidth: '130px',
            }}
          >
            <p className="font-semibold text-primary">{activeItem.label}</p>
            <div className="mt-1 space-y-1">
              <div className="flex justify-between gap-3 text-on-surface">
                <span>الدروس المكتملة:</span>
                <span className="tabular font-bold text-secondary-strong">{activeItem.completedLessons}</span>
              </div>
              <div className="flex justify-between gap-3 text-on-surface">
                <span>وقت التعلّم:</span>
                <span className="tabular font-bold text-violet-strong">{activeItem.studyMinutes} دقيقة</span>
              </div>
              {activeItem.quizzesCount > 0 && (
                <div className="flex justify-between gap-3 text-on-surface-variant">
                  <span>الاختبارات:</span>
                  <span className="tabular">{activeItem.quizzesCount}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
