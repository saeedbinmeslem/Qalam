'use client';

/**
 * @file code-exercise-runner.tsx
 * @description واجهة حل التمرين العملي البرمجي (PRD-15 — Python & C++):
 *  - تحمّل محرر Monaco Editor الرسمي عبر CDN (مع ارتداد سلس لمحرر نصي monospace عند عدم توفر الشبكة).
 *  - تعزل اتجاه الكود بـ `dir="ltr"` داخل الصفحة العربية RTL.
 *  - تعرض نتيجة كل حالة اختبار (مع حماية الاختبارات المخفية)، وتصنيف الخطأ بالعربية، واقتراح وكيل التعلّم الفوري.
 */
import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import {
  EXERCISE_VERDICT_LABELS,
  getErrorCategoryLabel,
  type ExerciseLanguage,
  type ExerciseTestCase,
} from '@qalam/domain';
import { submitExerciseAction, type ExerciseSubmitState } from '../app/practice/[exerciseId]/actions';

interface MonacoEditorInstance {
  getValue(): string;
  onDidChangeModelContent(listener: () => void): { dispose(): void };
  dispose(): void;
}

interface MonacoGlobal {
  editor: {
    setTheme(themeName: string): void;
    create(
      container: HTMLElement,
      options: {
        value: string;
        language: string;
        theme: string;
        automaticLayout: boolean;
        minimap: { enabled: boolean };
        fontSize: number;
        scrollBeyondLastLine: boolean;
      },
    ): MonacoEditorInstance;
  };
}

