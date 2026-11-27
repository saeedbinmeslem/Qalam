'use client';
/**
 * @file stat-cards.tsx
 * @description بطاقات الإحصاءات العلوية للوحة الإنجازات (6 بطاقات رئيسية مع أيقونات ومؤشرات بصرية).
 */

import type { AchievementStats } from '@qalam/domain';

interface StatCardsProps {
  stats: AchievementStats;
}

export function StatCards({ stats }: StatCardsProps) {
  return (
    <section aria-label="إحصاءات الإنجازات الرئيسية" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {/* 1. التقدم العام */}
      <div className="card-filled relative overflow-hidden p-5 transition-all hover:shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-label text-on-surface-variant">التقدم العام</span>
          <span className="grid size-9 place-items-center rounded-lg bg-secondary-container text-secondary-strong">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <p className="tabular font-display text-3xl font-bold text-on-surface">{stats.overallProgressPercent}%</p>
          <span className="text-caption text-secondary-strong">إجمالي الإنجاز</span>
        </div>
        {/* شريط تقدم مصغر */}
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
          <div
            className="h-full rounded-full bg-secondary-strong transition-all duration-500"
            style={{ width: `${stats.overallProgressPercent}%` }}
          />
        </div>
      </div>

      {/* 2. المسارات المسجلة */}
      <div className="card-filled relative overflow-hidden p-5 transition-all hover:shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-label text-on-surface-variant">المسارات المسجلة</span>
          <span className="grid size-9 place-items-center rounded-lg bg-primary-container text-on-primary-container">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polygon points="12 2 2 7 12 12 22 7 12 2" />
              <polyline points="2 17 12 22 22 17" />
              <polyline points="2 12 12 17 22 12" />
            </svg>
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <p className="tabular font-display text-3xl font-bold text-on-surface">{stats.totalEnrolledPaths}</p>
          <span className="text-caption text-on-surface-variant">من {stats.totalEnrolledPaths + stats.notStartedPaths} متاح</span>
        </div>
        <p className="text-caption mt-2 text-on-surface-variant">
          {stats.inProgressPaths > 0 ? `${stats.inProgressPaths} قيد التعلّم حالياً` : 'لا توجد مسارات جارية'}
        </p>
      </div>

      {/* 3. المسارات المكتملة */}
      <div className="card-filled relative overflow-hidden p-5 transition-all hover:shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-label text-on-surface-variant">مسارات مكتملة</span>
          <span className="grid size-9 place-items-center rounded-lg bg-tertiary-container text-tertiary">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="7" />
              <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
            </svg>
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <p className="tabular font-display text-3xl font-bold text-on-surface">{stats.completedPaths}</p>
          <span className="chip chip-mastery !px-1.5 !py-0 !text-[0.65rem]">إتقان</span>
        </div>
        <p className="text-caption mt-2 text-on-surface-variant">
          {stats.completedPaths > 0 ? 'شهادات إتمام مستحقة' : 'أكمل مسارك الأول'}
        </p>
      </div>

      {/* 4. الدروس المكتملة */}
      <div className="card-filled relative overflow-hidden p-5 transition-all hover:shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-label text-on-surface-variant">دروس مكتملة</span>
          <span className="grid size-9 place-items-center rounded-lg bg-secondary-container text-secondary-strong">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
              <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            </svg>
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <p className="tabular font-display text-3xl font-bold text-on-surface">{stats.completedLessons}</p>
          <span className="text-caption text-on-surface-variant">من {stats.totalLessons} درس</span>
        </div>
        <p className="text-caption mt-2 text-secondary-strong">
          {stats.totalLessons > 0 ? `${Math.round((stats.completedLessons / stats.totalLessons) * 100)}% من بنك الدروس` : '—'}
        </p>
      </div>

      {/* 5. ساعات التعلّم */}
      <div className="card-filled relative overflow-hidden p-5 transition-all hover:shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-label text-on-surface-variant">وقت التعلّم</span>
          <span className="grid size-9 place-items-center rounded-lg bg-violet-container text-violet-strong">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <p className="tabular font-display text-3xl font-bold text-on-surface">
            {stats.totalLearningHours < 1 ? stats.totalLearningMinutes : stats.totalLearningHours}
          </p>
          <span className="text-caption text-on-surface-variant">
            {stats.totalLearningHours < 1 ? 'دقيقة' : 'ساعة'}
          </span>
        </div>
        <p className="text-caption mt-2 text-on-surface-variant">
          {stats.totalLearningMinutes > 0 ? `ما يعادل ${stats.totalLearningMinutes} دقيقة تركيز` : 'ابدأ درسك الأول'}
        </p>
      </div>

      {/* 6. السلسلة المتتالية (Streak) */}
      <div className="card-filled relative overflow-hidden p-5 transition-all hover:shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-label text-on-surface-variant">سلسلة التعلّم</span>
          <span className={`grid size-9 place-items-center rounded-lg ${stats.streakDays > 0 ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' : 'bg-surface-container text-on-surface-variant'}`}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d="M12 23c4.97 0 9-4.03 9-9 0-4.42-3.58-8-8-8-.28 0-.55.02-.82.05C11.5 7.82 11 9.85 11 12c0 1.66-1.34 3-3 3-1.07 0-2-.56-2.53-1.4C5.17 14.54 5 15.74 5 17c0 3.31 2.69 6 6 6z" />
            </svg>
          </span>
        </div>
        <div className="mt-3 flex items-baseline gap-2">
          <p className="tabular font-display text-3xl font-bold text-on-surface">{stats.streakDays}</p>
          <span className="text-caption text-on-surface-variant">أيام متتالية</span>
        </div>
        <p className="text-caption mt-2 font-medium">
          {stats.streakDays > 0 ? (
            <span className="text-amber-600 dark:text-amber-400">🔥 سلسلة نشطة! استمر</span>
          ) : (
            <span className="text-on-surface-variant">تعلم اليوم لبدء السلسلة</span>
          )}
        </p>
      </div>
    </section>
  );
}
