'use client';

/**
 * @file lesson-workspace-tabs.tsx
 * @description تبويبات مساحة عمل الدرس المنقسمة (الملخص / اسأل قلم / اختبر فهمك).
 * إدارة التبويب النشط فقط (بلا منطق عمل): تُحفظ الحالة في معامل الرابط `?tab=` عبر `replaceState`،
 * وتُبقى اللوحات غير النشطة مثبّتة بسمة `hidden` حتى لا يضيع سؤال المتعلم أو إجابات الاختبار عند التبديل.
 * يدعم WAI-ARIA Tabs Pattern والتنقل بلوحة المفاتيح بالاتجاه RTL (`ArrowLeft` للتالي، `ArrowRight` للسابق).
 */
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';

export type LessonWorkspaceTabId = 'summary' | 'ask' | 'quiz';

export const TAB_ORDER: readonly LessonWorkspaceTabId[] = ['summary', 'ask', 'quiz'];
const TAB_EVENT = 'qalam:lesson-tab';

/** يحسب فهرس التبويب التالي عند ضغط أسهم لوحة المفاتيح مع احترام الاتجاه RTL/LTR */
export function getNextTabIndex(key: string, currentIndex: number, total: number, isRtl: boolean): number | null {
  if (total <= 0 || currentIndex < 0 || currentIndex >= total) return null;
  if (key === 'ArrowLeft') {
    // في RTL يكون الاتجاه البصري للتالي نحو اليسار
    return isRtl ? (currentIndex + 1) % total : (currentIndex - 1 + total) % total;
  }
  if (key === 'ArrowRight') {
    // في RTL يكون الاتجاه البصري للسابق نحو اليمين
    return isRtl ? (currentIndex - 1 + total) % total : (currentIndex + 1) % total;
  }
  if (key === 'Home') return 0;
  if (key === 'End') return total - 1;
  return null;
}

interface TabEventDetail {
  tab: LessonWorkspaceTabId;
  targetId?: string;
}

interface LessonWorkspaceTabsProps {
  initialTab: LessonWorkspaceTabId;
  /** عند وجود خطأ في التلخيص يُفتح تبويب «الملخص» تلقائيًا */
  hasSummaryError: boolean;
  /** عند التحويل الإلزامي لإتمام الاختبار يُفتح تبويب «اختبر فهمك» تلقائيًا */
  quizRequired: boolean;
  /** عدد الأسئلة المعتمدة للدرس (إن وُجدت تظهر كشارة عدد على التبويب) */
  quizCount: number;
  /** هل اجتاز المتعلم الاختبار بنسبة الاجتياز؟ */
  quizPassed: boolean;
  summaryPanel: ReactNode;
  askPanel: ReactNode;
  quizPanel: ReactNode;
}

function isTabId(value: string | null): value is LessonWorkspaceTabId {
  return value === 'summary' || value === 'ask' || value === 'quiz';
}

function syncUrlTab(nextTab: LessonWorkspaceTabId, targetId?: string) {
  const url = new URL(window.location.href);
  url.searchParams.set('tab', nextTab);
  if (targetId) {
    url.hash = targetId;
  } else if (nextTab !== 'quiz' && url.hash === '#quiz-section') {
    url.hash = '';
  }
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

function revealAndFocus(targetId?: string) {
  if (!targetId) return;
  requestAnimationFrame(() => {
    const el = document.getElementById(targetId);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const comfortablyVisible = rect.top >= 80 && rect.top <= window.innerHeight * 0.55;
    if (!comfortablyVisible) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    }
    el.focus({ preventScroll: true });
  });
}

