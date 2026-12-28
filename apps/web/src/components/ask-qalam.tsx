'use client';

/**
 * @file ask-qalam.tsx
 * @description «اسأل قلم» الحواري داخل صفحة الدرس (PRD-13 + PRD-12):
 *  - محادثة متعددة الأدوار (آخر 6 رسائل تُرسل للخادم) مع زر «محادثة جديدة».
 *  - 4 أزرار سريعة (تبسيط، مثال عملي، اختبرني، المصطلحات بالإنجليزية).
 *  - شريط ربط بأخطاء آخر اختبار للدرس (إن وُجدت).
 *  - تكامل تلقائي مع زر «اسأل عن هذه اللحظة (MM:SS)» عبر `useLessonPlayer`.
 */
import { useActionState, useEffect, useRef, useState } from 'react';
import { formatTimecode } from '@qalam/domain';
import { useLessonPlayer } from './lesson-player-controller';
import { InlinePending } from './inline-pending';
import { askLessonAction, type AskState } from '../app/paths/[pathId]/lessons/[lessonId]/ask-action';

type QuickIntent = 'explain_simply' | 'give_example' | 'quiz_me' | 'english_terms';

const QUICK_CHIPS: ReadonlyArray<{ intent: QuickIntent; label: string; prompt: string }> = [
  { intent: 'explain_simply', label: 'بسّط لي أكثر', prompt: 'بسّط لي الفكرة الأساسية في هذا الدرس.' },
  { intent: 'give_example', label: 'أعطني مثالًا عمليًا', prompt: 'أعطني مثالًا عمليًا يوضّح هذا الدرس.' },
  { intent: 'quiz_me', label: 'اختبرني بسؤال', prompt: 'اختبر فهمي بسؤال قصير من هذا الدرس.' },
  { intent: 'english_terms', label: 'المصطلحات بالإنجليزية', prompt: 'ما أبرز المصطلحات الإنجليزية في هذا الدرس ومعانيها؟' },
];

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  grounded?: boolean;
  atSeconds?: number;
}

