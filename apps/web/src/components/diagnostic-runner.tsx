'use client';

/**
 * @file diagnostic-runner.tsx
 * @description مشغّل الاختبار التشخيصي خطوة بخطوة (سؤال واحد في كل شاشة):
 * - شريط تقدم واضح: «السؤال X من Y» مع النسبة المئوية وشريط أرقام للقفز لأي سؤال ومراجعة الإجابات.
 * - خيارات كبيرة سهلة اللمس على الجوال ودعم لوحة المفاتيح عبر أزرار راديو أصلية.
 * - زر صريح «لا أعرف — تخطَّ هذا السؤال» يمسح أي اختيار سابق وينتقل للسؤال التالي (أو يؤكد الجاهزية للتسليم في السؤال الأخير).
 * - الإجابات تُحفظ في `useState` وتُرسَل في حقول `<input type="hidden" name="q_..." />` عند التسليم فقط للأسئلة المُجابة وحدها.
 */
import { useId, useRef, useState, type FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { formatCount } from './format';

export interface DiagnosticQuestionItem {
  id: string;
  prompt: string;
  choices: readonly string[];
}

interface DiagnosticRunnerProps {
  pathId: string;
  questions: readonly DiagnosticQuestionItem[];
  action: (formData: FormData) => Promise<void>;
}

/** يحفظ إجابة سؤال واحد دون المساس ببقية الإجابات */
export function setQuestionAnswer(
  answers: Readonly<Record<string, number>>,
  questionId: string,
  choiceIndex: number,
): Record<string, number> {
  return { ...answers, [questionId]: choiceIndex };
}

/** يمسح إجابة سؤال واحد بحيث لا يُرسل ضمن `q_<id>` عند التسليم */
export function clearQuestionAnswer(
  answers: Readonly<Record<string, number>>,
  questionId: string,
): Record<string, number> {
  if (!(questionId in answers)) return { ...answers };
  const next = { ...answers };
  delete next[questionId];
  return next;
}

/** حساب رقم السؤال الحالي ونسبة التقدم للعرض في شريط التقدم */
export function getDiagnosticProgress(currentIndex: number, total: number): { step: number; percent: number } {
  if (total <= 0) return { step: 0, percent: 0 };
  const clamped = Math.max(0, Math.min(total - 1, currentIndex));
  const step = clamped + 1;
  return { step, percent: Math.round((step / total) * 100) };
}

/** استخراج أزواج `[id, choiceIndex]` الصالحة فقط للإرسال في الحقول المخفية */
export function getSubmittableAnswers(answers: Readonly<Record<string, number>>): Array<[string, number]> {
  return Object.entries(answers).filter(([, value]) => Number.isInteger(value) && value >= 0);
}

function SubmitDiagnosticButton({ buttonRef }: { buttonRef: React.RefObject<HTMLButtonElement | null> }) {
  const { pending } = useFormStatus();
  return (
    <button
      ref={buttonRef}
      type="submit"
      disabled={pending}
      className="btn-filled min-h-11 w-full justify-center sm:w-auto"
    >
      {pending ? 'جارٍ تصحيح الاختبار…' : 'تسليم الاختبار'}
    </button>
  );
}

function unansweredText(count: number): string {
  return `${formatCount(count, 'سؤال واحد', 'سؤالان', 'أسئلة', 'سؤالًا')} بلا إجابة`;
}

export function DiagnosticRunner({ pathId, questions, action }: DiagnosticRunnerProps) {
  const total = questions.length;
  const headingId = useId();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [skippedIds, setSkippedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [lastSkippedNotice, setLastSkippedNotice] = useState(false);

  const legendRef = useRef<HTMLLegendElement | null>(null);
  const submitRef = useRef<HTMLButtonElement | null>(null);

  if (total === 0) return null;

  const safeIndex = Math.max(0, Math.min(total - 1, currentIndex));
  const question = questions[safeIndex]!;
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === total - 1;
  const selectedIndex = answers[question.id];
  const isSkipped = skippedIds.has(question.id) && selectedIndex === undefined;

  const { step, percent } = getDiagnosticProgress(safeIndex, total);
  const submittable = getSubmittableAnswers(answers);
  const answeredCount = submittable.length;
  const unansweredCount = total - answeredCount;

  const focusQuestionHeading = () => {
    requestAnimationFrame(() => {
      const el = legendRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < 72 || rect.top > window.innerHeight * 0.5) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
      }
      el.focus({ preventScroll: true });
    });
  };

  const goTo = (nextIndex: number) => {
    const clamped = Math.max(0, Math.min(total - 1, nextIndex));
    setCurrentIndex(clamped);
    setLastSkippedNotice(false);
    focusQuestionHeading();
  };

  const handleChoose = (choiceIndex: number) => {
    setAnswers((prev) => setQuestionAnswer(prev, question.id, choiceIndex));
    setSkippedIds((prev) => {
      if (!prev.has(question.id)) return prev;
      const next = new Set(prev);
      next.delete(question.id);
      return next;
    });
    setLastSkippedNotice(false);
  };

  const handleDontKnow = () => {
    setAnswers((prev) => clearQuestionAnswer(prev, question.id));
    setSkippedIds((prev) => {
      const next = new Set(prev);
      next.add(question.id);
      return next;
    });
    if (!isLast) {
      goTo(safeIndex + 1);
    } else {
      setLastSkippedNotice(true);
      requestAnimationFrame(() => submitRef.current?.focus());
    }
  };

  // منع التسليم المبكر بالخطأ عند ضغط Enter داخل خيارات سؤال قبل الأخير
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    if (!isLast) {
      event.preventDefault();
      goTo(safeIndex + 1);
    }
  };

  return (
    <form action={action} onSubmit={handleSubmit} className="mt-6 space-y-6">
      <input type="hidden" name="pathId" value={pathId} />
      {/* تُنشَأ حقول q_<id> عند خطوة التسليم فقط وللأسئلة المُجابة وحدها */}
      {isLast
        ? submittable.map(([questionId, value]) => (
            <input key={questionId} type="hidden" name={`q_${questionId}`} value={String(value)} />
          ))
        : null}

      {/* شريط التقدم الواضح */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 text-sm">
          <p className="font-semibold text-on-surface tabular" aria-live="polite">
            السؤال {step} من {total}
          </p>
          <span className="tabular font-semibold text-secondary-strong">{percent}%</span>
        </div>
        <div
          role="progressbar"
          aria-label={`التقدم في الاختبار التشخيصي: السؤال ${step} من ${total}`}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2.5 overflow-hidden rounded-full bg-surface-container-highest"
        >
          <div
            className="h-full rounded-full bg-secondary-strong transition-[width] duration-300 ease-[var(--ease-emphasized-decel)] motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="text-xs text-on-surface-variant tabular">
          أجبتَ عن {answeredCount} من {total}
          {skippedIds.size > 0 ? ` · تم تخطي ${skippedIds.size}` : ''}
        </p>
      </div>

      {/* أرقام الأسئلة للرجوع السريع وتعديل أي إجابة قبل التسليم */}
      {total > 1 ? (
        <nav aria-label="التنقل السريع بين الأسئلة" className="flex flex-wrap gap-1.5">
          {questions.map((q, idx) => {
            const isCurrent = idx === safeIndex;
            const hasAnswer = answers[q.id] !== undefined;
            const wasSkipped = skippedIds.has(q.id) && !hasAnswer;
            const stateLabel = hasAnswer ? 'تمت الإجابة' : wasSkipped ? 'تم التخطي' : 'لم يُجب بعد';
            const style = isCurrent
              ? 'border-primary bg-primary text-on-primary shadow-sm'
              : hasAnswer
                ? 'border-secondary-strong/50 bg-secondary-container text-on-secondary-container hover:border-secondary-strong'
                : wasSkipped
                  ? 'border-outline bg-surface-container-high text-on-surface-variant hover:border-on-surface'
                  : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:border-outline hover:bg-surface-container-low';
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => goTo(idx)}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`السؤال ${idx + 1} — ${stateLabel}`}
                className={`tabular inline-flex size-9 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border text-xs font-semibold transition-colors duration-100 ease-[var(--ease-standard)] ${style}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </nav>
      ) : null}

      {/* بطاقة السؤال الواحد */}
      <fieldset key={question.id} className="card-outlined p-5 sm:p-6" aria-describedby={isSkipped ? `${headingId}-skipped` : undefined}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <legend
            ref={legendRef}
            tabIndex={-1}
            className="font-display text-lg font-semibold leading-relaxed text-on-surface focus:outline-none sm:text-xl"
          >
            {step}. {question.prompt}
          </legend>
          {isSkipped ? (
            <span id={`${headingId}-skipped`} className="chip shrink-0">
              تم تخطي هذا السؤال
            </span>
          ) : null}
        </div>

        <div className="mt-5 space-y-2.5">
          {question.choices.map((choice, choiceIndex) => {
            const isSelected = selectedIndex === choiceIndex;
            return (
              <label
                key={choiceIndex}
                className={`flex min-h-[3.5rem] w-full cursor-pointer items-start gap-3.5 rounded-[var(--radius-md)] border p-4 text-base leading-relaxed transition-colors duration-100 ease-[var(--ease-standard)] has-[:focus-visible]:border-secondary-strong has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-secondary-strong/30 ${
                  isSelected
                    ? 'border-secondary-strong bg-secondary-container font-medium text-on-secondary-container'
                    : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline hover:bg-surface-container-low'
                }`}
              >
                <input
                  type="radio"
                  name={`choice_${question.id}`}
                  value={choiceIndex}
                  checked={isSelected}
                  onChange={() => handleChoose(choiceIndex)}
                  className="mt-1 size-5 shrink-0 cursor-pointer accent-secondary-strong"
                />
                <span className="min-w-0 flex-1">{choice}</span>
              </label>
            );
          })}
        </div>

        <div className="mt-5 border-t border-outline-variant pt-4">
          <button
            type="button"
            onClick={handleDontKnow}
            aria-pressed={isSkipped}
            className={`btn-outlined min-h-11 w-full justify-center sm:w-auto ${
              isSkipped ? 'border-on-surface bg-surface-container-high text-on-surface' : ''
            }`}
          >
            لا أعرف — تخطَّ هذا السؤال
          </button>
          {lastSkippedNotice ? (
            <p role="status" className="mt-3 text-sm text-on-surface-variant">
              تم مسح إجابتك وتخطي هذا السؤال. يمكنك تسليم الاختبار الآن أو العودة للسؤال السابق.
            </p>
          ) : null}
        </div>
      </fieldset>

      {/* ملخص هادئ قبل التسليم في السؤال الأخير */}
      {isLast ? (
        <p className="card-filled px-4 py-3 text-sm text-on-surface-variant tabular">
          جاهز للتسليم: أجبتَ عن <strong className="font-semibold text-on-surface">{answeredCount}</strong> من{' '}
          <strong className="font-semibold text-on-surface">{total}</strong>
          {unansweredCount > 0 ? ` (${unansweredText(unansweredCount)} — ستبقى دروسها في خطتك).` : '.'}
        </p>
      ) : null}

      {/* أزرار التنقل والتسليم */}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onClick={() => goTo(safeIndex - 1)}
          disabled={isFirst}
          className="btn-outlined min-h-11 w-full justify-center sm:w-auto"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-4 shrink-0 ltr:rotate-180"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 5l7 7-7 7" />
          </svg>
          السابق
        </button>

        {isLast ? (
          <SubmitDiagnosticButton buttonRef={submitRef} />
        ) : (
          <button
            type="button"
            onClick={() => goTo(safeIndex + 1)}
            className="btn-filled min-h-11 w-full justify-center sm:w-auto"
          >
            التالي
            <svg
              viewBox="0 0 24 24"
              className="size-4 shrink-0 ltr:rotate-180"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        )}
      </div>
    </form>
  );
}
