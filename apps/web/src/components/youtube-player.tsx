'use client';

/**
 * @file youtube-player.tsx
 * @description مشغّل يوتيوب الرسمي عبر YouTube IFrame Player API (PRD-12).
 * لا نسخ ولا إعادة استضافة: اسم القناة ورابط المصدر ظاهران دائمًا أسفل المشغّل،
 * مع ارتداد سلس لـ iframe رسمي ثابت إذا تعذّر تحميل سكربت يوتيوب.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { useLessonPlayer } from './lesson-player-controller';

interface YouTubePlayerProps {
  /** رابط التضمين الجاهز من Domain (VideoSegment.toEmbedUrl) */
  embedUrl: string;
  videoId: string;
  startSeconds: number;
  endSeconds: number;
  title: string;
  channelName: string;
  sourceUrl: string;
}

interface YTPlayerInstance {
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  getCurrentTime(): number;
  pauseVideo(): void;
  destroy(): void;
}

interface YTApi {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      playerVars: Record<string, string | number>;
      events: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onError?: () => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
  };
}

declare global {
  interface Window {
    YT?: YTApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTApi | null> | null = null;

function loadYouTubeIframeApi(): Promise<YTApi | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<YTApi | null>((resolve) => {
    const timeout = window.setTimeout(() => resolve(null), 10_000);
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout);
      previousReady?.();
      resolve(window.YT ?? null);
    };
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeout);
        resolve(null);
      };
      document.head.appendChild(script);
    }
  });
  return ytApiPromise;
}

export function YouTubePlayer({
  embedUrl,
  videoId,
  startSeconds,
  endSeconds,
  title,
  channelName,
  sourceUrl,
}: YouTubePlayerProps) {
  const controller = useLessonPlayer();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const [fallbackStatic, setFallbackStatic] = useState(false);
  const containerId = useId();

  useEffect(() => {
    let active = true;
    let pollTimer: number | null = null;

    const stopPolling = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const startPolling = (target: YTPlayerInstance) => {
      stopPolling();
      pollTimer = window.setInterval(() => {
        const now = target.getCurrentTime();
        if (!Number.isFinite(now)) return;
        if (now > endSeconds) {
          target.pauseVideo();
          controller?.reportTime(endSeconds, { forceSave: true });
          stopPolling();
          return;
        }
        controller?.reportTime(now);
      }, 1000);
    };

    void loadYouTubeIframeApi().then((YT) => {
      if (!active || !mountRef.current) return;
      if (!YT?.Player) {
        setFallbackStatic(true);
        return;
      }

      const targetEl = document.createElement('div');
      targetEl.className = 'h-full w-full';
      mountRef.current.replaceChildren(targetEl);

      const player = new YT.Player(targetEl, {
        videoId,
        playerVars: {
          start: startSeconds,
          end: endSeconds,
          rel: 0,
          modestbranding: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: ({ target }) => {
            if (!active) return;
            playerRef.current = target;
            controller?.registerAdapter({
              seekTo: (seconds) => target.seekTo(seconds, true),
              getCurrentTime: () => target.getCurrentTime(),
            });
          },
          onStateChange: ({ data, target }) => {
            const playing = YT.PlayerState?.PLAYING ?? 1;
            const paused = YT.PlayerState?.PAUSED ?? 2;
            const ended = YT.PlayerState?.ENDED ?? 0;
            if (data === playing) {
              startPolling(target);
            } else if (data === paused || data === ended) {
              stopPolling();
              controller?.reportTime(target.getCurrentTime(), { forceSave: true });
            }
          },
          onError: () => {
            if (active) setFallbackStatic(true);
          },
        },
      });
      playerRef.current = player;
    });

    return () => {
      active = false;
      stopPolling();
      controller?.registerAdapter(null);
      try {
        playerRef.current?.destroy();
      } catch {
        // تجاهل أخطاء تنظيف IFrame API عند إزالة المكوّن
      }
      playerRef.current = null;
    };
  }, [controller, endSeconds, startSeconds, videoId]);

  return (
    <figure>
      <div className="aspect-video overflow-hidden rounded-xl bg-black">
        {fallbackStatic ? (
          <iframe
            src={embedUrl}
            title={title}
            className="h-full w-full"
            loading="lazy"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <div ref={mountRef} id={containerId} title={title} className="h-full w-full" />
        )}
      </div>
      <figcaption className="mt-3 text-sm text-on-surface-variant">
        القناة: <span className="font-medium text-on-surface">{channelName}</span> ·{' '}
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline underline-offset-2 hover:text-secondary-strong"
        >
          شاهد الفيديو الأصلي على يوتيوب
        </a>
      </figcaption>
    </figure>
  );
}
