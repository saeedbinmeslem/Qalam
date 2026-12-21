/**
 * @file published-path.repository.ts
 * @description مزخرف (Decorator) للقراءة فقط فوق PathRepositoryPort يفرض رؤية المحتوى المنشور والمعتمد فقط.
 *
 * يُفعَّل مرة واحدة في Composition Root الخاص بواجهة المتعلم (`apps/web/src/composition/container.ts`)
 * لضمان عدم تسرّب أي مسار أو كورس أو وحدة أو درس مسودة (أو حاوية فارغة بعد التصفية) إلى أي حالة استخدام
 * للمتعلم، بينما تبقى لوحة التحكم الإدارية تستخدم المستودع الخام للتحرير والحفظ.
 */

import type { LearningPath, LessonId, PathId } from '@qalam/domain';
import type { PathRepositoryPort } from '@qalam/application';

const READ_ONLY_ERROR = 'مستودع المسارات المنشورة للقراءة فقط؛ لا يُسمح بالتعديل عبر واجهة المتعلم';

function onlyPublishedViews(paths: readonly LearningPath[]): LearningPath[] {
  return paths
    .map((path) => path.toPublishedView())
    .filter((path): path is LearningPath => path !== null);
}

export class PublishedPathRepository implements PathRepositoryPort {
  constructor(private readonly inner: PathRepositoryPort) {}

  async findById(id: PathId): Promise<LearningPath | null> {
    const path = await this.inner.findById(id);
    return path?.toPublishedView() ?? null;
  }

  async findAll(): Promise<LearningPath[]> {
    return onlyPublishedViews(await this.inner.findAll());
  }

  async findBySubject(subject: string): Promise<LearningPath[]> {
    return onlyPublishedViews(await this.inner.findBySubject(subject));
  }

  async save(_path: LearningPath): Promise<void> {
    throw new Error(READ_ONLY_ERROR);
  }

  async saveLesson(_path: LearningPath, _lessonId: LessonId): Promise<void> {
    throw new Error(READ_ONLY_ERROR);
  }

  async delete(_id: PathId): Promise<void> {
    throw new Error(READ_ONLY_ERROR);
  }
}
