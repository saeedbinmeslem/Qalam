'use client';
/**
 * @file main-progress-chart.tsx
 * @description المخطط البياني التفاعلي الرئيسي: تتبع تقدم التعلّم عبر الزمن (يومي، أسبوعي، شهري).
 * مبني بـ SVG نقي تفاعلي عالي الأداء يدعم التبديل السلس، التمرير بالماوس مع نافذة معلومات أنيقة، والتصميم المتجاوب.
 */

import { useState, useId } from 'react';
import type { ProgressOverTime, ProgressDataPoint } from '@qalam/domain';

interface MainProgressChartProps {
  data: ProgressOverTime;
}

export function MainProgressChart({ data }: MainProgressChartProps) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const gradId = useId();

  const points: ProgressDataPoint[] = data[period] || [];

  // إعدادات لوحة الرسم
  const width = 800;
  const height = 320;
  const padStart = 50;
  const padEnd = 24;
  const padTop = 30;
  const padBottom = 40;

  const chartW = width - padStart - padEnd;
  const chartH = height - padTop - padBottom;

  // إيجاد أقصى قيمة لمقياس الرسم (النسبة المئوية 0-100)
  const maxPercent = 100;
  const n = points.length;

  // إحداثيات النقاط
  const coords = points.map((p, idx) => {
    const x = n <= 1 ? padStart + chartW / 2 : padStart + (idx / (n - 1)) * chartW;
    const y = padTop + chartH - (p.progressPercent / maxPercent) * chartH;
    return { x, y, point: p };
  });

  // بناء مسار المنحنى الممهد (Catmull-Rom أو Smooth Bezier)
  const buildSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0]!.x} ${pts[0]!.y}`;
    let d = `M ${pts[0]!.x} ${pts[0]!.y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)]!;
      const p1 = pts[i]!;
      const p2 = pts[i + 1]!;
      const p3 = pts[Math.min(pts.length - 1, i + 2)]!;

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;

      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }
    return d;
  };

  const linePath = buildSmoothPath(coords);
  const areaPath =
    coords.length > 0
      ? `${linePath} L ${coords[coords.length - 1]!.x} ${padTop + chartH} L ${coords[0]!.x} ${padTop + chartH} Z`
      : '';

  // خطوط الشبكة الأفقية
  const gridLines = [0, 25, 50, 75, 100];

  const activeCoord = hoverIndex !== null ? coords[hoverIndex] : null;

  return (
    <div className="card-outlined relative overflow-hidden p-6">
      {/* الترويسة والتحكم في الفترة */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-outline-variant pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="size-2.5 rounded-full bg-secondary-strong" />
            <h2 className="font-display text-title text-on-surface">تقدم التعلّم عبر الزمن</h2>
          </div>
          <p className="text-caption mt-1 text-on-surface-variant">
            تطور نسبة إنجازك للدروس وساعات الدراسة مع التحديث التلقائي
          </p>
        </div>

        {/* مبدل الفترة الزمنية */}
        <div className="flex rounded-lg bg-surface-container p-1 text-sm font-medium">
          <button
            type="button"
            onClick={() => { setPeriod('daily'); setHoverIndex(null); }}
            className={`rounded-md px-3 py-1 transition-colors ${
              period === 'daily'
                ? 'bg-surface-container-lowest font-semibold text-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            يومي (14 يوم)
          </button>
          <button
            type="button"
            onClick={() => { setPeriod('weekly'); setHoverIndex(null); }}
            className={`rounded-md px-3 py-1 transition-colors ${
              period === 'weekly'
                ? 'bg-surface-container-lowest font-semibold text-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            أسبوعي (8 أسابيع)
          </button>
          <button
            type="button"
            onClick={() => { setPeriod('monthly'); setHoverIndex(null); }}
            className={`rounded-md px-3 py-1 transition-colors ${
              period === 'monthly'
                ? 'bg-surface-container-lowest font-semibold text-primary shadow-xs'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            شهري (6 أشهر)
          </button>
        </div>
      </div>

      {/* مساحة الرسم التفاعلية */}
      <div className="relative mt-6 w-full" style={{ minHeight: '320px' }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full select-none overflow-visible"
          onMouseLeave={() => setHoverIndex(null)}
        >
          <defs>
            {/* تدرج لوني لتعبئة المنحنى بألوان هوية قلم */}
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-secondary)" stopOpacity="0.32" />
              <stop offset="100%" stopColor="var(--color-secondary)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* خطوط الشبكة الأفقية والمقاييس */}
          {gridLines.map((val) => {
            const y = padTop + chartH - (val / maxPercent) * chartH;
            return (
              <g key={val}>
                <line
                  x1={padStart}
                  y1={y}
                  x2={width - padEnd}
                  y2={y}
                  stroke="var(--color-outline-variant)"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                  strokeOpacity="0.6"
                />
                <text
                  x={padStart - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="tabular text-[11px] fill-[var(--color-on-surface-variant)]"
                >
                  {val}%
                </text>
              </g>
            );
          })}

          {/* مسار تعبئة المنطقة أسفل المنحنى */}
          {areaPath && (
            <path
              d={areaPath}
              fill={`url(#${gradId})`}
              className="transition-all duration-300"
            />
          )}

          {/* خط المنحنى الرئيسي */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--color-secondary-strong)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="transition-all duration-300"
            />
          )}

          {/* خط التحديد الرأسي عند تمرير الماوس */}
          {activeCoord && (
            <line
              x1={activeCoord.x}
              y1={padTop}
              x2={activeCoord.x}
              y2={padTop + chartH}
              stroke="var(--color-outline)"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
          )}

          {/* نقاط البيانات التفاعلية ومناطق التقاط الماوس */}
          {coords.map((coord, idx) => {
            const isHovered = hoverIndex === idx;
            return (
              <g
                key={idx}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIndex(idx)}
                tabIndex={0}
                role="button"
                aria-label={`تاريخ ${coord.point.label}: النسبة ${coord.point.progressPercent}%`}
              >
                {/* منطقة حساسية الماوس غير المرئية لتسهيل النقر */}
                <circle cx={coord.x} cy={coord.y} r="18" fill="transparent" />

                {/* النقطة الفعلية */}
                <circle
                  cx={coord.x}
                  cy={coord.y}
                  r={isHovered ? '6.5' : '4'}
                  fill="var(--color-surface-container-lowest)"
                  stroke="var(--color-secondary-strong)"
                  strokeWidth={isHovered ? '3.5' : '2.5'}
                  className="transition-all duration-150"
                />

                {/* ملصق المحور السيني (X) */}
                {(period === 'monthly' || idx % 2 === 0 || idx === n - 1) && (
                  <text
                    x={coord.x}
                    y={padTop + chartH + 22}
                    textAnchor="middle"
                    className="text-[11px] fill-[var(--color-on-surface-variant)]"
                  >
                    {coord.point.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* نافذة المعلومات العائمة عند التمرير (Tooltip) */}
        {activeCoord && (
          <div
            className="pointer-events-none absolute z-10 rounded-lg border border-outline-variant bg-surface-container-lowest p-3 shadow-md transition-all duration-150 ease-out"
            style={{
              left: `${(activeCoord.x / width) * 100}%`,
              top: `${Math.max(10, (activeCoord.y / height) * 100 - 35)}%`,
              transform: 'translate(-50%, -100%)',
              minWidth: '160px',
            }}
          >
            <p className="font-semibold text-primary">{activeCoord.point.label}</p>
            <div className="mt-1 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="text-on-surface-variant">نسبة الإنجاز:</span>
                <span className="tabular font-bold text-secondary-strong">
                  {activeCoord.point.progressPercent}%
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-on-surface-variant">الدروس المكتملة:</span>
                <span className="tabular font-medium text-on-surface">
                  {activeCoord.point.cumulativeLessons} درس
                </span>
              </div>
              {activeCoord.point.lessonsInPeriod > 0 && (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-on-surface-variant">منجز في الفترة:</span>
                  <span className="tabular text-primary">
                    +{activeCoord.point.lessonsInPeriod}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* وسيلة إيضاح الرسم البياني (Legend) */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-6 border-t border-outline-variant pt-3 text-xs text-on-surface-variant">
        <div className="flex items-center gap-2">
          <span className="h-1 w-5 rounded-full bg-secondary-strong" />
          <span>نسبة التقدم التراكمي</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full border border-secondary-strong bg-surface-container-lowest" />
          <span>نقاط الأنشطة المسجلة</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-tertiary" />
          <span>المستوى المستهدف (100%)</span>
        </div>
      </div>
    </div>
  );
}
