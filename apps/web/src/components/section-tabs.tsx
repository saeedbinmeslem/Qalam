/**
 * @file section-tabs.tsx
 * @description شريط تبويبات فرعي لمجموعات التنقل الأربع (استكشف، تدرّب، تقدّمي).
 * مكوّن عرض بحت من الخادم: يستقبل المسار النشط ويُبرز التبويب بـ aria-current="page" دون JS في المتصفح.
 */
import Link from 'next/link';
import { pageWidth } from './ui';

export interface SectionTabItem {
  href: string;
  label: string;
  /** وسم قصير بجانب التبويب (مثل «قريبًا») */
  badge?: string;
}

export const EXPLORE_TABS: readonly SectionTabItem[] = [
  { href: '/paths', label: 'المسارات' },
  { href: '/library', label: 'مكتبة الدروس' },
  { href: '/concepts', label: 'خريطة المفاهيم' },
];

export const PRACTICE_TABS: readonly SectionTabItem[] = [
  { href: '/review', label: 'المراجعة' },
  { href: '/practice', label: 'التمارين العملية', badge: 'MVP' },
];

export const PROGRESS_TABS: readonly SectionTabItem[] = [
  { href: '/achievements', label: 'إنجازاتي' },
  { href: '/profile/plans', label: 'سجل خططي' },
];

export function SectionTabs({
  tabs,
  activeHref,
  label,
}: {
  tabs: readonly SectionTabItem[];
  activeHref: string;
  label: string;
}) {
  return (
    <nav
      aria-label={label}
      className="border-b border-outline-variant bg-surface-container-lowest"
    >
      <div className={`${pageWidth} flex items-center gap-1 overflow-x-auto`}>
        {tabs.map((tab) => {
          const active = tab.href === activeHref;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset ${
                active
                  ? 'border-primary font-semibold text-primary'
                  : 'border-transparent font-medium text-on-surface-variant hover:border-outline hover:text-on-surface'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge ? (
                <span className="chip chip-warn px-2 py-0 text-[0.65rem] leading-5">
                  {tab.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
