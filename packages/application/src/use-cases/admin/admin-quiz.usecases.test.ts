import { describe, expect, it } from 'vitest';
import {
  AdminPolicy,
  Concept,
  QuizQuestion,
  type ConceptId,
  type LearningEvent,
  type LearningPath,
  type LessonId,
  type PathId,
  type QuestionId,
} from '@qalam/domain';
import { ForbiddenError } from '../../errors.js';
import type { ConceptRepositoryPort } from '../../ports/concept-repository.port.js';
import type { LlmClient, LlmJsonRequest, LlmVideoRequest } from '../../ports/llm-client.port.js';
import { ApproveLessonsUseCase, SetLessonReviewUseCase } from './admin-lessons.usecases.js';
import type { QuestionRepositoryPort } from '../../ports/question-repository.port.js';
import { AddLessonUseCase, UpdateLessonUseCase } from './admin-lessons.usecases.js';
import {
  AddQuestionUseCase,
  ApproveLessonQuestionsUseCase,
  ApproveQuestionUseCase,
  ApproveQuizzesUseCase,
  CountDraftQuestionsUseCase,
  DeleteQuestionUseCase,
  DraftLessonNotesUseCase,
  GenerateQuestionsUseCase,
  ListLessonQuestionsUseCase,
  UpdateQuestionUseCase,
  type QuizAdminDeps,
} from './admin-quiz.usecases.js';
import { CompleteLessonUseCase, GetLessonQuizUseCase, GetQuizAttemptResultUseCase, ListLessonQuizAttemptsUseCase, SubmitQuizUseCase } from '../learner-quiz.usecases.js';
import { parseGeneratedQuestions } from './generated-questions.js';
import { seedPathWithModule } from '../../test-support/admin-seed.js';

class Paths {
  store = new Map<string, LearningPath>();
  save = async (p: LearningPath) => void this.store.set(p.id, p);
  delete = async (id: PathId) => void this.store.delete(id);
  findById = async (id: PathId) => this.store.get(id) ?? null;
  findBySubject = async () => [...this.store.values()];
  findAll = async () => [...this.store.values()];
}

class Questions implements QuestionRepositoryPort {
  store = new Map<string, QuizQuestion>();
  async save(q: QuizQuestion) {
    this.store.set(q.id, q);
  }
  async findById(id: QuestionId) {
    return this.store.get(id) ?? null;
  }
  async findByLesson(lessonId: LessonId) {
    return [...this.store.values()].filter((q) => q.lessonId === lessonId);
  }
  async delete(id: QuestionId) {
    this.store.delete(id);
  }
}

class Concepts implements ConceptRepositoryPort {
  store = new Map<string, Concept>();
  async save(c: Concept) {
    this.store.set(c.id, c);
  }
  async findById(id: ConceptId) {
    return this.store.get(id) ?? null;
  }
  async findAll() {
    return [...this.store.values()];
  }
  async findByPath(pathId: PathId) {
    return [...this.store.values()].filter((c) => c.pathId === pathId);
  }
  async delete(id: ConceptId) {
    this.store.delete(id);
  }
}

const validAnswer = {
  questions: [
    { prompt: 'ما النظام الثنائي؟', choices: ['أساس 2', 'أساس 8', 'أساس 10', 'أساس 16'], correctIndex: 0, explanation: 'لأنه يستعمل رقمين.' },
    { prompt: 'كم بتًا في البايت؟', choices: ['4', '8', '16'], correctIndex: 1, explanation: 'البايت ثمانية بتات.' },
  ],
};

