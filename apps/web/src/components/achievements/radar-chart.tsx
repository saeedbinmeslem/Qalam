'use client';
/**
 * @file radar-chart.tsx
 * @description مخطط رادار تفاعلي (Spider Chart) لقياس إتقان المهارات والمفاهيم البرمجية.
 * يرسم مضلعات متحدة المركز مع محاور شعاعية، ومضلع تعبئة متدرج بنقاط تفاعلية.
 */

import { useState } from 'react';
import type { SkillMasteryItem } from '@qalam/domain';

interface RadarChartProps {
  skills: SkillMasteryItem[];
}

export function RadarChart({ skills }: RadarChartProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  // حجم لوحة الرسم
  const size = 380;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 125;

  const total = Math.max(3, skills.length);
  // زوايا المحاور (نبدأ من الأعلى -90 درجة)
  const angleStep = (2 * Math.PI) / total;

  // الحلقات المتمركزة (20%, 40%, 60%, 80%, 100%)
  const levels = [0.2, 0.4, 0.6, 0.8, 1.0];

  // دالة حساب الإحداثيات من النسبة والزاوية
  const getCoordinates = (valueRatio: number, index: number) => {
    const angle = index * angleStep - Math.PI / 2;
    const r = radius * valueRatio;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  // نقاط مضلع المهارات الفعلية للطالب
  const skillCoords = skills.map((s, i) => getCoordinates(s.score / 100, i));
  const polygonPointsStr = skillCoords.map((c) => `${c.x},${c.y}`).join(' ');

  const activeSkill = hoverIndex !== null ? skills[hoverIndex] : null;

  return (
    <div className="card-outlined relative flex flex-col p-6">
      {/* الترويسة */}
      <div className="border-b border-outline-variant pb-4">
        <div className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-secondary-strong" />
          <h3 className="font-display text-title text-on-surface">إتقان المهارات والمفاهيم</h3>
        </div>
        <p className="text-caption mt-0.5 text-on-surface-variant">
          خريطة رادارية تقيس عمق استيعابك للمفاهيم الأساسية
        </p>
      </div>

      {/* مساحة الرادار */}
      <div className="relative my-auto flex items-center justify-center py-4">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="h-auto w-full max-w-[340px] select-none overflow-visible"
          onMouseLeave={() => setHoverIndex(null)}
        >
          {/* حلقات المضلعات المرجعية متحدة المركز */}
          {levels.map((lvl, lIdx) => {
            const ringPoints = Array.from({ length: total }, (_, i) => {
              const c = getCoordinates(lvl, i);
              return `${c.x},${c.y}`;
            }).join(' ');

            return (
              <g key={lIdx}>
                <polygon
                  points={ringPoints}
                  fill={lIdx % 2 === 0 ? 'var(--color-surface-container-low)' : 'transparent'}
                  stroke="var(--color-outline-variant)"
                  strokeWidth="1"
                  strokeDasharray={lIdx === levels.length - 1 ? 'none' : '2 2'}
                  opacity="0.8"
                />
                {/* نسبة الحلقة على المحور العلوي */}
                <text
                  x={cx + 4}
                  y={cy - radius * lvl + 10}
                  className="tabular text-[9px] fill-[var(--color-outline)]"
                >
                  {Math.round(lvl * 100)}%
                </text>
              </g>
            );
          })}

          {/* خطوط المحاور الشعاعية المتجهة إلى الرؤوس */}
          {Array.from({ length: total }, (_, i) => {
            const end = getCoordinates(1.0, i);
            return (
              <line
                key={i}
                x1={cx}
                y1={cy}
                x2={end.x}
                y2={end.y}
                stroke="var(--color-outline-variant)"
                strokeWidth="1"
                opacity="0.7"
              />
            );
          })}

          {/* مضلع مستوى مهارة الطالب */}
          {skillCoords.length > 0 && (
            <polygon
              points={polygonPointsStr}
              fill="var(--color-secondary)"
              fillOpacity="0.3"
              stroke="var(--color-secondary-strong)"
              strokeWidth="2.5"
              strokeLinejoin="round"
              className="transition-all duration-300"
            />
          )}

          {/* نقاط المهارات التفاعلية والرؤوس */}
          {skillCoords.map((coord, idx) => {
            const isHovered = hoverIndex === idx;
            const skill = skills[idx]!;

            // تحديد موقع تسمية المهارة خارج الحلقة
            const labelCoord = getCoordinates(1.22, idx);

            return (
              <g
                key={idx}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIndex(idx)}
                tabIndex={0}
                role="button"
                aria-label={`${skill.skillName}: ${skill.score}%`}
              >
                {/* منطقة حساسية الماوس */}
                <circle cx={coord.x} cy={coord.y} r="14" fill="transparent" />

                {/* نقطة الرأس */}
                <circle
                  cx={coord.x}
                  cy={coord.y}
                  r={isHovered ? '6' : '4'}
                  fill={
                    skill.status === 'mastered'
                      ? 'var(--color-highlighter)'
                      : skill.status === 'in_progress'
                      ? 'var(--color-secondary)'
                      : 'var(--color-surface-container-highest)'
                  }
                  stroke="var(--color-surface-container-lowest)"
                  strokeWidth="2"
                  className="transition-transform duration-150"
                />

                {/* نص المهارة حول المحيط */}
                <text
                  x={labelCoord.x}
                  y={labelCoord.y + 3}
                  textAnchor="middle"
                  className={`text-[10px] font-medium transition-colors ${
                    isHovered
                      ? 'fill-primary font-bold'
                      : 'fill-[var(--color-on-surface)]'
                  }`}
                >
                  {skill.skillName}
                </text>
              </g>
            );
          })}
        </svg>

        {/* نافذة تفاصيل المهارة (Tooltip) */}
        {activeSkill && hoverIndex !== null && (
          <div
            className="pointer-events-none absolute z-10 rounded-lg border border-outline-variant bg-surface-container-lowest p-3 text-xs shadow-md"
            style={{
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              minWidth: '160px',
            }}
          >
            <p className="font-bold text-on-surface">{activeSkill.skillName}</p>
            <div className="mt-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">درجة الإتقان:</span>
                <span className="tabular font-bold text-secondary-strong">{activeSkill.score}%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-on-surface-variant">الدروس المكتملة:</span>
                <span className="tabular text-on-surface">
                  {activeSkill.lessonsCompleted} من {activeSkill.totalLessons}
                </span>
              </div>
              <div className="flex items-center justify-between pt-1 border-t border-outline-variant">
                <span className="text-on-surface-variant">الحالة:</span>
                <span
                  className={
                    activeSkill.status === 'mastered'
                      ? 'chip chip-mastery !px-1.5 !py-0'
                      : activeSkill.status === 'in_progress'
                      ? 'chip chip-progress !px-1.5 !py-0'
                      : 'chip !px-1.5 !py-0'
                  }
                >
                  {activeSkill.status === 'mastered'
                    ? 'متقن'
                    : activeSkill.status === 'in_progress'
                    ? 'قيد التعلّم'
                    : 'لم يبدأ بعد'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* وسيلة الإيضاح */}
      <div className="mt-auto flex flex-wrap items-center justify-center gap-4 border-t border-outline-variant pt-3 text-xs text-on-surface-variant">
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-highlighter" />
          <span>متقن (80%+)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-secondary" />
          <span>قيد التعلّم (50-79%)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-surface-container-highest" />
          <span>يحتاج تركيز (&lt;50%)</span>
        </div>
      </div>
    </div>
  );
}
