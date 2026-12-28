import { describe, expect, it } from 'vitest';
import { isNavItemActive } from './nav-links';
import { EXPLORE_TABS, PRACTICE_TABS, PROGRESS_TABS, SectionTabs } from './section-tabs';
import { renderToStaticMarkup } from 'react-dom/server';

const NAV = [
  { href: '/dashboard', label: 'اليوم', matchPrefixes: ['/dashboard', '/plan'] },
  { href: '/paths', label: 'استكشف', matchPrefixes: ['/paths', '/library', '/concepts'] },
  { href: '/review', label: 'تدرّب', matchPrefixes: ['/review', '/practice'] },
  { href: '/achievements', label: 'تقدّمي', matchPrefixes: ['/achievements', '/profile/plans'] },
];

describe('isNavItemActive (PRD-08 grouped navigation)', () => {
  it('activates اليوم on /dashboard and /plan', () => {
    expect(isNavItemActive('/dashboard', NAV[0]!)).toBe(true);
    expect(isNavItemActive('/plan', NAV[0]!)).toBe(true);
    expect(isNavItemActive('/paths', NAV[0]!)).toBe(false);
  });

  it('activates استكشف on /paths, /library, and /concepts sub-routes', () => {
    expect(isNavItemActive('/paths', NAV[1]!)).toBe(true);
    expect(isNavItemActive('/paths/p1/lessons/l1', NAV[1]!)).toBe(true);
    expect(isNavItemActive('/library', NAV[1]!)).toBe(true);
    expect(isNavItemActive('/concepts', NAV[1]!)).toBe(true);
    expect(isNavItemActive('/concepts/c1', NAV[1]!)).toBe(true);
  });

  it('activates تدرّب on /review and /practice', () => {
    expect(isNavItemActive('/review', NAV[2]!)).toBe(true);
    expect(isNavItemActive('/practice', NAV[2]!)).toBe(true);
  });

  it('activates تقدّمي on /achievements and /profile/plans but not /profile', () => {
    expect(isNavItemActive('/achievements', NAV[3]!)).toBe(true);
    expect(isNavItemActive('/profile/plans', NAV[3]!)).toBe(true);
    expect(isNavItemActive('/profile', NAV[3]!)).toBe(false);
  });
});

describe('SectionTabs (PRD-08)', () => {
  it('marks only the active tab with aria-current="page"', () => {
    const html = renderToStaticMarkup(
      SectionTabs({ tabs: EXPLORE_TABS, activeHref: '/library', label: 'أقسام الاستكشاف' }),
    );
    expect(html).toContain('aria-label="أقسام الاستكشاف"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain('href="/library"');
  });

  it('renders the MVP badge on التمارين العملية in PRACTICE_TABS', () => {
    const html = renderToStaticMarkup(
      SectionTabs({ tabs: PRACTICE_TABS, activeHref: '/review', label: 'أقسام التدريب' }),
    );
    expect(html).toContain('MVP');
    expect(html).toContain('المراجعة');
    expect(html).toContain('التمارين العملية');
  });

  it('renders progress tabs accurately', () => {
    const html = renderToStaticMarkup(
      SectionTabs({ tabs: PROGRESS_TABS, activeHref: '/profile/plans', label: 'أقسام التقدّم' }),
    );
    expect(html).toContain('إنجازاتي');
    expect(html).toContain('سجل خططي');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
  });
});
