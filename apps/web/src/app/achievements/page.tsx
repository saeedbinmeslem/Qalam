/**
 * @file page.tsx
 * @description صفحة «إنجازاتي»: لوحة تحليلات وإحصاءات الطالب المتقدمة في منصة قلم.
 * تعرض مؤشرات الأداء، الرسوم البيانية التفاعلية الخمسة، مسارات التعلّم، نقاط القوة والضعف، وسجل النشاط.
 */

import Link from 'next/link';
import { getAuth } from '../../composition/auth';
import { getContainer } from '../../composition/container';
import { PROGRESS_TABS, SectionTabs } from '../../components/section-tabs';
import { EmptyState, PageHeader, pageWidth } from '../../components/ui';
import { AchievementsDashboard } from '../../components/achievements/achievements-dashboard';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'إنجازاتي — قلم' };

export default async function AchievementsPage() {
  const user = await (await getAuth()).getCurrentUser.execute();

  if (!user) {
    return (
      <div className={`${pageWidth} py-20`}>
        <EmptyState
          title="سجّل الدخول لعرض لوحة إنجازاتك"
          body="تتيح لك لوحة إنجازاتي متابعة مسار تطورك التعليمي، تحليل نتائج اختباراتك، واكتشاف نقاط القوة والضعف من خلال رسوم بيانية تفاعلية دقيقة."
          action={
            <Link href="/login?next=/achievements" className="btn-filled">
              تسجيل الدخول
            </Link>
          }
        />
      </div>
    );
  }

  const { getStudentAchievements } = await getContainer();
  const achievements = await getStudentAchievements.execute({ userId: user.id });

  const hasActivity = achievements.stats.completedLessons > 0 || achievements.stats.totalEnrolledPaths > 0;

  return (
    <>
      <PageHeader
        eyebrow="تقدّمي"
        title="إنجازاتي التعليمية"
        description="راقب تقدمك التعليمي، قيّم أداءك، واكتشف نقاط قوتك ومسار تطورك عبر الزمن."
        crumbs={[{ label: 'الرئيسية', href: '/' }, { label: 'إنجازاتي' }]}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/paths" className="btn-filled">
              استكشف المسارات
            </Link>
            <Link href="/dashboard" className="btn-tonal">
              مركز اليوم
            </Link>
          </div>
        }
      />
      <SectionTabs tabs={PROGRESS_TABS} activeHref="/achievements" label="أقسام التقدّم" />

      <div className={`${pageWidth} py-10 space-y-10`}>
        {!hasActivity && (
          <div className="card-filled border-s-4 border-s-secondary-strong p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-display text-title text-on-surface">أهلاً بك في لوحة إنجازاتك الشخصية!</p>
                <p className="text-body mt-1 text-on-surface-variant">
                  لم تسجل أي نشاط تعليمي بعد. ابدأ بمشاهدة الدروس وخوض الاختبارات التقييمية لتبدأ الرسوم البيانية والإحصاءات بالظهور هنا فوراً.
                </p>
              </div>
              <Link href="/paths" className="btn-filled shrink-0">
                ابدأ مسارك الأول ‹
              </Link>
            </div>
          </div>
        )}

        <AchievementsDashboard data={achievements} />
      </div>
    </>
  );
}