export function AskQalam({
  pathId,
  lessonId,
  embedded = false,
  wrongQuizCount = 0,
}: {
  pathId: string;
  lessonId: string;
  embedded?: boolean;
  wrongQuizCount?: number;
}) {
  const player = useLessonPlayer();
  const [state, action, pending] = useActionState<AskState, FormData>(askLessonAction, {});
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [quickIntent, setQuickIntent] = useState<QuickIntent | ''>('');
  const [attachedSeconds, setAttachedSeconds] = useState<number | null>(null);
  const lastTurnRef = useRef<number>(0);
  const formRef = useRef<HTMLFormElement | null>(null);
  const submitIntentRef = useRef<QuickIntent | ''>('');

  // التقاط الطابع الزمني عند نقر المتعلم على «اسأل عن هذه اللحظة (MM:SS)»
  useEffect(() => {
    if (player && player.pendingAskSeconds !== null) {
      const sec = player.pendingAskSeconds;
      setAttachedSeconds(sec);
      setDraft((prev) => (prev.trim() ? prev : `اشرح ما يُقال عند الدقيقة [${formatTimecode(sec)}]`));
      player.clearPendingAskSeconds();
    }
  }, [player]);

  // دمج رد الخادم الجديد في سجل المحادثة
  useEffect(() => {
    if (!state.turnId || state.turnId === lastTurnRef.current) return;
    lastTurnRef.current = state.turnId;
    if (state.answer && state.question) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'user',
          content: state.question!,
          ...(state.atSeconds !== undefined ? { atSeconds: state.atSeconds } : {}),
        },
        {
          role: 'assistant',
          content: state.answer!,
          grounded: state.grounded === true,
        },
      ]);
      setFollowUps(state.followUps ?? []);
      setDraft('');
      setQuickIntent('');
      setAttachedSeconds(null);
      submitIntentRef.current = '';
    }
  }, [state]);

  const sendPreset = (prompt: string, intent: QuickIntent | '' = '') => {
    setDraft(prompt);
    setQuickIntent(intent);
    submitIntentRef.current = intent;
    requestAnimationFrame(() => {
      formRef.current?.requestSubmit();
    });
  };

  const resetChat = () => {
    setMessages([]);
    setFollowUps([]);
    setDraft('');
    setQuickIntent('');
    setAttachedSeconds(null);
    submitIntentRef.current = '';
  };

  const historyPayload = JSON.stringify(
    messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
  );

  return (
    <section
      className={embedded ? 'border-s-4 border-violet ps-4' : 'mt-10 max-w-[40rem] border-s-4 border-violet ps-5'}
      aria-labelledby="ask-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id="ask-title"
          tabIndex={-1}
          className={`font-display font-semibold text-on-surface focus:outline-none ${embedded ? 'text-lg' : 'text-xl'}`}
        >
          اسأل قلم عن هذا الدرس
        </h2>
        {messages.length > 0 ? (
          <button type="button" onClick={resetChat} className="btn-text btn-sm">
            محادثة جديدة
          </button>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-on-surface-variant">
        يجيبك من مادة الدرس فقط في محادثة مترابطة، فإن لم تكفِ أخبرك بصدق.
      </p>

      {wrongQuizCount > 0 ? (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            sendPreset(
              wrongQuizCount === 1
                ? 'أخطأتُ في سؤال واحد في آخر اختبار، اشرح لي الفكرة التي فاتتني من الدرس.'
                : `أخطأتُ في ${wrongQuizCount} أسئلة في آخر اختبار، اشرح لي الأفكار التي فاتتني من الدرس.`,
              'explain_simply',
            )
          }
          className="mt-3 inline-flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-outline-variant border-s-4 border-s-highlighter bg-surface-container-low px-3 py-2 text-start text-xs font-medium text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60"
        >
          <span>
            {wrongQuizCount === 1
              ? 'أخطأتَ في سؤال في آخر اختبار — اسأل قلم عنه'
              : `أخطأتَ في ${wrongQuizCount} أسئلة في آخر اختبار — اسأل قلم عنها`}
          </span>
          <span aria-hidden="true">←</span>
        </button>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-1.5" aria-label="اختصارات سريعة">
        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip.intent}
            type="button"
            disabled={pending}
            onClick={() => sendPreset(chip.prompt, chip.intent)}
            className="chip cursor-pointer transition-colors hover:bg-primary-container hover:text-on-primary-container disabled:opacity-60"
          >
            {chip.label}
          </button>
        ))}
      </div>

      {messages.length > 0 ? (
        <ol className="mt-4 max-h-80 space-y-3 overflow-y-auto pe-1" aria-label="سجل المحادثة">
          {messages.map((msg, i) => (
            <li
              key={i}
              className={
                msg.role === 'user'
                  ? 'ms-6 rounded-[var(--radius-sm)] bg-primary-container px-3.5 py-2.5 text-sm leading-7 text-on-primary-container'
                  : 'me-2 rounded-[var(--radius-sm)] border border-outline-variant bg-surface-container-lowest px-3.5 py-2.5 text-sm leading-7 text-on-surface'
              }
            >
              {msg.role === 'user' && msg.atSeconds !== undefined ? (
                <span dir="ltr" className="mb-1 inline-block rounded bg-surface-container-lowest/70 px-1.5 font-mono text-[11px] font-semibold">
                  [{formatTimecode(msg.atSeconds)}]
                </span>
              ) : null}
              <p className="whitespace-pre-line">{msg.content}</p>
              {msg.role === 'assistant' && msg.grounded === false ? (
                <p className="mt-2 text-xs text-on-surface-variant">
                  هذه الإجابة ليست من مادة الدرس؛ راجع الفيديو للتأكد.
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      ) : null}

      {followUps.length > 0 && !pending ? (
        <div className="mt-3 flex flex-wrap gap-1.5" aria-label="أسئلة متابعة مقترحة">
          {followUps.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendPreset(prompt, '')}
              className="btn-outlined btn-sm text-xs"
            >
              {prompt}
            </button>
          ))}
        </div>
      ) : null}

      {state.error ? (
        <p role="alert" className="mt-3 text-sm text-error">
          {state.error}
        </p>
      ) : null}

      <form ref={formRef} action={action} data-inline-loader className="mt-4 space-y-3">
        <input type="hidden" name="pathId" value={pathId} />
        <input type="hidden" name="lessonId" value={lessonId} />
        <input type="hidden" name="history" value={historyPayload} />
        <input type="hidden" name="quickIntent" value={quickIntent || submitIntentRef.current} />
        <input type="hidden" name="atSeconds" value={attachedSeconds ?? ''} />

        {attachedSeconds !== null ? (
          <div className="flex items-center gap-2 text-xs">
            <span className="chip chip-primary">
              مرتبط باللحظة <span dir="ltr" className="ms-1 font-mono">[{formatTimecode(attachedSeconds)}]</span>
            </span>
            <button type="button" onClick={() => setAttachedSeconds(null)} className="text-on-surface-variant underline">
              إزالة
            </button>
          </div>
        ) : null}

        <textarea
          name="question"
          rows={2}
          maxLength={500}
          required
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="field"
          placeholder="مثال: ما الفرق بين البت والبايت؟"
          aria-label="سؤالك"
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button type="submit" className="btn-filled" disabled={pending}>
            {pending ? 'قلم يفكّر…' : 'اسأل'}
          </button>
          <span className="text-[11px] text-on-surface-variant">
            تُحفظ الأسئلة لتحسين جودة الدروس.
          </span>
        </div>
        <InlinePending label="قلم يبحث في مادة الدرس…" />
      </form>
    </section>
  );
}
