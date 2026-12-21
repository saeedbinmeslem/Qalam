import { describe, expect, it, vi } from 'vitest';
import {
  Course,
  LearningEvent,
  LearningPath,
  Lesson,
  Module,
  VideoSegment,
  createConceptId,
  createCourseId,
  createLessonId,
  createModuleId,
  createPathId,
} from '@qalam/domain';
import {
  AskLessonUseCase,
  GetPathProgressUseCase,
  type EventReaderPort,
  type LlmClient,
  type PathRepositoryPort,
} from '@qalam/application';
import { InMemoryPathRepository } from './in-memory-path.repository.js';
import { PublishedPathRepository } from './published-path.repository.js';

function makeLesson(id: string, isPublished: boolean, notes = 'ملاحظات الدرس'): Lesson {
  return new Lesson({
    id: createLessonId(id),
    title: `درس ${id}`,
    segment: new VideoSegment({ videoId: 'dQw4w9WgXcQ', startSeconds: 0, endSeconds: 60 }),
    sourceUrl: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
    channelName: 'قناة تعليمية',
    notes,
    isPublished,
  });
}

function makeModule(id: string, orderIndex: number, lessons: Lesson[], isPublished: boolean): Module {
  return new Module({
    id: createModuleId(id),
    title: `وحدة ${id}`,
    description: '',
    orderIndex,
    lessons,
    isPublished,
  });
}

function makeCourse(id: string, orderIndex: number, modules: Module[], isPublished: boolean): Course {
  return new Course({
    id: createCourseId(id),
    conceptId: createConceptId('c1'),
    title: `كورس ${id}`,
    description: '',
    orderIndex,
    modules,
    isPublished,
  });
}

function makePath(id: string, subject: string, courses: Course[], isPublished: boolean): LearningPath {
  return new LearningPath({
    id: createPathId(id),
    title: `مسار ${id}`,
    description: '',
    targetGoal: 'هدف',
    subject,
    courses,
    isPublished,
  });
}