function fakeLlm(answer: unknown) {
  const calls: LlmJsonRequest[] = [];
  const llm: LlmClient = {
    generateJson: async (request) => {
      calls.push(request);
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
  return { llm, calls };
}

const admin = { id: 'u1', email: 'owner@qalam.dev' };
const stranger = { id: 'u2', email: 'x@x.com' };

async function setup(answer: unknown = validAnswer) {
  let n = 0;
  const { llm, calls } = fakeLlm(answer);
  const deps: QuizAdminDeps = {
    paths: new Paths(),
    concepts: new Concepts(),
    ids: { next: (prefix) => `${prefix}-${++n}` },
    policy: AdminPolicy.fromList('owner@qalam.dev'),
    questions: new Questions(),
    llm,
  };
  const { pathId, moduleId } = await seedPathWithModule(deps, admin);
  const fields = {
    title: 'درس', videoUrl: 'qTVRs1wTwho', start: '0:00', end: '5:00',
    channelName: 'قناة', language: 'ar', summary: '', notes: 'النظام الثنائي يستعمل الرقمين 0 و1. البايت ثمانية بتات.',
  };
  const { lessonId } = await new AddLessonUseCase(deps).execute({ actor: admin, pathId, moduleId, ...fields });
  return { deps, calls, pathId, lessonId, fields };
}

describe('GenerateQuestionsUseCase (توليد الأسئلة)', () => {
  it('يحفظ أسئلة الذكاء الاصطناعي مسودات مبنية على ملاحظات الدرس', async () => {
    const { deps, calls, pathId, lessonId } = await setup();
    const out = await new GenerateQuestionsUseCase(deps).execute({ actor: admin, pathId, lessonId, count: 2 });
    expect(out.created).toBe(2);

    const saved = await new ListLessonQuestionsUseCase(deps).execute({ actor: admin, lessonId });
    expect(saved.map((q) => [q.status, q.origin, q.conceptId])).toEqual([
      ['draft', 'ai', 'c1'],
      ['draft', 'ai', 'c1'],
    ]);
    expect(calls[0]?.user).toContain('النظام الثنائي يستعمل الرقمين');
    expect(calls[0]?.system).toContain('ملاحظات المصدر');
  });

  it('يرفض التوليد بلا ملاحظات، ولا يستدعي النموذج', async () => {
    const { deps, calls, pathId, lessonId, fields } = await setup();
    await new UpdateLessonUseCase(deps).execute({ actor: admin, pathId, lessonId, ...fields, notes: '' });
    await expect(new GenerateQuestionsUseCase(deps).execute({ actor: admin, pathId, lessonId, count: 3 })).rejects.toThrow('ملاحظات');
    expect(calls).toHaveLength(0);
  });

  it('يرفض الدفعة كلها عند ردّ غير صالح ولا يحفظ شيئًا', async () => {
    const bad = { questions: [validAnswer.questions[0], { prompt: 'س', choices: ['أ', 'ب'], correctIndex: 0, explanation: '' }] };
    const { deps, pathId, lessonId } = await setup(bad);
    await expect(new GenerateQuestionsUseCase(deps).execute({ actor: admin, pathId, lessonId, count: 5 })).rejects.toThrow('عدد الخيارات');
    expect((deps.questions as Questions).store.size).toBe(0);
  });

  it('يقصّ الزيادة عن العدد المطلوب، ويمرّر فشل النموذج، ويمنع غير المدير', async () => {
    const { deps, pathId, lessonId } = await setup();
    expect((await new GenerateQuestionsUseCase(deps).execute({ actor: admin, pathId, lessonId, count: 1 })).created).toBe(1);

    const failing = await setup(new Error('تعذّر الاتصال بالنموذج'));
    await expect(new GenerateQuestionsUseCase(failing.deps).execute({ actor: admin, pathId: failing.pathId, lessonId: failing.lessonId, count: 2 })).rejects.toThrow('تعذّر الاتصال');
    await expect(new GenerateQuestionsUseCase(deps).execute({ actor: stranger, pathId, lessonId, count: 2 })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('DraftLessonNotesUseCase (مسودة ملاحظات من الفيديو)', () => {
  const withVideo = (describeVideo?: LlmClient['describeVideo']) => async () => {
    const ctx = await setup();
    // نبدأ بدرس بلا ملاحظات
    await new UpdateLessonUseCase(ctx.deps).execute({ actor: admin, pathId: ctx.pathId, lessonId: ctx.lessonId, ...ctx.fields, notes: '' });
    const llm: LlmClient = { generateJson: async () => ({}), ...(describeVideo ? { describeVideo } : {}) };
    return { ...ctx, deps: { ...ctx.deps, llm } as QuizAdminDeps };
  };

  it('يقرأ مقطع الدرس ويحفظ المسودة كملاحظات، ويسقط اعتماد المراجعة', async () => {
    const seen: LlmVideoRequest[] = [];
    const { deps, pathId, lessonId } = await withVideo(async (r) => (seen.push(r), '  1. البت أصغر وحدة.  '))();
    await new SetLessonReviewUseCase(deps).execute({ actor: admin, pathId, lessonId, reviewed: true });

    await new DraftLessonNotesUseCase(deps).execute({ actor: admin, pathId, lessonId });

    const lesson = (await deps.paths.findById(pathId as never))!.findLesson(lessonId as never)!.lesson;
    expect(lesson.notes).toBe('1. البت أصغر وحدة.');
    expect(lesson.reviewedByHuman).toBe(false);
    expect(seen[0]).toMatchObject({ videoUrl: 'https://www.youtube.com/watch?v=qTVRs1wTwho', startSeconds: 0, endSeconds: 300 });
    expect(seen[0]?.instructions).toContain('ما قيل في المقطع فقط');
  });

  it('يرفض عند وجود ملاحظات، أو مزوّد لا يقرأ الفيديو، أو ردّ فارغ، أو غير مدير', async () => {
    const ctx = await setup(); // للدرس ملاحظات أصلًا
    const withDescribe = { ...ctx.deps, llm: { generateJson: async () => ({}), describeVideo: async () => 'x' } } as QuizAdminDeps;
    await expect(new DraftLessonNotesUseCase(withDescribe).execute({ actor: admin, pathId: ctx.pathId, lessonId: ctx.lessonId })).rejects.toThrow('ملاحظات بالفعل');

    const noVideo = await withVideo()();
    await expect(new DraftLessonNotesUseCase(noVideo.deps).execute({ actor: admin, pathId: noVideo.pathId, lessonId: noVideo.lessonId })).rejects.toThrow('لا يقرأ الفيديو');

    const empty = await withVideo(async () => '   ')();
    await expect(new DraftLessonNotesUseCase(empty.deps).execute({ actor: admin, pathId: empty.pathId, lessonId: empty.lessonId })).rejects.toThrow('لم يُرجع');
    await expect(new DraftLessonNotesUseCase(empty.deps).execute({ actor: stranger, pathId: empty.pathId, lessonId: empty.lessonId })).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('AddQuestionUseCase (سؤال يدوي)', () => {
  it('يحفظ سؤال المالك مسودة يدوية، ويرفض البيانات الخاطئة وغير المدير', async () => {
    const { deps, pathId, lessonId } = await setup();
    const add = (over: object = {}, actor = admin) =>
      new AddQuestionUseCase(deps).execute({
        actor, pathId, lessonId, prompt: 'س؟', choices: ['أ', 'ب', 'ج'], correctIndex: 1, explanation: 'ش', ...over,
      });

    const { questionId } = await add();
    const saved = (await new ListLessonQuestionsUseCase(deps).execute({ actor: admin, lessonId }))[0]!;
    expect(saved).toMatchObject({ id: questionId, status: 'draft', origin: 'manual', conceptId: 'c1', correctIndex: 1 });

    await expect(add({ correctIndex: 9 })).rejects.toThrow('خارج نطاق');
    await expect(add({}, stranger)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('parseGeneratedQuestions', () => {
  it('يرفض الأشكال الخاطئة', () => {
    expect(() => parseGeneratedQuestions(null)).toThrow('قائمة');
    expect(() => parseGeneratedQuestions({})).toThrow('قائمة');
    expect(() => parseGeneratedQuestions({ questions: [{ prompt: 1 }] })).toThrow('ناقص');
    expect(() => parseGeneratedQuestions({ questions: [{ prompt: 'س', explanation: '', choices: [1], correctIndex: 0 }] })).toThrow('خيارات');
    expect(() => parseGeneratedQuestions({ questions: [{ prompt: 'س', explanation: '', choices: ['أ'], correctIndex: '0' }] })).toThrow('الإجابة');
  });
});

describe('اعتماد كل أسئلة الدرس دفعة واحدة', () => {
  it('يعتمد المسودات فقط ويعيد عددها، ويمنع غير المدير', async () => {
    const { deps, pathId, lessonId } = await setup();
    await new GenerateQuestionsUseCase(deps).execute({ actor: admin, pathId, lessonId, count: 2 });
    const [first] = await new ListLessonQuestionsUseCase(deps).execute({ actor: admin, lessonId });
    await new ApproveQuestionUseCase(deps).execute({ actor: admin, questionId: first!.id });

    await expect(new ApproveLessonQuestionsUseCase(deps).execute({ actor: stranger, lessonId })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await new ApproveLessonQuestionsUseCase(deps).execute({ actor: admin, lessonId })).toEqual({ approved: 1 });
    expect((await new ListLessonQuestionsUseCase(deps).execute({ actor: admin, lessonId })).every((q) => q.isApproved)).toBe(true);
    expect(await new ApproveLessonQuestionsUseCase(deps).execute({ actor: admin, lessonId })).toEqual({ approved: 0 });
  });
});

describe('اعتماد الدروس دفعة (كورس أو وحدة)', () => {
  it('يعتمد غير المعتمد في الوحدة أو الكورس هرميًا مع الآباء ودون الإخوة، ويمنع غير المدير', async () => {
    const { deps, pathId, lessonId, fields } = await setup();
    const initialPath = (await deps.paths.findById(pathId as never))!;
    const course = initialPath.courses[0]!;
    const moduleId = course.modules[0]!.id;
    await new AddLessonUseCase(deps).execute({ actor: admin, pathId, moduleId, ...fields, title: 'ثاني' });
    await new SetLessonReviewUseCase(deps).execute({ actor: admin, pathId, lessonId, reviewed: true });
    const loadPath = async () => (await deps.paths.findById(pathId as never))!;
    const lessons = async () => (await loadPath()).courses[0]!.modules[0]!.lessons;

    await expect(new ApproveLessonsUseCase(deps).execute({ actor: stranger, pathId, moduleId })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await new ApproveLessonsUseCase(deps).execute({ actor: admin, pathId, moduleId })).toEqual({ approved: 1 });
    expect((await lessons()).every((l) => l.reviewedByHuman && l.isPublished)).toBe(true);
    expect((await loadPath()).isPublished).toBe(true);
    expect((await loadPath()).courses[0]!.isPublished).toBe(true);
    expect((await loadPath()).courses[0]!.modules[0]!.isPublished).toBe(true);

    await new UpdateLessonUseCase(deps).execute({ actor: admin, pathId, lessonId, ...fields, title: 'عُدّل' });
    expect(await new ApproveLessonsUseCase(deps).execute({ actor: admin, pathId, courseId: course.id })).toEqual({ approved: 1 });
    expect((await loadPath()).isPublished).toBe(true);
    expect((await loadPath()).courses[0]!.isPublished).toBe(true);
    expect((await loadPath()).courses[0]!.modules[0]!.isPublished).toBe(true);
    await expect(new ApproveLessonsUseCase(deps).execute({ actor: admin, pathId, courseId: 'nope' })).rejects.toThrow('الكورس');
  });

  it('يعتمد الآباء حتى لو كانت كل الدروس معتمدة ومراجعة سابقًا (حالة قديمة)', async () => {
    const { deps, pathId } = await setup();
    const path = (await deps.paths.findById(pathId as never))!;
    const course = path.courses[0]!;
    const module = course.modules[0]!;
    const published = path.publishCourseTree(course.id);
    const publishedCourse = published.findCourse(course.id)!;
    const stalePath = published.unpublish();
    stalePath.replaceCourse(publishedCourse.unpublish());
    await deps.paths.save(stalePath);

    const stale = (await deps.paths.findById(pathId as never))!;
    expect(stale.isPublished).toBe(false);
    expect(stale.courses[0]!.isPublished).toBe(false);

    expect(await new ApproveLessonsUseCase(deps).execute({ actor: admin, pathId, moduleId: module.id })).toEqual({ approved: 0 });
    const after = (await deps.paths.findById(pathId as never))!;
    expect(after.isPublished).toBe(true);
    expect(after.courses[0]!.isPublished).toBe(true);
    expect(after.courses[0]!.modules[0]!.isPublished).toBe(true);
  });
});

describe('اعتماد الاختبارات دفعة (كورس أو وحدة)', () => {
  it('يعدّ المسودات ويعتمدها دون المساس بالدروس، ويمنع غير المدير', async () => {
    const { deps, pathId, lessonId } = await setup();
    await new GenerateQuestionsUseCase(deps).execute({ actor: admin, pathId, lessonId, count: 2 });
    const course = (await deps.paths.findById(pathId as never))!.courses[0]!;
    const moduleId = course.modules[0]!.id;

    expect(await new CountDraftQuestionsUseCase(deps).execute({ actor: admin, pathId, courseId: course.id })).toEqual({ [lessonId]: 2 });
    await expect(new ApproveQuizzesUseCase(deps).execute({ actor: stranger, pathId, moduleId })).rejects.toBeInstanceOf(ForbiddenError);
    expect(await new ApproveQuizzesUseCase(deps).execute({ actor: admin, pathId, moduleId })).toEqual({ approved: 2 });
    expect(await new CountDraftQuestionsUseCase(deps).execute({ actor: admin, pathId, moduleId })).toEqual({});
    expect(await new ApproveQuizzesUseCase(deps).execute({ actor: admin, pathId, courseId: course.id })).toEqual({ approved: 0 });
    await expect(new ApproveQuizzesUseCase(deps).execute({ actor: admin, pathId, courseId: 'nope' })).rejects.toThrow('الكورس');
  });
});

describe('اعتماد الأسئلة وتجربة المتعلم', () => {
  it('المتعلم لا يرى إلا المعتمد وبلا الإجابة الصحيحة، وتعديل السؤال يسحب اعتماده', async () => {
    const { deps, pathId, lessonId } = await setup();
    await new GenerateQuestionsUseCase(deps).execute({ actor: admin, pathId, lessonId, count: 2 });
    const [first, second] = await new ListLessonQuestionsUseCase(deps).execute({ actor: admin, lessonId });
    const view = new GetLessonQuizUseCase(deps.questions);

    expect(await view.execute({ lessonId })).toEqual([]);

    await new ApproveQuestionUseCase(deps).execute({ actor: admin, questionId: first!.id });
    const shown = await view.execute({ lessonId });
    expect(shown).toHaveLength(1);
    expect(Object.keys(shown[0]!)).toEqual(['id', 'prompt', 'choices']);

    await new UpdateQuestionUseCase(deps).execute({
      actor: admin, questionId: first!.id, prompt: 'معدّل', choices: ['أ', 'ب', 'ج'], correctIndex: 2, explanation: '',
    });
    expect(await view.execute({ lessonId })).toEqual([]);

    await new DeleteQuestionUseCase(deps).execute({ actor: admin, questionId: second!.id });
    expect((deps.questions as Questions).store.size).toBe(1);
    await expect(new ApproveQuestionUseCase(deps).execute({ actor: stranger, questionId: first!.id })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('التسليم يصحّح ويحفظ المحاولة بمعرّف وإجابات وأسئلة خاطئة، وجلب النتيجة محصور بصاحبها وبالدرس', async () => {
    const { deps, pathId, lessonId } = await setup();
    const events: LearningEvent[] = [];
    let seq = 0;
    const ids = { next: (prefix: string) => `${prefix}-${++seq}` };
    let tick = 0;
    const clock = { now: () => new Date(2026, 0, 1, 10, 0, tick++) };
    const eventReader = {
      listByUser: async (userId: string, types?: readonly LearningEvent['type'][]) =>
        events.filter((e) => e.userId === userId && (!types || types.includes(e.type))),
    };
    const submit = new SubmitQuizUseCase(deps.questions, { record: async (e) => void events.push(e) }, clock, eventReader, ids);

    await expect(submit.execute({ userId: 'u', pathId, lessonId, answers: {} })).rejects.toThrow('لا يوجد اختبار');

    await new GenerateQuestionsUseCase(deps).execute({ actor: admin, pathId, lessonId, count: 2 });
    for (const q of await new ListLessonQuestionsUseCase(deps).execute({ actor: admin, lessonId })) {
      await new ApproveQuestionUseCase(deps).execute({ actor: admin, questionId: q.id });
    }
    const [q1, q2] = await new ListLessonQuestionsUseCase(deps).execute({ actor: admin, lessonId });

    const submitted = await submit.execute({
      userId: 'u',
      pathId,
      lessonId,
      answers: { [q1!.id]: q1!.correctIndex, [q2!.id]: (q2!.correctIndex + 1) % 3, extra: 99 },
    });
    expect(submitted.attemptId).toBe('att-1');
    expect(submitted.result).toMatchObject({ correct: 1, total: 2, percent: 50, weakConceptIds: ['c1'] });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'attempt_submitted', userId: 'u' });
    expect(events[0]?.payload).toMatchObject({
      kind: 'quiz',
      attemptId: 'att-1',
      lessonId,
      questionIds: [q1!.id, q2!.id],
      answers: { [q1!.id]: q1!.correctIndex, [q2!.id]: (q2!.correctIndex + 1) % 3 },
      wrongQuestionIds: [q2!.id],
      correct: 1,
      total: 2,
      percent: 50,
    });

    // جلب النتيجة بالمعرّف المحفوظ يعمل لصاحب المحاولة والدرس الصحيح فقط، ولا يسجّل حدثًا جديدًا
    const getResult = new GetQuizAttemptResultUseCase(deps.questions, eventReader);
    const saved = await getResult.execute({ userId: 'u', lessonId, attemptId: 'att-1' });
    expect(saved?.result).toMatchObject({ correct: 1, total: 2, percent: 50 });
    expect(events).toHaveLength(1);

    // منع الوصول من مستخدم آخر أو درس آخر أو معرّف عشوائي
    expect(await getResult.execute({ userId: 'other', lessonId, attemptId: 'att-1' })).toBeNull();
    expect(await getResult.execute({ userId: 'u', lessonId: 'other-lesson', attemptId: 'att-1' })).toBeNull();
    expect(await getResult.execute({ userId: 'u', lessonId, attemptId: 'missing' })).toBeNull();

    // قائمة المحاولات تعيد الأحدث أولًا
    await submit.execute({ userId: 'u', pathId, lessonId, answers: { [q1!.id]: q1!.correctIndex, [q2!.id]: q2!.correctIndex } });
    const history = await new ListLessonQuizAttemptsUseCase(eventReader).execute({ userId: 'u', lessonId });
    expect(history.map((h) => [h.attemptId, h.percent])).toEqual([['att-2', 100], ['att-1', 50]]);
  });

  it('عند اجتياز الاختبار يُسجَّل lesson_completed تلقائيًا مرة واحدة، وCompleteLessonUseCase يمنع الإكمال قبل الاجتياز', async () => {
    const { deps, pathId, lessonId } = await setup();
    const events: LearningEvent[] = [];
    let tick = 0;
    const clock = { now: () => new Date(2026, 0, 1, 0, 0, tick++) };
    const eventReader = {
      listByUser: async (userId: string, types?: readonly LearningEvent['type'][]) =>
        events.filter((e) => e.userId === userId && (!types || types.includes(e.type))),
    };
    const recorder = { record: async (e: LearningEvent) => void events.push(e) };
    let seq = 0;
    const ids = { next: (prefix: string) => `${prefix}-${++seq}` };
    const submit = new SubmitQuizUseCase(deps.questions, recorder, clock, eventReader, ids);
    const complete = new CompleteLessonUseCase(deps.questions, eventReader, recorder, clock);

    // درس بلا اختبار معتمد: الإكمال اليدوي يعمل ولا يتكرر
    expect(await complete.execute({ userId: 'no-quiz', pathId, lessonId })).toEqual({ completed: true, alreadyCompleted: false });
    expect(await complete.execute({ userId: 'no-quiz', pathId, lessonId })).toEqual({ completed: true, alreadyCompleted: true });
    expect(events.filter((e) => e.userId === 'no-quiz' && e.type === 'lesson_completed')).toHaveLength(1);

    // بعد اعتماد الاختبار: لا يُسمح بالإكمال اليدوي قبل الاجتياز
    await new GenerateQuestionsUseCase(deps).execute({ actor: admin, pathId, lessonId, count: 2 });
    for (const q of await new ListLessonQuestionsUseCase(deps).execute({ actor: admin, lessonId })) {
      await new ApproveQuestionUseCase(deps).execute({ actor: admin, questionId: q.id });
    }
    const [q1, q2] = await new ListLessonQuestionsUseCase(deps).execute({ actor: admin, lessonId });

    expect(await complete.execute({ userId: 'u', pathId, lessonId })).toEqual({ completed: false, reason: 'quiz_required' });
    expect(events.filter((e) => e.userId === 'u' && e.type === 'lesson_completed')).toHaveLength(0);

    // إكمال قديم (قبل وجود الاختبار) يبقى محفوظًا دون خطأ
    expect(await complete.execute({ userId: 'no-quiz', pathId, lessonId })).toEqual({ completed: true, alreadyCompleted: true });

    // الرسوب (50%) لا يسجّل إكمالًا ولا يفتح الإكمال اليدوي
    await submit.execute({ userId: 'u', pathId, lessonId, answers: { [q1!.id]: q1!.correctIndex, [q2!.id]: (q2!.correctIndex + 1) % 3 } });
    expect(events.filter((e) => e.userId === 'u' && e.type === 'lesson_completed')).toHaveLength(0);
    expect(await complete.execute({ userId: 'u', pathId, lessonId })).toEqual({ completed: false, reason: 'quiz_required' });

    // الاجتياز (100%) يسجّل lesson_completed تلقائيًا مع source: 'quiz_pass'
    const pass = await submit.execute({ userId: 'u', pathId, lessonId, answers: { [q1!.id]: q1!.correctIndex, [q2!.id]: q2!.correctIndex } });
    expect(pass.result.percent).toBe(100);
    const completions = events.filter((e) => e.userId === 'u' && e.type === 'lesson_completed');
    expect(completions).toHaveLength(1);
    expect(completions[0]?.payload).toMatchObject({ pathId, lessonId, source: 'quiz_pass' });

    // إعادة اجتياز الاختبار لا تكرّر حدث lesson_completed
    await submit.execute({ userId: 'u', pathId, lessonId, answers: { [q1!.id]: q1!.correctIndex, [q2!.id]: q2!.correctIndex } });
    expect(events.filter((e) => e.userId === 'u' && e.type === 'lesson_completed')).toHaveLength(1);
  });
});
