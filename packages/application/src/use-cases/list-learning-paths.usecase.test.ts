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
import { ListLearningPathsUseCase } from './list-learning-paths.usecase.js';

class FakePathRepository implements PathRepositoryPort {
  constructor(private readonly paths: LearningPath[]) {}
  async save(): Promise<void> {}
  async delete(): Promise<void> {}
  async findById(id: PathId): Promise<LearningPath | null> {
    return this.paths.find((p) => p.id === id) ?? null;
  }
  async findBySubject(): Promise<LearningPath[]> {
    return this.paths;
  }
  async findAll(): Promise<LearningPath[]> {
    return this.paths;
  }
}

describe('ListLearningPathsUseCase (عرض المسارات)', () => {
  it('يعيد ملخصاً لكل مسار مع حالة النشر', async () => {
    const path = new LearningPath({
      id: createPathId('p1'),
      title: 'مسار تجريبي',
      description: 'وصف',
      targetGoal: 'هدف',
      subject: 'عام',
      isPublished: false,
    });
    const result = await new ListLearningPathsUseCase(new FakePathRepository([path])).execute();
    expect(result).toEqual([
      {
        id: 'p1',
        title: 'مسار تجريبي',
        description: 'وصف',
        subject: 'عام',
        modulesCount: 0,
        lessonsCount: 0,
        reviewedLessonsCount: 0,
        totalDurationSeconds: 0,
        isPublished: false,
      },
    ]);
  });

  it('يصفّي المسارات غير المعتمدة والفارغة عند طلب المنشورة فقط', async () => {
    const draftPath = new LearningPath({
      id: createPathId('p1'),
      title: 'مسار مسودة',
      description: '',
      targetGoal: 'هدف مسودة',
      subject: 'عام',
      isPublished: false,
    });
    const emptyPublishedPath = new LearningPath({
      id: createPathId('p-empty'),
      title: 'مسار معتمد فارغ',
      description: '',
      targetGoal: 'هدف فارغ',
      subject: 'عام',
      isPublished: true,
    });
    const publishedLesson = new Lesson({
      id: createLessonId('l1'),
      title: 'درس معتمد',
      segment: new VideoSegment({ videoId: 'dQw4w9WgXcQ', startSeconds: 0, endSeconds: 60 }),
      sourceUrl: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
      channelName: 'قناة',
      isPublished: true,
    });
    const publishedModule = new Module({
      id: createModuleId('m1'),
      title: 'وحدة معتمدة',
      description: '',
      orderIndex: 1,
      lessons: [publishedLesson],
      isPublished: true,
    });
    const publishedCourse = new Course({
      id: createCourseId('c1'),
      conceptId: createConceptId('k1'),
      title: 'كورس معتمد',
      description: '',
      orderIndex: 1,
      modules: [publishedModule],
      isPublished: true,
    });
    const publishedPath = new LearningPath({
      id: createPathId('p2'),
      title: 'مسار معتمد',
      description: '',
      targetGoal: 'هدف معتمد',
      subject: 'عام',
      courses: [publishedCourse],
      isPublished: true,
    });
    const repo = new FakePathRepository([draftPath, emptyPublishedPath, publishedPath]);

    const publicList = await new ListLearningPathsUseCase(repo, { onlyPublished: true }).execute();
    expect(publicList).toHaveLength(1);
    expect(publicList[0]?.id).toBe('p2');

    const adminList = await new ListLearningPathsUseCase(repo, { onlyPublished: false }).execute();
    expect(adminList).toHaveLength(3);
  });

  it('يعيد قائمة فارغة عند عدم وجود مسارات', async () => {
    expect(await new ListLearningPathsUseCase(new FakePathRepository([])).execute()).toEqual([]);
  });
});
