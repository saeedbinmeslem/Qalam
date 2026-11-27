'use client';
/**
 * @file donut-chart.tsx
 * @description مخطط دائري مفرغ (Donut Chart) يوضح توزيع حالات المسارات التعليمية (مكتملة، جارية، لم تبدأ).
 */

import { useState } from 'react';
import type { PathDistribution } from '@qalam/domain';

interface DonutChartProps {
  distribution: PathDistribution;
}

export function DonutChart({ distribution }: DonutChartProps) {
  const [hoveredSlice, setHoveredSlice] = useState<string | null>(null);

  const { completed, inProgress, notStarted, total } = distribution;

  const size = 260;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2 - 10;
  const circumference = 2 * Math.PI * radius;

  // الحصص
  const slices = [
    {
      id: 'completed',
      label: 'مكتمل',
      count: completed.count,
      percent: completed.percent,
      color: 'var(--color-highlighter)',
      hoverColor: 'var(--color-tertiary)',
    },
    {
      id: 'inProgress',
      label: 'قيد التقدم',
      count: inProgress.count,
      percent: inProgress.percent,
      color: 'var(--color-secondary)',
      hoverColor: 'var(--color-secondary-strong)',
    },
    {
      id: 'notStarted',
      label: 'لم يبدأ',
      count: notStarted.count,
      percent: notStarted.percent,
      color: 'var(--color-surface-container-highest)',
      hoverColor: 'var(--color-outline-variant)',
    },
  ];

  // حساب إزاحات القطاعات
  let accumulatedPercent = 0;
  const segments = slices.map((slice) => {
    const strokeDasharray = `${(slice.percent / 100) * circumference} ${circumference}`;
    const strokeDashoffset = -((accumulatedPercent / 100) * circumference);
    accumulatedPercent += slice.percent;
    return { ...slice, strokeDasharray, strokeDashoffset };
  });

  return (
    <div className="card-outlined relative flex flex-col p-6">
      {/* الترويسة */}
      <div className="border-b border-outline-variant pb-4">
        <div className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-highlighter" />
          <h3 className="font-display text-title text-on-surface">إنجاز المسارات التعليمية</h3>
        </div>
        <p className="text-caption mt-0.5 text-on-surface-variant">
          توزيع مساراتك حسب نسبة إتمام الدروس والاختبارات
        </p>
      </div>

      {/* مساحة الدونات */}
      <div className="relative my-auto flex flex-col items-center justify-center py-6">
        <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
          <svg viewBox={`0 0 ${size} ${size}`} className="-rotate-90 select-none overflow-visible">
            {/* مسار الخلفية المفرغ */}
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke="var(--color-surface-container-low)"
              strokeWidth={strokeWidth}
            />

            {/* قطاعات الدونات */}
            {total > 0 &&
              segments.map((seg) => {
                const isHovered = hoveredSlice === seg.id;
                if (seg.percent === 0) return null;
                return (
                  <circle
                    key={seg.id}
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke={isHovered ? seg.hoverColor : seg.color}
                    strokeWidth={isHovered ? strokeWidth + 4 : strokeWidth}
                    strokeDasharray={seg.strokeDasharray}
                    strokeDashoffset={seg.strokeDashoffset}
                    className="cursor-pointer transition-all duration-200"
                    onMouseEnter={() => setHoveredSlice(seg.id)}
                    onMouseLeave={() => setHoveredSlice(null)}
                  />
                );
              })}
          </svg>

          {/* الرقم والمسمّى بالوسط */}
          <div className="pointer-events-none absolute text-center">
            <span className="tabular font-display text-3xl font-bold text-on-surface">
              {hoveredSlice
                ? slices.find((s) => s.id === hoveredSlice)?.count
                : total}
            </span>
            <p className="text-caption text-on-surface-variant">
              {hoveredSlice
                ? slices.find((s) => s.id === hoveredSlice)?.label
                : 'مسارات إجمالية'}
            </p>
          </div>
        </div>
      </div>

      {/* وسيلة الإيضاح والقيم */}
      <div className="mt-auto grid grid-cols-3 gap-2 border-t border-outline-variant pt-4 text-center">
        {slices.map((slice) => {
          const isHovered = hoveredSlice === slice.id;
          return (
            <div
              key={slice.id}
              className={`cursor-pointer rounded-lg p-2 transition-colors ${
                isHovered ? 'bg-surface-container-low' : ''
              }`}
              onMouseEnter={() => setHoveredSlice(slice.id)}
              onMouseLeave={() => setHoveredSlice(null)}
            >
              <div className="flex items-center justify-center gap-1.5">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="text-xs text-on-surface-variant">{slice.label}</span>
              </div>
              <p className="tabular font-display mt-1 text-base font-bold text-on-surface">
                {slice.count} <span className="text-caption font-normal text-on-surface-variant">({slice.percent}%)</span>
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
