'use client';
/**
 * @file achievements-dashboard.tsx
 * @description الحاوية الرئيسية التفاعلية للوحة إنجازات وتحليلات الطالب في منصة قلم.
 */

import type { StudentAchievements } from '@qalam/domain';
import { StatCards } from './stat-cards';
import { MainProgressChart } from './main-progress-chart';
import { ActivityBarChart } from './activity-bar-chart';
import { RadarChart } from './radar-chart';
import { DonutChart } from './donut-chart';
import { QuizTrendChart } from './quiz-trend-chart';
import { EnrolledPaths } from './enrolled-paths';
import { StrengthsWeaknesses } from './strengths-weaknesses';
import { ActivityTimeline } from './activity-timeline';

interface AchievementsDashboardProps {
  data: StudentAchievements;
}

export function AchievementsDashboard({ data }: AchievementsDashboardProps) {
  const { stats, charts, enrolledPaths, analysis, recentActivities } = data;

  return (
    <div className="space-y-10">
      {/* 1. بطاقات الإحصاءات العلوية */}
      <StatCards stats={stats} />

      {/* 2. الصف الأول من المخططات: المخطط الرئيسي للتقدم الزمني + مخطط دونات توزيع المسارات */}
      <section aria-label="تحليلات التقدم وإنجاز المسارات" className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <MainProgressChart data={charts.progressOverTime} />
        </div>
        <div className="lg:col-span-1">
          <DonutChart distribution={charts.pathDistribution} />
        </div>
      </section>

      {/* 3. الصف الثاني من المخططات: نشاط التعلّم بالأعمدة + خريطة إتقان المهارات الرادارية */}
      <section aria-label="نشاط التعلّم وإتقان المهارات" className="grid gap-6 lg:grid-cols-2">
        <div>
          <ActivityBarChart data={charts.learningActivity} />
        </div>
        <div>
          <RadarChart skills={charts.skillsMastery} />
        </div>
      </section>

      {/* 4. مخطط اتجاه أداء الاختبارات القصيرة */}
      <section aria-label="اتجاه أداء الاختبارات">
        <QuizTrendChart data={charts.quizPerformance} />
      </section>

      {/* 5. تحليل نقاط القوة والضعف والتوصيات الذكية */}
      <StrengthsWeaknesses analysis={analysis} />

      {/* 6. تفاصيل تقدم المسارات المسجلة */}
      <EnrolledPaths paths={enrolledPaths} />

      {/* 7. سجل النشاط الزمني الأخير */}
      <ActivityTimeline activities={recentActivities} />
    </div>
  );
}