describe('PublishedPathRepository (حارس المحتوى المنشور لواجهة المتعلم)', () => {
  it('يُخفي المسار المسودة من findById وfindAll وfindBySubject', async () => {
    const inner = new InMemoryPathRepository();
    const draftPath = makePath(
      'p-draft',
      'برمجة',
      [makeCourse('c1', 1, [makeModule('m1', 1, [makeLesson('l1', true)], true)], true)],
      false,
    );
    await inner.save(draftPath);

    const guard = new PublishedPathRepository(inner);

    expect(await guard.findById(draftPath.id)).toBeNull();
    expect(await guard.findAll()).toEqual([]);
    expect(await guard.findBySubject('برمجة')).toEqual([]);
  });

  it('يصفّي الكورسات والوحدات والدروس المسودة داخل المسار المعتمد ويُخفي الحاويات الفارغة', async () => {
    const inner = new InMemoryPathRepository();

    const publishedLesson = makeLesson('l-pub', true);
    const draftLesson = makeLesson('l-draft', false);
    const publishedLessonInDraftModule = makeLesson('l-in-draft-mod', true);
    const publishedLessonInDraftCourse = makeLesson('l-in-draft-course', true);

    const mixedModule = makeModule('m-mixed', 1, [publishedLesson, draftLesson], true);
    const draftModule = makeModule('m-draft', 2, [publishedLessonInDraftModule], false);
    const emptyPublishedModule = makeModule('m-empty', 3, [makeLesson('l-only-draft', false)], true);

    const publishedCourse = makeCourse('c-pub', 1, [mixedModule, draftModule, emptyPublishedModule], true);
    const draftCourse = makeCourse('c-draft', 2, [makeModule('m-c-draft', 1, [publishedLessonInDraftCourse], true)], false);
    const emptyPublishedCourse = makeCourse('c-empty', 3, [makeModule('m-c-empty', 1, [], true)], true);

    const mixedPath = makePath('p-mixed', 'حاسوب', [publishedCourse, draftCourse, emptyPublishedCourse], true);
    const onlyDraftLessonsPath = makePath(
      'p-empty',
      'حاسوب',
      [makeCourse('c-only-draft', 1, [makeModule('m-only-draft', 1, [makeLesson('l-d1', false)], true)], true)],
      true,
    );
    const otherSubjectPath = makePath(
      'p-math',
      'رياضيات',
      [makeCourse('c-math', 1, [makeModule('m-math', 1, [makeLesson('l-math', true)], true)], true)],
      true,
    );

    await inner.save(mixedPath);
    await inner.save(onlyDraftLessonsPath);
    await inner.save(otherSubjectPath);

    const guard = new PublishedPathRepository(inner);

    const fetched = await guard.findById(mixedPath.id);
    expect(fetched).not.toBeNull();
    expect(fetched!.courses.map((c) => c.id)).toEqual([createCourseId('c-pub')]);
    expect(fetched!.courses[0]!.modules.map((m) => m.id)).toEqual([createModuleId('m-mixed')]);
    expect(fetched!.modules.flatMap((m) => m.lessons).map((l) => l.id)).toEqual([createLessonId('l-pub')]);
    expect(fetched!.totalLessonsCount).toBe(1);

    expect(await guard.findById(onlyDraftLessonsPath.id)).toBeNull();
    expect((await guard.findAll()).map((p) => p.id)).toEqual([createPathId('p-mixed'), createPathId('p-math')]);
    expect((await guard.findBySubject('حاسوب')).map((p) => p.id)).toEqual([createPathId('p-mixed')]);
  });

  it('يرفض save وsaveLesson وdelete بخطأ صريح دون لمس المستودع الداخلي', async () => {
    const sample = makePath(
      'p1',
      'عام',
      [makeCourse('c1', 1, [makeModule('m1', 1, [makeLesson('l1', true)], true)], true)],
      true,
    );
    const inner: PathRepositoryPort = {
      save: vi.fn(async () => {}),
      saveLesson: vi.fn(async () => {}),
      delete: vi.fn(async () => {}),
      findById: vi.fn(async () => sample),
      findBySubject: vi.fn(async () => [sample]),
      findAll: vi.fn(async () => [sample]),
    };

    const guard = new PublishedPathRepository(inner);

    await expect(guard.save(sample)).rejects.toThrow('للقراءة فقط');
    await expect(guard.saveLesson(sample, createLessonId('l1'))).rejects.toThrow('للقراءة فقط');
    await expect(guard.delete(sample.id)).rejects.toThrow('للقراءة فقط');

    expect(inner.save).not.toHaveBeenCalled();
    expect(inner.saveLesson).not.toHaveBeenCalled();
    expect(inner.delete).not.toHaveBeenCalled();
  });

  it('يحمي حساب التقدم و«اسأل قلم» من الدروس المسودة عند تمريره بدل المستودع الخام', async () => {
    const inner = new InMemoryPathRepository();
    const path = makePath(
      'p1',
      'حاسوب',
      [makeCourse('c1', 1, [makeModule('m1', 1, [makeLesson('l-pub', true), makeLesson('l-draft', false)], true)], true)],
      true,
    );
    await inner.save(path);

    const guard = new PublishedPathRepository(inner);
    const events: EventReaderPort = {
      listByUser: async () => [
        new LearningEvent({
          userId: 'u1',
          type: 'lesson_completed',
          payload: { pathId: path.id, lessonId: 'l-pub' },
          occurredAt: new Date(),
        }),
      ],
    };

    const progress = await new GetPathProgressUseCase(guard, events).execute({ userId: 'u1', pathId: path.id });
    expect(progress.totalCount).toBe(1);
    expect(progress.completedCount).toBe(1);
    expect(progress.percent).toBe(100);

    const llm: LlmClient = {
      generateJson: vi.fn(async () => ({ answerable: true, answer: 'جواب' })),
    };
    const ask = new AskLessonUseCase({ paths: guard, llm });
    await expect(ask.execute({ pathId: path.id, lessonId: 'l-draft', question: 'ما الدرس؟' })).rejects.toThrow(
      'الدرس غير موجود',
    );
    expect(llm.generateJson).not.toHaveBeenCalled();
  });
});
