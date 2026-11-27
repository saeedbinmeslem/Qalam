import { describe, expect, it } from 'vitest';
import {
  createConceptId,
  createCourseId,
  createLessonId,
  createModuleId,
  createPathId,
  Course,
  LearningPath,
  Lesson,
  Module,
  VideoSegment,
  type PathId,
} from '@qalam/domain';
import type { PathRepositoryPort } from '../ports/path-repository.port.js';
import { GetLearningPathUseCase } from './get-learning-path.usecase.js';
import { addModule } from '../test-support/path-builder.js';

class InMemoryPathRepository implements PathRepositoryPort {
  private paths = new Map<string, LearningPath>();

  async delete(): Promise<void> {}

  async save(path: LearningPath): Promise<void> {
    this.paths.set(path.id, path);
  }

  async findById(id: PathId): Promise<LearningPath | null> {
    return this.paths.get(id) ?? null;
  }

  async findBySubject(subject: string): Promise<LearningPath[]> {
    return Array.from(this.paths.values()).filter((p) => p.subject === subject);
  }

  async findAll(): Promise<LearningPath[]> {
    return Array.from(this.paths.values());
  }
}

describe('GetLearningPathUseCase (حالة استخدام استرجاع المسار)', () => {
  it('يسترجع المسار التعليمي مع عدد الوحدات والدروس بشكل صحيح', async () => {
    const repo = new InMemoryPathRepository();
    const useCase = new GetLearningPathUseCase(repo);

    const pathId = createPathId('cpp-intro');
    const samplePath = new LearningPath({
      id: pathId,
      title: 'مدخل إلى لغة C++',
      description: 'مسار تمهيدي لتعلم أساسيات البرمجة بلغة C++',
      targetGoal: 'إتقان الأساسيات البرمجية وحل المشكلات',
      subject: 'C++',
    });

    const module1 = new Module({
      id: createModuleId('mod-1'),
      title: 'المتغيرات والعمليات',
      description: 'شرح الأنواع الأساسية والعمليات الحسابية',
      orderIndex: 1,
    });

    const lesson1 = new Lesson({
      id: createLessonId('les-1'),
      title: 'المتغيرات وأنواع البيانات',
      segment: new VideoSegment({
        videoId: 'dQw4w9WgXcQ',
        startSeconds: 0,
        endSeconds: 120,
      }),
      sourceUrl: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
      channelName: 'قناة البرمجة العربية',
    });

    module1.addLesson(lesson1);
    addModule(samplePath, module1);

    await repo.save(samplePath);

    const result = await useCase.execute({ pathId });

    expect(result.path.title).toBe('مدخل إلى لغة C++');
    expect(result.totalModulesCount).toBe(1);
    expect(result.totalLessonsCount).toBe(1);
    expect(result.concepts).toEqual([]);
  });

  it('يرمي استثناء عندما يكون المسار غير موجود', async () => {
    const repo = new InMemoryPathRepository();
    const useCase = new GetLearningPathUseCase(repo);

    await expect(
      useCase.execute({ pathId: createPathId('non-existent') })
    ).rejects.toThrowError(/غير موجود/);
  });

  it('عند طلب المنشور فقط onlyPublished: يرمي استثناء إذا كان المسار مسودة', async () => {
    const repo = new InMemoryPathRepository();
    const useCase = new GetLearningPathUseCase(repo, undefined, { onlyPublished: true });
    const pathId = createPathId('draft-path');
    const draftPath = new LearningPath({
      id: pathId,
      title: 'مسار مسودة',
      description: '',
      targetGoal: 'هدف',
      subject: 'عام',
      isPublished: false,
    });
    await repo.save(draftPath);

    await expect(useCase.execute({ pathId })).rejects.toThrowError(/غير موجود/);
  });

  it('عند طلب المنشور فقط: يعرض المسار المعتمد بدون الكورسات أو الدروس غير المعتمدة', async () => {
    const repo = new InMemoryPathRepository();
    const useCase = new GetLearningPathUseCase(repo, undefined, { onlyPublished: true });
    const pathId = createPathId('pub-path');
    const path = new LearningPath({
      id: pathId,
      title: 'مسار معتمد',
      description: '',
      targetGoal: 'هدف',
      subject: 'عام',
      isPublished: true,
    });

    // كورس 1 معتمد لكن وحدته مسودة
    const course1 = new Course({
      id: createCourseId('c1'),
      conceptId: createConceptId('k1'),
      title: 'كورس 1',
      description: '',
      orderIndex: 1,
      isPublished: true,
    });
    const draftMod = new Module({
      id: createModuleId('m1'),
      title: 'وحدة مسودة',
      description: '',
      orderIndex: 1,
      isPublished: false,
    });
    course1.addModule(draftMod);
    path.addCourse(course1);

    // كورس 2 غير معتمد
    const draftCourse = new Course({
      id: createCourseId('c2'),
      conceptId: createConceptId('k1'),
      title: 'كورس 2 مسودة',
      description: '',
      orderIndex: 2,
      isPublished: false,
    });
    path.addCourse(draftCourse);

    await repo.save(path);

    const result = await useCase.execute({ pathId });
    // فقط كورس 1 يظهر، لكن وحداته 0
    expect(result.path.courses).toHaveLength(1);
    expect(result.path.courses[0]!.id).toBe('c1');
    expect(result.path.courses[0]!.modules).toHaveLength(0);
    expect(result.totalModulesCount).toBe(0);
    expect(result.totalLessonsCount).toBe(0);
  });
});
