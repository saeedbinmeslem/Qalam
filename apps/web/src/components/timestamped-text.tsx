'use client';

/**
 * @file timestamped-text.tsx
 * @description يحوّل الطوابع الزمنية `[MM:SS]` أو `[HH:MM:SS]` داخل الملخص أو الشرح إلى أزرار قفز فوري داخل المشغّل.
 * يتقيّد بحدود `[startSeconds, endSeconds]` ولا يسمح بالخروج عن المقطع المحدد للدرس.
 */
import { Fragment } from 'react';
import { parseTimecode } from '@qalam/domain';
import { useLessonPlayer } from './lesson-player-controller';

const TIMESTAMP_PATTERN = /\[(\d{1,2}:\d{2}(?::\d{2})?)\]/g;

export function parseTimestampParts(
  text: string,
  startSeconds: number,
  endSeconds: number,
): Array<{ kind: 'text'; value: string } | { kind: 'timestamp'; label: string; seconds: number }> {
  const parts: Array<{ kind: 'text'; value: string } | { kind: 'timestamp'; label: string; seconds: number }> = [];
  const pushText = (chunk: string) => {
    if (!chunk) return;
    const prev = parts[parts.length - 1];
    if (prev && prev.kind === 'text') prev.value += chunk;
    else parts.push({ kind: 'text', value: chunk });
  };
  let cursor = 0;
  for (const match of text.matchAll(TIMESTAMP_PATTERN)) {
    const idx = match.index ?? 0;
    const raw = match[0]!;
    const label = match[1]!;
    if (idx > cursor) pushText(text.slice(cursor, idx));
    try {
      const seconds = parseTimecode(label);
      if (seconds >= startSeconds && seconds <= endSeconds) {
        parts.push({ kind: 'timestamp', label, seconds });
      } else {
        pushText(raw);
      }
    } catch {
      pushText(raw);
    }
    cursor = idx + raw.length;
  }
  if (cursor < text.length) pushText(text.slice(cursor));
  return parts;
}

export function TimestampedText({ text }: { text: string }) {
  const player = useLessonPlayer();
  if (!player) return <>{text}</>;
  const parts = parseTimestampParts(text, player.startSeconds, player.endSeconds);
  return (
    <>
      {parts.map((part, i) =>
        part.kind === 'text' ? (
          <Fragment key={i}>{part.value}</Fragment>
        ) : (
          <button
            key={i}
            type="button"
            dir="ltr"
            onClick={() => player.seekTo(part.seconds)}
            className="mx-0.5 inline-flex items-center rounded bg-primary-container px-1.5 py-0.5 font-mono text-xs font-semibold text-on-primary-container underline decoration-primary/40 underline-offset-2 transition-colors hover:bg-primary hover:text-on-primary"
            title={`الانتقال إلى ${part.label} داخل المقطع`}
          >
            {part.label}
          </button>
        ),
      )}
    </>
  );
}
