/**
 * @file lesson-player.tsx
 * @description يختار المشغّل المناسب للدرس: فيديو Cloudinary المرفوع (HTML video) أو مشغّل يوتيوب الرسمي عبر IFrame API.
 * عرض بحت بلا منطق عمل.
 */
import type { Lesson } from '@qalam/domain';
import { HtmlVideoPlayer } from './html-video-player';
import { YouTubePlayer } from './youtube-player';

export function LessonPlayer({ lesson }: { lesson: Lesson }) {
  if (!lesson.mediaUrl) {
    return (
      <YouTubePlayer
        embedUrl={lesson.segment.toEmbedUrl()}
        videoId={lesson.segment.videoId}
        startSeconds={lesson.segment.startSeconds}
        endSeconds={lesson.segment.endSeconds}
        title={lesson.title}
        channelName={lesson.channelName}
        sourceUrl={lesson.sourceUrl}
      />
    );
  }
  // #t=بداية,نهاية: مقطع زمني بمعيار Media Fragments، يعمل مع ملف Cloudinary مباشرة
  const src = `${lesson.mediaUrl}#t=${lesson.segment.startSeconds},${lesson.segment.endSeconds}`;
  return (
    <HtmlVideoPlayer
      src={src}
      title={lesson.title}
      channelName={lesson.channelName}
      startSeconds={lesson.segment.startSeconds}
      endSeconds={lesson.segment.endSeconds}
    />
  );
}