export function LessonWorkspaceTabs({
  initialTab,
  hasSummaryError,
  quizRequired,
  quizCount,
  quizPassed,
  summaryPanel,
  askPanel,
  quizPanel,
}: LessonWorkspaceTabsProps) {
  const baseId = useId();
  const [activeTab, setActiveTab] = useState<LessonWorkspaceTabId>(initialTab);
  const tabRefs = useRef<Partial<Record<LessonWorkspaceTabId, HTMLButtonElement | null>>>({});

  const selectTab = useCallback((nextTab: LessonWorkspaceTabId, options?: { updateUrl?: boolean; targetId?: string }) => {
    setActiveTab(nextTab);
    if (options?.updateUrl !== false) {
      syncUrlTab(nextTab, options?.targetId);
    }
    if (options?.targetId) {
      revealAndFocus(options.targetId);
    }
  }, []);

  // فرض فتح تبويب «الملخص» عند وصول `summaryError`، و«اختبر فهمك» عند `quizRequired` (بما يشمل التنقل الناعم)
  useEffect(() => {
    if (hasSummaryError) {
      setActiveTab('summary');
    } else if (quizRequired) {
      setActiveTab('quiz');
    }
  }, [hasSummaryError, quizRequired]);

  // احترام الروابط القادمة بـ `#quiz-section` (مثل العودة من صفحة نتيجة الاختبار)
  useEffect(() => {
    const applyHash = () => {
      if (hasSummaryError) return;
      if (window.location.hash === '#quiz-section') {
        setActiveTab('quiz');
        revealAndFocus('quiz-section');
      }
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, [hasSummaryError]);

  // استقبال أمر فتح تبويب من أزرار العمود الرئيسي دون إعادة تحميل الصفحة أو تكرار حدث الفتح
  useEffect(() => {
    const onTabEvent = (event: Event) => {
      const detail = (event as CustomEvent<TabEventDetail>).detail;
      if (!detail || !isTabId(detail.tab)) return;
      selectTab(detail.tab, { updateUrl: true, targetId: detail.targetId });
    };
    window.addEventListener(TAB_EVENT, onTabEvent);
    return () => window.removeEventListener(TAB_EVENT, onTabEvent);
  }, [selectTab]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentTab: LessonWorkspaceTabId) => {
    const currentIndex = TAB_ORDER.indexOf(currentTab);
    const isRtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const nextIndex = getNextTabIndex(event.key, currentIndex, TAB_ORDER.length, isRtl);

    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = TAB_ORDER[nextIndex]!;
    selectTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const tabs: { id: LessonWorkspaceTabId; label: string; badge?: ReactNode; panel: ReactNode }[] = [
    {
      id: 'summary',
      label: 'الملخص',
      badge: hasSummaryError ? (
        <span aria-label="يوجد خطأ في التلخيص" className="inline-block size-2 rounded-full bg-error" />
      ) : null,
      panel: summaryPanel,
    },
    {
      id: 'ask',
      label: 'اسأل قلم',
      panel: askPanel,
    },
    {
      id: 'quiz',
      label: 'اختبر فهمك',
      badge:
        quizCount > 0 ? (
          quizPassed ? (
            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-secondary-container px-1.5 text-[11px] font-bold leading-5 text-on-secondary-container">
              ✓<span className="sr-only"> تم الاجتياز ({quizCount})</span>
            </span>
          ) : (
            <span className="tabular inline-flex min-w-5 items-center justify-center rounded-full bg-surface-container-high px-1.5 text-[11px] font-bold leading-5 text-on-surface-variant">
              {quizCount}
              <span className="sr-only"> أسئلة</span>
            </span>
          )
        ) : null,
      panel: quizPanel,
    },
  ];

  return (
    <section aria-label="أدوات التعلّم للدرس" className="card-outlined min-w-0">
      <div
        role="tablist"
        aria-label="أدوات الدرس"
        className="flex items-stretch gap-1 rounded-t-[calc(var(--radius-md)-1px)] border-b border-outline-variant bg-surface-container-low px-1.5 pt-1.5"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={isActive ? 0 : -1}
              onClick={() => selectTab(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, tab.id)}
              className={`relative flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-t-[var(--radius-sm)] px-2 py-2 text-xs font-semibold transition-colors duration-100 ease-[var(--ease-standard)] sm:px-3 sm:text-sm ${
                isActive
                  ? 'bg-surface-container-lowest text-primary after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-t-full after:bg-secondary-strong'
                  : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge}
            </button>
          );
        })}
      </div>

      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <div
            key={tab.id}
            role="tabpanel"
            id={`${baseId}-panel-${tab.id}`}
            aria-labelledby={`${baseId}-tab-${tab.id}`}
            hidden={!isActive}
            tabIndex={0}
            className="min-w-0 p-4 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-secondary-strong sm:p-5"
          >
            {tab.panel}
          </div>
        );
      })}
    </section>
  );
}

/**
 * رابط تدريجي لفتح تبويب محدد داخل مساحة العمل (مثل زر «اختبر فهمك لإتمام الدرس»)
 * دون إعادة تحميل الصفحة أو تسجيل حدث `lesson_opened` مرة أخرى.
 */
export function OpenWorkspaceTabLink({
  tab,
  targetId,
  className,
  children,
}: {
  tab: LessonWorkspaceTabId;
  targetId?: string;
  className?: string;
  children: ReactNode;
}) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    window.dispatchEvent(new CustomEvent<TabEventDetail>(TAB_EVENT, { detail: { tab, targetId } }));
  };

  const href = targetId ? `#${targetId}` : `?tab=${tab}`;
  return (
    <a href={href} onClick={handleClick} className={className}>
      {children}
    </a>
  );
}
