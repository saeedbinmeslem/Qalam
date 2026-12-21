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

  it('اعتماد المسار دون كورسات معتمدة يعيد null في toPublishedView (لا يظهر مسار فارغ للمتعلم)', () => {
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

    expect(path.isPublished).toBe(true);
    expect(unpublishedCourse.isPublished).toBe(false);
    expect(path.toPublishedView()).toBeNull();
  });

  it('الوحدة والكورس المعتمدان بلا دروس معتمدة يعيدان null في toPublishedView', () => {
    const emptyModule = createSampleModule('m-empty', [], true);
    expect(emptyModule.toPublishedView()).toBeNull();

    const unpublishedLesson = createSampleLesson('l1', false);
    const draftLessonsModule = createSampleModule('m1', [unpublishedLesson], true);
    expect(draftLessonsModule.toPublishedView()).toBeNull();

    const emptyCourse = createSampleCourse('c-empty', [], true);
    expect(emptyCourse.toPublishedView()).toBeNull();

    const courseWithEmptyMod = createSampleCourse('c1', [draftLessonsModule], true);
    expect(courseWithEmptyMod.toPublishedView()).toBeNull();

    const path = new LearningPath({
      id: createPathId('p1'),
      title: 'مسار معتمد',
      description: '',
      targetGoal: 'هدف',
      subject: 'عام',
      isPublished: true,
    });
    path.addCourse(courseWithEmptyMod);
    expect(path.toPublishedView()).toBeNull();
  });

  it('المسار يخفي الكورسات والوحدات الفارغة ويعرض فقط الحاويات التي تضم دروسًا معتمدة', () => {
    const publishedLesson = createSampleLesson('l1', true);
    const validModule = createSampleModule('m1', [publishedLesson], true);
    const emptyPublishedModule = new Module({
      id: createModuleId('m2'),
      title: 'وحدة معتمدة فارغة',
      description: '',
      orderIndex: 2,
      lessons: [createSampleLesson('l2', false)],
      isPublished: true,
    });
    const validCourse = createSampleCourse('c1', [validModule, emptyPublishedModule], true);
    const emptyPublishedCourse = new Course({
      id: createCourseId('c2'),
      conceptId: createConceptId('c1'),
      title: 'كورس معتمد فارغ',
      description: '',
      orderIndex: 2,
      modules: [createSampleModule('m3', [createSampleLesson('l3', false)], true)],
      isPublished: true,
    });

    const path = new LearningPath({
      id: createPathId('p1'),
      title: 'مسار مختلط',
      description: '',
      targetGoal: 'هدف',
      subject: 'عام',
      courses: [validCourse, emptyPublishedCourse],
      isPublished: true,
    });

    const view = path.toPublishedView();
    expect(view).not.toBeNull();
    expect(view!.courses.map((c) => c.id)).toEqual([createCourseId('c1')]);
    expect(view!.courses[0]!.modules.map((m) => m.id)).toEqual([createModuleId('m1')]);
    expect(view!.totalLessonsCount).toBe(1);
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

/** شجرة اختبارية: مسار به كورسان، في الأول وحدتان (درسان + درس)، وفي الثاني وحدة ودرس */
function createTree(published = false) {
  const l1 = createSampleLesson('l1', published);
  const l2 = createSampleLesson('l2', published);
  const l3 = createSampleLesson('l3', published);
  const l4 = createSampleLesson('l4', published);

  const m1 = new Module({ id: createModuleId('m1'), title: 'وحدة 1', description: '', orderIndex: 1, lessons: [l1, l2], isPublished: published });
  const m2 = new Module({ id: createModuleId('m2'), title: 'وحدة 2', description: '', orderIndex: 2, lessons: [l3], isPublished: published });
  const m3 = new Module({ id: createModuleId('m3'), title: 'وحدة 3', description: '', orderIndex: 1, lessons: [l4], isPublished: published });

  const c1 = new Course({ id: createCourseId('c1'), conceptId: createConceptId('con1'), title: 'كورس 1', description: '', orderIndex: 1, modules: [m1, m2], isPublished: published });
  const c2 = new Course({ id: createCourseId('c2'), conceptId: createConceptId('con1'), title: 'كورس 2', description: '', orderIndex: 2, modules: [m3], isPublished: published });

  return new LearningPath({
    id: createPathId('p1'),
    title: 'مسار هرمي',
    description: '',
    targetGoal: 'هدف',
    subject: 'عام',
    courses: [c1, c2],
    isPublished: published,
  });
}

describe('الاعتماد الهرمي للمحتوى (Cascade Up + Cascade Down بلا مساس بالإخوة)', () => {
  it('publishPathTree يعتمد كل الكورسات والوحدات والدروس ولا يمسّ مسارًا آخر', () => {
    const path = createTree(false);
    const otherPath = createTree(false);
    const next = path.publishPathTree();

    expect(next.isPublished).toBe(true);
    for (const c of next.courses) {
      expect(c.isPublished).toBe(true);
      for (const m of c.modules) {
        expect(m.isPublished).toBe(true);
        for (const l of m.lessons) {
          expect(l.isPublished).toBe(true);
          expect(l.reviewedByHuman).toBe(true);
        }
      }
    }
    // الأصل ومسار آخر لم يتغيرا (عدم التعديل في المكان)
    expect(path.isPublished).toBe(false);
    expect(path.findLesson(createLessonId('l1'))!.lesson.isPublished).toBe(false);
    expect(otherPath.isPublished).toBe(false);
  });

  it('unpublishPathTree يسحب المسار وكل ما تحته', () => {
    const path = createTree(true);
    const next = path.unpublishPathTree();

    expect(next.isPublished).toBe(false);
    for (const c of next.courses) {
      expect(c.isPublished).toBe(false);
      for (const m of c.modules) {
        expect(m.isPublished).toBe(false);
        for (const l of m.lessons) expect(l.isPublished).toBe(false);
      }
    }
    expect(path.isPublished).toBe(true);
  });

  it('publishCourseTree يعتمد المسار والكورس الأول ووحداته ودروسه فقط ولا يمسّ الكورس الثاني', () => {
    const path = createTree(false);
    const next = path.publishCourseTree(createCourseId('c1'));

    expect(next.isPublished).toBe(true);
    const c1 = next.findCourse(createCourseId('c1'))!;
    expect(c1.isPublished).toBe(true);
    expect(c1.modules.every((m) => m.isPublished)).toBe(true);
    expect(c1.modules.flatMap((m) => m.lessons).every((l) => l.isPublished && l.reviewedByHuman)).toBe(true);

    const c2 = next.findCourse(createCourseId('c2'))!;
    expect(c2.isPublished).toBe(false);
    expect(c2.modules.every((m) => !m.isPublished)).toBe(true);
    expect(c2.modules.flatMap((m) => m.lessons).every((l) => !l.isPublished)).toBe(true);

    const view = next.toPublishedView()!;
    expect(view.courses.map((c) => c.id)).toEqual([createCourseId('c1')]);
    expect(view.totalLessonsCount).toBe(3);
  });

  it('publishModuleTree يعتمد المسار والكورس والوحدة الأولى ودروسها فقط ولا يمسّ الإخوة', () => {
    const path = createTree(false);
    const next = path.publishModuleTree(createModuleId('m1'));

    expect(next.isPublished).toBe(true);
    expect(next.findCourse(createCourseId('c1'))!.isPublished).toBe(true);
    expect(next.findModule(createModuleId('m1'))!.isPublished).toBe(true);
    expect(next.findModule(createModuleId('m1'))!.lessons.every((l) => l.isPublished && l.reviewedByHuman)).toBe(true);

    expect(next.findModule(createModuleId('m2'))!.isPublished).toBe(false);
    expect(next.findLesson(createLessonId('l3'))!.lesson.isPublished).toBe(false);
    expect(next.findCourse(createCourseId('c2'))!.isPublished).toBe(false);
    expect(next.findLesson(createLessonId('l4'))!.lesson.isPublished).toBe(false);
  });

  it('publishLessonTree يعتمد الدرس ووحدته وكورسه ومساره فقط ولا يمسّ الإخوة', () => {
    const path = createTree(false);
    const next = path.publishLessonTree(createLessonId('l1'));

    expect(next.isPublished).toBe(true);
    expect(next.findCourse(createCourseId('c1'))!.isPublished).toBe(true);
    expect(next.findModule(createModuleId('m1'))!.isPublished).toBe(true);
    expect(next.findLesson(createLessonId('l1'))!.lesson.isPublished).toBe(true);
    expect(next.findLesson(createLessonId('l1'))!.lesson.reviewedByHuman).toBe(true);

    expect(next.findLesson(createLessonId('l2'))!.lesson.isPublished).toBe(false);
    expect(next.findModule(createModuleId('m2'))!.isPublished).toBe(false);
    expect(next.findLesson(createLessonId('l3'))!.lesson.isPublished).toBe(false);
    expect(next.findCourse(createCourseId('c2'))!.isPublished).toBe(false);
    expect(next.findLesson(createLessonId('l4'))!.lesson.isPublished).toBe(false);
  });

  it('unpublishLessonTree لا يسحب الآباء ما دام في الوحدة درس آخر معتمد', () => {
    const path = createTree(true);
    const next = path.unpublishLessonTree(createLessonId('l1'));

    expect(next.findLesson(createLessonId('l1'))!.lesson.isPublished).toBe(false);
    expect(next.findLesson(createLessonId('l2'))!.lesson.isPublished).toBe(true);
    expect(next.findModule(createModuleId('m1'))!.isPublished).toBe(true);
    expect(next.findCourse(createCourseId('c1'))!.isPublished).toBe(true);
    expect(next.isPublished).toBe(true);
  });

  it('unpublishLessonTree يسحب الوحدة فقط إذا فرغت، والكورس إذا فرغ، والمسار إذا فرغ', () => {
    let path = createTree(true);

    // سحب l1 ثم l2 ← تفرغ m1 فتُسحب، وتبقى m2 وc1 والمسار
    path = path.unpublishLessonTree(createLessonId('l1'));
    path = path.unpublishLessonTree(createLessonId('l2'));
    expect(path.findModule(createModuleId('m1'))!.isPublished).toBe(false);
    expect(path.findModule(createModuleId('m2'))!.isPublished).toBe(true);
    expect(path.findCourse(createCourseId('c1'))!.isPublished).toBe(true);
    expect(path.isPublished).toBe(true);

    // سحب l3 ← تفرغ m2 ثم يفرغ c1 فيُسحبان، ويبقى c2 والمسار
    path = path.unpublishLessonTree(createLessonId('l3'));
    expect(path.findModule(createModuleId('m2'))!.isPublished).toBe(false);
    expect(path.findCourse(createCourseId('c1'))!.isPublished).toBe(false);
    expect(path.findCourse(createCourseId('c2'))!.isPublished).toBe(true);
    expect(path.isPublished).toBe(true);

    // سحب l4 ← تفرغ m3 ثم c2 ثم المسار
    path = path.unpublishLessonTree(createLessonId('l4'));
    expect(path.findModule(createModuleId('m3'))!.isPublished).toBe(false);
    expect(path.findCourse(createCourseId('c2'))!.isPublished).toBe(false);
    expect(path.isPublished).toBe(false);
  });

  it('unpublishModuleTree يسحب كل دروس الوحدة ولا يمسّ بقية الوحدات، ويسحب الكورس والمسار فقط عند الفراغ', () => {
    let path = createTree(true);

    path = path.unpublishModuleTree(createModuleId('m1'));
    expect(path.findModule(createModuleId('m1'))!.isPublished).toBe(false);
    expect(path.findModule(createModuleId('m1'))!.lessons.every((l) => !l.isPublished)).toBe(true);
    expect(path.findModule(createModuleId('m2'))!.isPublished).toBe(true);
    expect(path.findLesson(createLessonId('l3'))!.lesson.isPublished).toBe(true);
    expect(path.findCourse(createCourseId('c1'))!.isPublished).toBe(true);
    expect(path.isPublished).toBe(true);

    path = path.unpublishModuleTree(createModuleId('m2'));
    expect(path.findCourse(createCourseId('c1'))!.isPublished).toBe(false);
    expect(path.findCourse(createCourseId('c2'))!.isPublished).toBe(true);
    expect(path.isPublished).toBe(true);

    path = path.unpublishModuleTree(createModuleId('m3'));
    expect(path.findCourse(createCourseId('c2'))!.isPublished).toBe(false);
    expect(path.isPublished).toBe(false);
  });

  it('unpublishCourseTree يسحب كل وحدات الكورس ودروسه ويبقي المسار ما دام هناك كورس آخر معتمد', () => {
    let path = createTree(true);

    path = path.unpublishCourseTree(createCourseId('c1'));
    const c1 = path.findCourse(createCourseId('c1'))!;
    expect(c1.isPublished).toBe(false);
    expect(c1.modules.every((m) => !m.isPublished)).toBe(true);
    expect(c1.modules.flatMap((m) => m.lessons).every((l) => !l.isPublished)).toBe(true);
    expect(path.findCourse(createCourseId('c2'))!.isPublished).toBe(true);
    expect(path.findLesson(createLessonId('l4'))!.lesson.isPublished).toBe(true);
    expect(path.isPublished).toBe(true);

    path = path.unpublishCourseTree(createCourseId('c2'));
    expect(path.findCourse(createCourseId('c2'))!.isPublished).toBe(false);
    expect(path.isPublished).toBe(false);
  });

  it('السحب الهرمي لا يحوّل أبًا غير معتمد سابقًا إلى معتمد حتى لو بقي أخ معتمد', () => {
    const l1 = createSampleLesson('l1', true);
    const l2 = createSampleLesson('l2', true);
    const mod = createSampleModule('m1', [l1, l2], false);
    const course = createSampleCourse('c1', [mod], false);
    const path = new LearningPath({
      id: createPathId('p1'),
      title: 'مسار قديم',
      description: '',
      targetGoal: 'هدف',
      subject: 'عام',
      courses: [course],
      isPublished: false,
    });

    const next = path.unpublishLessonTree(createLessonId('l1'));
    expect(next.findLesson(createLessonId('l1'))!.lesson.isPublished).toBe(false);
    expect(next.findLesson(createLessonId('l2'))!.lesson.isPublished).toBe(true);
    expect(next.findModule(createModuleId('m1'))!.isPublished).toBe(false);
    expect(next.findCourse(createCourseId('c1'))!.isPublished).toBe(false);
    expect(next.isPublished).toBe(false);
  });

  it('يرمي خطأً عند تمرير معرّف غير موجود للدوال الهرمية', () => {
    const path = createTree(false);
    expect(() => path.publishCourseTree(createCourseId('nope'))).toThrow();
    expect(() => path.unpublishModuleTree(createModuleId('nope'))).toThrow();
    expect(() => path.publishLessonTree(createLessonId('nope'))).toThrow();
  });

  it('السحب الهرمي يُبقي reviewedByHuman محفوظًا، وعدّادا المعلّق والمنشور يعكسان الحالة الموحّدة', () => {
    const path = createTree(false).publishPathTree();
    const l1 = path.findLesson(createLessonId('l1'))!.lesson;
    expect(l1.isPublished).toBe(true);
    expect(l1.reviewedByHuman).toBe(true);

    const unpublished = path.unpublishCourseTree(createCourseId('c1'));
    const c1 = unpublished.findCourse(createCourseId('c1'))!;
    expect(c1.isPublished).toBe(false);
    expect(c1.publishedLessonsCount).toBe(0);
    expect(c1.pendingLessonsCount).toBe(3);
    expect(c1.modules.flatMap((m) => m.lessons).every((l) => !l.isPublished && l.reviewedByHuman)).toBe(true);

    // درس منشور لكن فقد وسم المراجعة يُعدّ معلّقًا أيضًا
    const c2 = unpublished.findCourse(createCourseId('c2'))!;
    expect(c2.pendingLessonsCount).toBe(0);
    const m3 = c2.modules[0]!;
    const l4 = m3.lessons[0]!;
    m3.replaceLesson(l4.update({ reviewedByHuman: false }));
    expect(m3.publishedLessonsCount).toBe(1);
    expect(m3.pendingLessonsCount).toBe(1);
    expect(c2.pendingLessonsCount).toBe(1);
  });
});
