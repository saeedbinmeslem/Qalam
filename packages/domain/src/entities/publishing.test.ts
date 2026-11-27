import { describe, expect, it } from 'vitest';
import {
  Course,
  createConceptId,
  createCourseId,
  createLessonId,
  createModuleId,
  createPathId,
  LearningPath,
  Lesson,
  Module,
  VideoSegment,
} from '../index.js';

function createSampleLesson(id: string, isPublished = false): Lesson {
  return new Lesson({
    id: createLessonId(id),
    title: `درس ${id}`,
    segment: new VideoSegment({ videoId: 'dQw4w9WgXcQ', startSeconds: 0, endSeconds: 60 }),
    sourceUrl: 'https://youtube.com/watch?v=dQw4w9WgXcQ',
    channelName: 'قناة البرمجة',
    isPublished,
  });
}

function createSampleModule(id: string, lessons: Lesson[] = [], isPublished = false): Module {
  const mod = new Module({
    id: createModuleId(id),
    title: `وحدة ${id}`,
    description: '',
    orderIndex: 1,
    isPublished,
  });
  for (const l of lessons) mod.addLesson(l);
  return mod;
}

function createSampleCourse(id: string, modules: Module[] = [], isPublished = false): Course {
  const course = new Course({
    id: createCourseId(id),
    conceptId: createConceptId('c1'),
    title: `كورس ${id}`,
    description: '',
    orderIndex: 1,
    isPublished,
  });
  for (const m of modules) course.addModule(m);
  return course;
}

describe('نظام اعتماد ونشر العناصر المستقل (Publishing & Approval Hierarchy)', () => {
  it('المسار غير المعتمد يعيد null عند تحويله للمنصة toPublishedView', () => {
    const path = new LearningPath({
      id: createPathId('p1'),
      title: 'مسار تجريبي',
      description: '',
      targetGoal: 'هدف',
      subject: 'عام',
      isPublished: false,
    });
    expect(path.toPublishedView()).toBeNull();
  });

  it('اعتماد المسار لا يعتمد الكورسات التي بداخله تلقائيًا، ويظهر المسار للمتعلم بدون الكورسات غير المعتمدة', () => {
    const lesson = createSampleLesson('l1', false);
    const mod = createSampleModule('m1', [lesson], false);
    const unpublishedCourse = createSampleCourse('c1', [mod], false);

    const path = new LearningPath({
      id: createPathId('p1'),
      title: 'مسار معتمد',
      description: '',
      targetGoal: 'هدف',
      subject: 'عام',
      isPublished: true,
    });
    path.addCourse(unpublishedCourse);

    // المسار معتمد، ولكن الكورس غير معتمد
    expect(path.isPublished).toBe(true);
    expect(unpublishedCourse.isPublished).toBe(false);

    // للمتعلم يظهر المسار لكن بدون أي كورس
    const publishedView = path.toPublishedView();
    expect(publishedView).not.toBeNull();
    expect(publishedView!.courses).toHaveLength(0);
    expect(publishedView!.totalLessonsCount).toBe(0);
  });

  it('اعتماد الكورس لا يعتمد الوحدات أو الدروس التي بداخله تلقائيًا', () => {
    const unpublishedLesson = createSampleLesson('l1', false);
    const unpublishedModule = createSampleModule('m1', [unpublishedLesson], false);
    const publishedCourse = createSampleCourse('c1', [unpublishedModule], true);

    const path = new LearningPath({
      id: createPathId('p1'),
      title: 'مسار معتمد',
      description: '',
      targetGoal: 'هدف',
      subject: 'عام',
      isPublished: true,
    });
    path.addCourse(publishedCourse);

    const publishedView = path.toPublishedView();
    expect(publishedView).not.toBeNull();
    // الكورس يظهر
    expect(publishedView!.courses).toHaveLength(1);
    // ولكن وحداته ودروسه لا تظهر لأنها غير معتمدة
    expect(publishedView!.courses[0]!.modules).toHaveLength(0);
    expect(publishedView!.courses[0]!.lessonsCount).toBe(0);
  });

  it('اعتماد الوحدة لا يعتمد الدروس التي بداخلها تلقائيًا', () => {
    const unapprovedLesson = createSampleLesson('l1', false);
    const approvedLesson = createSampleLesson('l2', true);
    const approvedModule = createSampleModule('m1', [unapprovedLesson, approvedLesson], true);
    const approvedCourse = createSampleCourse('c1', [approvedModule], true);

    const path = new LearningPath({
      id: createPathId('p1'),
      title: 'مسار معتمد',
      description: '',
      targetGoal: 'هدف',
      subject: 'عام',
      isPublished: true,
    });
    path.addCourse(approvedCourse);

    const publishedView = path.toPublishedView();
    expect(publishedView).not.toBeNull();
    expect(publishedView!.courses[0]!.modules[0]!.lessons).toHaveLength(1);
    expect(publishedView!.courses[0]!.modules[0]!.lessons[0]!.id).toBe(approvedLesson.id);
  });

  it('دوال publish و unpublish تغيّر حالة النشر لكل مستوى بشكل مستقل', () => {
    const lesson = createSampleLesson('l1', false);
    expect(lesson.isPublished).toBe(false);
    const pubLesson = lesson.publish();
    expect(pubLesson.isPublished).toBe(true);
    const unpubLesson = pubLesson.unpublish();
    expect(unpubLesson.isPublished).toBe(false);

    const mod = createSampleModule('m1', [], false);
    expect(mod.isPublished).toBe(false);
    const pubMod = mod.publish();
    expect(pubMod.isPublished).toBe(true);
    const unpubMod = pubMod.unpublish();
    expect(unpubMod.isPublished).toBe(false);

    const course = createSampleCourse('c1', [], false);
    expect(course.isPublished).toBe(false);
    const pubCourse = course.publish();
    expect(pubCourse.isPublished).toBe(true);
    const unpubCourse = pubCourse.unpublish();
    expect(unpubCourse.isPublished).toBe(false);

    const path = new LearningPath({
      id: createPathId('p1'),
      title: 'مسار',
      description: '',
      targetGoal: 'هدف',
      subject: 'عام',
      isPublished: false,
    });
    expect(path.isPublished).toBe(false);
    const pubPath = path.publish();
    expect(pubPath.isPublished).toBe(true);
    const unpubPath = pubPath.unpublish();
    expect(unpubPath.isPublished).toBe(false);
  });
});
