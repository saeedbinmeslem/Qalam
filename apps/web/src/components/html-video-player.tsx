'use client';

/**
 * @file html-video-player.tsx
 * @description مشغّل فيديو Cloudinary (HTML video) مرتبط بمتحكّم الدرس `useLessonPlayer` للقفز الزمني والمزامنة.
 */
import { useEffect, useRef } from 'react';
import { clampSegmentSeconds, useLessonPlayer } from './lesson-player-controller';

export function HtmlVideoPlayer({
  src,
  title,
  channelName,
  startSeconds,
  endSeconds,
}: {
  src: string;
  title: string;
  channelName: string;
  startSeconds: number;
  endSeconds: number;
}) {
  const controller = useLessonPlayer();
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    controller?.registerAdapter({
      seekTo: (seconds) => {
        if (ref.current) {
          ref.current.currentTime = clampSegmentSeconds(seconds, startSeconds, endSeconds);
        }
      },
      getCurrentTime: () => ref.current?.currentTime ?? startSeconds,
    });
    return () => controller?.registerAdapter(null);
  }, [controller, endSeconds, startSeconds]);

  return (
    <figure>
      <div className="aspect-video overflow-hidden rounded-xl bg-black">
        <video
          ref={ref}
          src={src}
          controls
          preload="metadata"
          className="h-full w-full"
          aria-label={title}
          onTimeUpdate={(e) => {
            const current = e.currentTarget.currentTime;
            if (current > endSeconds) {
              e.currentTarget.pause();
              controller?.reportTime(endSeconds, { forceSave: true });
              return;
            }
            controller?.reportTime(current);
          }}
          onPause={(e) => controller?.reportTime(e.currentTarget.currentTime, { forceSave: true })}
          onEnded={() => controller?.reportTime(endSeconds, { forceSave: true })}
        />
      </div>
      <figcaption className="mt-3 text-sm text-on-surface-variant">
        المصدر: <span className="font-medium text-on-surface">{channelName}</span>
      </figcaption>
    </figure>
  );
}
