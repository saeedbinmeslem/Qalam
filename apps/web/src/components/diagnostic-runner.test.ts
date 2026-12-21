import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  DiagnosticRunner,
  clearQuestionAnswer,
  getDiagnosticProgress,
  getSubmittableAnswers,
  setQuestionAnswer,
} from './diagnostic-runner';

const sampleQuestions = [
  { id: 'q1', prompt: 'ما هو البت؟', choices: ['أصغر وحدة بيانات', 'وحدة قياس سرعة', 'نوع ذاكرة'] },
  { id: 'q2', prompt: 'كم بتًا في البايت؟', choices: ['4', '8', '16'] },
  { id: 'q3', prompt: 'ما النظام الثنائي؟', choices: ['أساس 2', 'أساس 8', 'أساس 10'] },
];

describe('دوال حالة DiagnosticRunner', () => {
  it('تحفظ الإجابة وتمسحها عند «لا أعرف» دون المساس ببقية الأسئلة', () => {
    const answered = setQuestionAnswer(setQuestionAnswer({}, 'q1', 1), 'q2', 0);
    expect(answered).toEqual({ q1: 1, q2: 0 });
    const cleared = clearQuestionAnswer(answered, 'q1');
    expect(cleared).toEqual({ q2: 0 });
    expect('q1' in cleared).toBe(false);
    // مسح سؤال غير مجاب لا يضيفه ولا يغيّر الباقي
    expect(clearQuestionAnswer(cleared, 'q3')).toEqual({ q2: 0 });
  });

  it('تحسب خطوة ونسبة التقدم بدقة وتقيّد الحدود', () => {
    expect(getDiagnosticProgress(0, 15)).toEqual({ step: 1, percent: 7 });
    expect(getDiagnosticProgress(2, 15)).toEqual({ step: 3, percent: 20 });
    expect(getDiagnosticProgress(14, 15)).toEqual({ step: 15, percent: 100 });
    expect(getDiagnosticProgress(99, 3)).toEqual({ step: 3, percent: 100 });
    expect(getDiagnosticProgress(-5, 3)).toEqual({ step: 1, percent: 33 });
    expect(getDiagnosticProgress(0, 0)).toEqual({ step: 0, percent: 0 });
  });

  it('ترسل فقط الأعداد الصحيحة غير السالبة', () => {
    expect(
      getSubmittableAnswers({
        q1: 0,
        q2: 2,
        q3: -1,
        q4: 1.5,
        q5: Number.NaN,
      }),
    ).toEqual([
      ['q1', 0],
      ['q2', 2],
    ]);
  });
});

describe('DiagnosticRunner (العرض المبدئي)', () => {
  const noopAction = async () => {};

  it('يعرض سؤالًا واحدًا فقط مع شريط تقدم وزر «لا أعرف» وأزرار السابق/التالي دون حقول q_ قبل السؤال الأخير', () => {
    const html = renderToStaticMarkup(
      createElement(DiagnosticRunner, { pathId: 'path-1', questions: sampleQuestions, action: noopAction }),
    );
    // السؤال الأول فقط معروض، والثاني والثالث غير معروضين
    expect(html).toContain('ما هو البت؟');
    expect(html).not.toContain('كم بتًا في البايت؟');
    expect(html).not.toContain('ما النظام الثنائي؟');
    // شريط التقدم والخطوة
    expect(html).toContain('السؤال 1 من 3');
    expect(html).toContain('33%');
    expect(html).toContain('role="progressbar"');
    // زر «لا أعرف — تخطَّ هذا السؤال» وأزرار التنقل
    expect(html).toContain('لا أعرف — تخطَّ هذا السؤال');
    expect(html).toContain('السابق');
    expect(html).toContain('التالي');
    expect(html).not.toContain('تسليم الاختبار');
    // لا توجد حقول q_ مخفية قبل الوصول لخطوة التسليم، وراديو السؤال يستخدم choice_
    expect(html).not.toContain('name="q_');
    expect(html).toContain('name="choice_q1"');
    expect(html).toContain('name="pathId"');
    // شريط التنقل السريع بين الأسئلة
    expect(html).toContain('التنقل السريع بين الأسئلة');
    expect(html).toContain('aria-current="step"');
  });

  it('عند وجود سؤال واحد يعرض زر «تسليم الاختبار» مباشرة دون إرسال أسئلة غير مجابة', () => {
    const html = renderToStaticMarkup(
      createElement(DiagnosticRunner, {
        pathId: 'path-1',
        questions: [sampleQuestions[0]!],
        action: noopAction,
      }),
    );
    expect(html).toContain('السؤال 1 من 1');
    expect(html).toContain('100%');
    expect(html).toContain('تسليم الاختبار');
    expect(html).toContain('لا أعرف — تخطَّ هذا السؤال');
    expect(html).not.toContain('name="q_');
    expect(html).not.toContain('التنقل السريع بين الأسئلة');
  });
});
