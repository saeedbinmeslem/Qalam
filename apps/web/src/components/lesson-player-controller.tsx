'use client';

/**
 * @file lesson-player-controller.tsx
 * @description متحكّم مشغّل الدرس الموحّد (PRD-12):
 *  - يوفّر `currentSeconds` و`seekTo(seconds)` مقيَّدين بحدود `[startSeconds, endSeconds]`.
 *  - يزامن آخر موضع مشاهدة **عبر حساب المتعلم (أونلاين)** في `POST /api/lesson-position`
 *    ليستكمل من نفس اللحظة على كل أجهزته.
 *  - يربط زر «اسأل عن هذه اللحظة (MM:SS)» بتبويب «اسأل قلم».
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { formatTimecode } from '@qalam/domain';

export interface PlayerAdapter {
  seekTo: (seconds: number) => void;
  getCurrentTime?: () => number;
}

export interface LessonPlayerContextValue {
  startSeconds: number;
  endSeconds: number;
  currentSeconds: number;
  savedSeconds: number | null;
  pendingAskSeconds: number | null;
  registerAdapter: (adapter: PlayerAdapter | null) => void;
  reportTime: (seconds: number, options?: { forceSave?: boolean }) => void;
  seekTo: (seconds: number) => void;
  resumeFromSaved: () => void;
  dismissSaved: () => void;
  askAtCurrentMoment: () => void;
  clearPendingAskSeconds: () => void;
}

const LessonPlayerContext = createContext<LessonPlayerContextValue | null>(null);

export const MIN_CLIENT_SAVE_DELTA_SECONDS = 5;
const SAVE_INTERVAL_MS = 20_000;

export function clampSegmentSeconds(seconds: number, startSeconds: number, endSeconds: number): number {
  if (!Number.isFinite(seconds)) return startSeconds;
  return Math.min(endSeconds, Math.max(startSeconds, Math.floor(seconds)));
}

export function LessonPlayerProvider({
  pathId,
  lessonId,
  startSeconds,
  endSeconds,
  initialSavedSeconds,
  children,
}: {
  pathId: string;
  lessonId: string;
  startSeconds: number;
  endSeconds: number;
  initialSavedSeconds: number | null;
  children: ReactNode;
}) {
  const [currentSeconds, setCurrentSeconds] = useState(startSeconds);
  const [savedSeconds, setSavedSeconds] = useState<number | null>(initialSavedSeconds);
  const [pendingAskSeconds, setPendingAskSeconds] = useState<number | null>(null);

  const adapterRef = useRef<PlayerAdapter | null>(null);
  const latestSecondsRef = useRef(startSeconds);
  const lastSavedSecondsRef = useRef<number | null>(initialSavedSeconds);
  const lastSaveTimeMsRef = useRef(0);

  const persistPosition = useCallback(
    (seconds: number, force = false) => {
      const clamped = clampSegmentSeconds(seconds, startSeconds, endSeconds);
      const prev = lastSavedSecondsRef.current;
      if (prev !== null && Math.abs(clamped - prev) < MIN_CLIENT_SAVE_DELTA_SECONDS) return;
      const nowMs = Date.now();
      if (!force && nowMs - lastSaveTimeMsRef.current < SAVE_INTERVAL_MS) return;

      lastSavedSecondsRef.current = clamped;
      lastSaveTimeMsRef.current = nowMs;

      void fetch('/api/lesson-position', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pathId, lessonId, seconds: clamped }),
        keepalive: true,
      }).catch(() => undefined);
    },
    [endSeconds, lessonId, pathId, startSeconds],
  );

  const registerAdapter = useCallback((adapter: PlayerAdapter | null) => {
    adapterRef.current = adapter;
  }, []);

  const reportTime = useCallback(
    (seconds: number, options?: { forceSave?: boolean }) => {
      const clamped = clampSegmentSeconds(seconds, startSeconds, endSeconds);
      latestSecondsRef.current = clamped;
      setCurrentSeconds(clamped);
      persistPosition(clamped, options?.forceSave === true);
    },
    [endSeconds, persistPosition, startSeconds],
  );

  const seekTo = useCallback(
    (seconds: number) => {
      const clamped = clampSegmentSeconds(seconds, startSeconds, endSeconds);
      latestSecondsRef.current = clamped;
      setCurrentSeconds(clamped);
      adapterRef.current?.seekTo(clamped);
    },
    [endSeconds, startSeconds],
  );

  const resumeFromSaved = useCallback(() => {
    if (savedSeconds === null) return;
    seekTo(savedSeconds);
    setSavedSeconds(null);
  }, [savedSeconds, seekTo]);

  const dismissSaved = useCallback(() => {
    setSavedSeconds(null);
  }, []);

  const askAtCurrentMoment = useCallback(() => {
    const raw = adapterRef.current?.getCurrentTime?.() ?? latestSecondsRef.current;
    const clamped = clampSegmentSeconds(raw, startSeconds, endSeconds);
    setPendingAskSeconds(clamped);
    setCurrentSeconds(clamped);
    latestSecondsRef.current = clamped;
    window.dispatchEvent(
      new CustomEvent('qalam:lesson-tab', { detail: { tab: 'ask', targetId: 'ask-title' } }),
    );
  }, [endSeconds, startSeconds]);

  const clearPendingAskSeconds = useCallback(() => {
    setPendingAskSeconds(null);
  }, []);

  // حفظ الموضع عند إخفاء التبويب أو إغلاق الصفحة لضمان المزامنة على كل الأجهزة
  useEffect(() => {
    const flush = () => {
      const live = adapterRef.current?.getCurrentTime?.() ?? latestSecondsRef.current;
      persistPosition(live, true);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', flush);
    };
  }, [persistPosition]);

  const value = useMemo<LessonPlayerContextValue>(
    () => ({
      startSeconds,
      endSeconds,
      currentSeconds,
      savedSeconds,
      pendingAskSeconds,
      registerAdapter,
      reportTime,
      seekTo,
      resumeFromSaved,
      dismissSaved,
      askAtCurrentMoment,
      clearPendingAskSeconds,
    }),
    [
      askAtCurrentMoment,
      clearPendingAskSeconds,
      currentSeconds,
      dismissSaved,
      endSeconds,
      pendingAskSeconds,
      registerAdapter,
      reportTime,
      resumeFromSaved,
      savedSeconds,
      seekTo,
      startSeconds,
    ],
  );

  return <LessonPlayerContext.Provider value={value}>{children}</LessonPlayerContext.Provider>;
}

/** خطاف اختياري آمن: يعيد null إن استُخدم المكوّن خارج `LessonPlayerProvider` */
export function useLessonPlayer(): LessonPlayerContextValue | null {
  return useContext(LessonPlayerContext);
}