function isDarkThemeActive(): boolean {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark') return true;
  if (attr === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

declare global {
  interface Window {
    require?: {
      config: (opts: { paths: Record<string, string> }) => void;
      (deps: string[], callback: () => void): void;
    };
    monaco?: MonacoGlobal;
  }
}

let monacoPromise: Promise<MonacoGlobal | null> | null = null;

function loadMonaco(): Promise<MonacoGlobal | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.monaco?.editor) return Promise.resolve(window.monaco);
  if (monacoPromise) return monacoPromise;

  monacoPromise = new Promise<MonacoGlobal | null>((resolve) => {
    const timer = window.setTimeout(() => resolve(null), 10_000);
    const finish = () => {
      window.clearTimeout(timer);
      resolve(window.monaco ?? null);
    };

    const bootRequire = () => {
      if (!window.require) {
        finish();
        return;
      }
      window.require.config({
        paths: { vs: 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs' },
      });
      window.require(['vs/editor/editor.main'], () => finish());
    };

    const existing = document.querySelector('script[data-qalam-monaco]');
    if (existing) {
      existing.addEventListener('load', bootRequire, { once: true });
      existing.addEventListener('error', () => finish(), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs/loader.js';
    script.async = true;
    script.dataset.qalamMonaco = '1';
    script.onload = bootRequire;
    script.onerror = () => finish();
    document.head.appendChild(script);
  });

  return monacoPromise;
}

const agentActionLabels: Record<string, string> = {
  proceed: 'تقدّم للدرس التالي',
  retake_quiz: 'إعادة الاختبار',
  review_lesson: 'مراجعة الدرس',
  alternative_lesson: 'درس بديل',
  spaced_review: 'مراجعة متباعدة',
};

export function CodeExerciseRunner({
  exerciseId,
  pathId,
  lessonId,
  language,
  starterCode,
  publicTestCases,
  totalTestCount,
  evaluatorConfigured,
}: {
  exerciseId: string;
  pathId: string;
  lessonId: string;
  language: ExerciseLanguage;
  starterCode: string;
  publicTestCases: readonly ExerciseTestCase[];
  totalTestCount: number;
  evaluatorConfigured: boolean;
}) {
  const [code, setCode] = useState(starterCode);
  const [monacoReady, setMonacoReady] = useState(false);
  const [state, action, pending] = useActionState<ExerciseSubmitState, FormData>(
    submitExerciseAction,
    {},
  );
  const editorHostRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<MonacoEditorInstance | null>(null);

  useEffect(() => {
    let active = true;
    let subscription: { dispose(): void } | null = null;
    let observer: MutationObserver | null = null;

    void loadMonaco().then((monaco) => {
      if (!active || !monaco || !editorHostRef.current) return;
      const instance = monaco.editor.create(editorHostRef.current, {
        value: starterCode,
        language: language === 'cpp' ? 'cpp' : 'python',
        theme: isDarkThemeActive() ? 'vs-dark' : 'vs',
        automaticLayout: true,
        minimap: { enabled: false },
        fontSize: 14,
        scrollBeyondLastLine: false,
      });
      subscription = instance.onDidChangeModelContent(() => {
        setCode(instance.getValue());
      });
      observer = new MutationObserver(() => {
        monaco.editor.setTheme(isDarkThemeActive() ? 'vs-dark' : 'vs');
      });
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      editorRef.current = instance;
      setMonacoReady(true);
    });

    return () => {
      active = false;
      observer?.disconnect();
      subscription?.dispose();
      editorRef.current?.dispose();
      editorRef.current = null;
    };
  }, [language, starterCode]);

  const errorCategoryLabel = getErrorCategoryLabel(
    state.evaluation?.diagnostics.detectedErrorCategory,
  );
  const hiddenCount = Math.max(0, totalTestCount - publicTestCases.length);

  return (
    <div className="space-y-6">
      {!evaluatorConfigured ? (
        <p
          role="note"
          className="rounded-md border border-outline-variant border-s-4 border-s-highlighter bg-tertiary-container p-4 text-sm text-on-tertiary-container"
        >
          محرّك التقييم المعزول (`services/evaluator`) غير مرتبط حاليًا (`EVALUATOR_URL` غير مضبوط).
          يمكنك كتابة الحل ومراجعة الحالات هنا، وعند تشغيل خدمة Docker ستظهر نتائج التنفيذ الفوري مباشرة.
          لا يُنفَّذ كود الطالب داخل خادم Next.js أبدًا.
        </p>
      ) : null}

      <form action={action} className="space-y-4">
        <input type="hidden" name="exerciseId" value={exerciseId} />
        <input type="hidden" name="studentCode" value={code} />

        <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest">
          <div className="flex items-center justify-between border-b border-outline-variant bg-surface-container-low px-4 py-2 text-xs text-on-surface-variant">
            <span className="font-semibold text-on-surface">
              محرر الكود — {language === 'cpp' ? 'C++20' : 'Python 3.12'}
            </span>
            <span>{monacoReady ? 'Monaco Editor' : 'محرر نصي (جارٍ تحميل Monaco…)'}</span>
          </div>

          <div
            ref={editorHostRef}
            dir="ltr"
            className={monacoReady ? 'h-80 w-full' : 'hidden'}
            aria-label="محرر Monaco البرمجي"
          />

          {!monacoReady ? (
            <textarea
              dir="ltr"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              rows={12}
              spellCheck={false}
              aria-label="محرر الشفرة المصدرية"
              className="block w-full bg-surface-container-lowest p-4 font-mono text-sm leading-6 text-on-surface focus:outline-none"
            />
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending || !evaluatorConfigured} className="btn-filled">
            {pending ? 'جارٍ التشغيل والتقييم المعزول…' : 'شغّل وقيّم الحل'}
          </button>
          <span className="text-xs text-on-surface-variant">
            الاختبارات: {publicTestCases.length} ظاهرة
            {hiddenCount > 0 ? ` · ${hiddenCount} مخفية للتقييم العادل` : ''}
          </span>
        </div>
      </form>

      {state.error ? (
        <p role="alert" className="rounded-md bg-error-container p-4 text-sm text-on-error-container">
          {state.error}
        </p>
      ) : null}

      {state.evaluation ? (
        <section aria-live="polite" className="space-y-4">
          <div
            className={`rounded-md border p-4 ${
              state.evaluation.verdict === 'accepted'
                ? 'border-secondary bg-secondary-container text-on-secondary-container'
                : 'border-error/40 bg-error-container/30 text-on-surface'
            }`}
          >
            <p className="font-display text-title font-semibold">
              {EXERCISE_VERDICT_LABELS[state.evaluation.verdict]}
            </p>
            <p className="mt-1 text-sm">
              اجتزت {state.evaluation.summary.passedTests} من {state.evaluation.summary.totalTests} حالات اختبار
            </p>
          </div>

          {errorCategoryLabel || state.evaluation.diagnostics.hintArabic ? (
            <div className="card-outlined border-s-4 border-s-highlighter p-4">
              {errorCategoryLabel ? (
                <p className="text-sm font-semibold text-on-surface">
                  تصنيف الخطأ: <span className="text-primary">{errorCategoryLabel}</span>
                </p>
              ) : null}
              {state.evaluation.diagnostics.hintArabic ? (
                <p className="mt-1 text-sm text-on-surface-variant">
                  {state.evaluation.diagnostics.hintArabic}
                </p>
              ) : null}
            </div>
          ) : null}

          {!state.evaluation.compilation.success && state.evaluation.compilation.compilerOutput ? (
            <div className="card-outlined p-4">
              <p className="mb-2 text-xs font-semibold text-on-surface-variant">مخرجات المترجم / فحص الصياغة</p>
              <pre dir="ltr" className="overflow-x-auto whitespace-pre-wrap rounded bg-surface-container-low p-3 font-mono text-xs text-on-surface">
                {state.evaluation.compilation.compilerOutput}
              </pre>
            </div>
          ) : null}

          {state.evaluation.testResults.length > 0 ? (
            <div className="card-outlined p-4">
              <h3 className="mb-3 font-display text-base font-semibold text-on-surface">تفاصيل الاختبارات</h3>
              <ul className="divide-y divide-outline-variant text-sm">
                {state.evaluation.testResults.map((tr, i) => (
                  <li key={tr.testCaseId} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <span className="font-medium text-on-surface">حالة الاختبار {i + 1}</span>
                    <span className={tr.verdict === 'passed' ? 'chip chip-primary' : 'chip chip-warn'}>
                      {tr.verdict === 'passed' ? 'نجح ✓' : tr.verdict}
                    </span>
                    {tr.diff ? (
                      <pre dir="ltr" className="w-full overflow-x-auto rounded bg-surface-container-low px-3 py-2 font-mono text-xs text-on-surface-variant">
                        {tr.diff}
                      </pre>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {state.advice ? (
            <div className="card-filled border-s-4 border-s-violet p-5">
              <span className="chip chip-ai">
                توصية وكيل التعلّم: {agentActionLabels[state.advice.decision.action] ?? state.advice.decision.action}
              </span>
              <p className="mt-3 text-sm leading-7 text-on-surface">{state.advice.decision.reason}</p>
              <Link
                href={`/paths/${pathId}/lessons/${state.advice.decision.alternativeLessonId ?? lessonId}`}
                className="btn-outlined btn-sm mt-4"
              >
                افتح الدرس المقترح
              </Link>
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="card-outlined p-4">
        <h3 className="mb-3 font-display text-base font-semibold text-on-surface">أمثلة الاختبار الظاهرة</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {publicTestCases.map((tc, i) => (
            <div key={tc.id} className="rounded-md bg-surface-container-low p-3 text-xs">
              <p className="mb-1.5 font-semibold text-on-surface">مثال {i + 1}</p>
              <p className="text-on-surface-variant">الإدخال:</p>
              <pre dir="ltr" className="mt-0.5 rounded bg-surface-container-lowest p-2 font-mono text-on-surface">
                {tc.input || '(فارغ)'}
              </pre>
              <p className="mt-2 text-on-surface-variant">المخرج المتوقع:</p>
              <pre dir="ltr" className="mt-0.5 rounded bg-surface-container-lowest p-2 font-mono text-on-surface">
                {tc.expectedOutput}
              </pre>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
