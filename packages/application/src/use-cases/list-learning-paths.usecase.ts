/**
 * @file list-learning-paths.usecase.ts
 * @description حالة استخدام عرض المسارات المتاحة (ملخصات خفيفة للصفحة الرئيسية).
 */

import type { PathId } from '@qalam/domain';
import type { PathRepositoryPort } from '../ports/path-repository.port.js';

export interface LearningPathSummary {
  id: PathId;
  title: string;
  description: string;
  subject: string;
  modulesCount: number;
  lessonsCount: number;
  /** عدد الدروس التي اعتمدها المالك بعد مراجعتها (يعرضه لوحة التحكم) */
  reviewedLessonsCount: number;
  totalDurationSeconds: number;
  /** هل المسار معتمد للنشر؟ */
  isPublished: boolean;
  /** معرّف فيديو يوتيوب لأول درس يملك واحدًا، يُستعمل مصغّرته غلافًا للمسار؛ غائب إن كانت الدروس مرفوعة */
  coverVideoId?: string;
  /** صورة الغلاف المرفوعة للمسار إن وُجدت */
  coverUrl?: string;
}

const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

export interface ListLearningPathsOptions {
  /** إذا كان true، يعيد فقط المسارات المعتمدة بمحتوياتها المعتمدة للمتعلمين */
  onlyPublished?: boolean;
}

export class ListLearningPathsUseCase {
  constructor(
    private readonly pathRepository: PathRepositoryPort,
    private readonly options: ListLearningPathsOptions = {},
  ) {}

  async execute(options?: ListLearningPathsOptions): Promise<LearningPathSummary[]> {
    const onlyPublished = options?.onlyPublished ?? this.options.onlyPublished ?? false;
    const allPaths = await this.pathRepository.findAll();

    const pathsToProcess = onlyPublished
      ? allPaths
          .map((p) => p.toPublishedView())
          .filter((p): p is NonNullable<typeof p> => p !== null)
      : allPaths;

    return pathsToProcess.map((path) => {
      const coverVideoId = path.modules
        .flatMap((m) => m.lessons)
        .map((l) => l.segment.videoId)
        .find((id) => YOUTUBE_VIDEO_ID.test(id));
      return {
        id: path.id,
        title: path.title,
        description: path.description,
        subject: path.subject,
        modulesCount: path.modules.length,
        lessonsCount: path.totalLessonsCount,
        reviewedLessonsCount: path.modules.reduce(
          (sum, m) => sum + m.lessons.filter((l) => l.reviewedByHuman).length,
          0,
        ),
        totalDurationSeconds: path.totalDurationSeconds,
        isPublished: path.isPublished,
        ...(coverVideoId ? { coverVideoId } : {}),
        ...(path.coverUrl ? { coverUrl: path.coverUrl } : {}),
      };
    });
  }
}