/** شريط استكمال المشاهدة المتزامن مع حساب المتعلم */
export function ResumePositionBanner() {
  const player = useLessonPlayer();
  if (!player || player.savedSeconds === null) return null;
  const label = formatTimecode(player.savedSeconds);
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-outline-variant border-s-4 border-s-secondary bg-surface-container-low px-4 py-2.5 text-sm"
    >
      <p className="text-on-surface">
        آخر موضع مشاهدة في حسابك: <span dir="ltr" className="tabular font-semibold">{label}</span>
      </p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={player.resumeFromSaved} className="btn-tonal btn-sm">
          تابع من الدقيقة {label}
        </button>
        <button type="button" onClick={player.dismissSaved} className="btn-text btn-sm">
          لاحقًا
        </button>
      </div>
    </div>
  );
}

/** زر «اسأل عن هذه اللحظة (MM:SS)» أسفل المشغّل */
export function AskMomentButton() {
  const player = useLessonPlayer();
  if (!player) return null;
  const label = formatTimecode(player.currentSeconds);
  return (
    <button
      type="button"
      onClick={player.askAtCurrentMoment}
      className="btn-outlined btn-sm"
    >
      اسأل عن هذه اللحظة (<span dir="ltr" className="tabular">{label}</span>)
    </button>
  );
}
