import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LessonWorkspaceTabs, OpenWorkspaceTabLink, getNextTabIndex } from './lesson-workspace-tabs';

describe('getNextTabIndex', () => {
  it('يتنقل بالأسهم في RTL حيث ArrowLeft للتالي وArrowRight للسابق مع الالتفاف', () => {
    expect(getNextTabIndex('ArrowLeft', 0, 3, true)).toBe(1);
    expect(getNextTabIndex('ArrowLeft', 2, 3, true)).toBe(0);
    expect(getNextTabIndex('ArrowRight', 0, 3, true)).toBe(2);
    expect(getNextTabIndex('ArrowRight', 2, 3, true)).toBe(1);
  });

  it('يتنقل بالأسهم في LTR وبالأزرار Home وEnd', () => {
    expect(getNextTabIndex('ArrowRight', 0, 3, false)).toBe(1);
    expect(getNextTabIndex('ArrowLeft', 0, 3, false)).toBe(2);
    expect(getNextTabIndex('Home', 2, 3, true)).toBe(0);
    expect(getNextTabIndex('End', 0, 3, true)).toBe(2);
    expect(getNextTabIndex('Enter', 0, 3, true)).toBeNull();
  });
});

describe('LessonWorkspaceTabs', () => {
  const baseProps = {
    initialTab: 'summary' as const,
    hasSummaryError: false,
    quizRequired: false,
    quizCount: 3,
    quizPassed: false,
    summaryPanel: createElement('p', null, 'محتوى الملخص'),
    askPanel: createElement('p', null, 'محتوى اسأل قلم'),
    quizPanel: createElement('p', null, 'محتوى الاختبار'),
  };

  it('يعرض خصائص ARIA كاملة ويبقي اللوحات غير النشطة مثبّتة بسمة hidden', () => {
    const html = renderToStaticMarkup(createElement(LessonWorkspaceTabs, baseProps));
    expect(html).toContain('role="tablist"');
    expect(html.match(/role="tab"/g)?.length).toBe(3);
    expect(html.match(/role="tabpanel"/g)?.length).toBe(3);
    expect(html).toContain('aria-selected="true"');
    expect(html.match(/aria-selected="false"/g)?.length).toBe(2);
    expect(html.match(/\bhidden=""/g)?.length).toBe(2);
    expect(html).toContain('الملخص');
    expect(html).toContain('اسأل قلم');
    expect(html).toContain('اختبر فهمك');
    expect(html).toContain('>3<');
  });

  it('يعرض شارة الاجتياز ومؤشر خطأ التلخيص ويفتح التبويب المبدئي الصحيح', () => {
    const passedHtml = renderToStaticMarkup(
      createElement(LessonWorkspaceTabs, {
        ...baseProps,
        initialTab: 'quiz',
        quizPassed: true,
        hasSummaryError: true,
      }),
    );
    expect(passedHtml).toContain('تم الاجتياز (3)');
    expect(passedHtml).toContain('aria-label="يوجد خطأ في التلخيص"');
  });
});

describe('OpenWorkspaceTabLink', () => {
  it('يرسم رابطًا تدريجيًا إلى مرسى الاختبار', () => {
    const html = renderToStaticMarkup(
      createElement(OpenWorkspaceTabLink, { tab: 'quiz', targetId: 'quiz-section', className: 'btn-filled', children: 'اختبر فهمك' }),
    );
    expect(html).toContain('href="#quiz-section"');
    expect(html).toContain('class="btn-filled"');
    expect(html).toContain('اختبر فهمك');
  });
});
