import { describe, expect, it } from 'vitest';
import {
  Concept,
  LearningPath,
  Lesson,
  Module,
  QuizQuestion,
  VideoSegment,
  createConceptId,
  createLessonId,
  createModuleId,
  createPathId,
  createQuestionId,
  type LearningEvent,
  type LessonId,
} from '@qalam/domain';
import type { ConceptRepositoryPort } from '../ports/concept-repository.port.js';
import type { PathRepositoryPort } from '../ports/path-repository.port.js';
import type { QuestionRepositoryPort } from '../ports/question-repository.port.js';
import {
  GetDiagnosticAttemptResultUseCase,
  GetDiagnosticUseCase,
  SubmitDiagnosticUseCase,
  type DiagnosticDeps,
} from './diagnostic.usecases.js';
import { addCourseWithModule } from '../test-support/path-builder.js';

function build() {
  const path = new LearningPath({ id: createPathId('p'), title: 'م', description: '', targetGoal: 'هدف', subject: 'ع' });
  const modules = new Map<string, Module>();
  for (const [id, concept] of [['l1', 'a'], ['l2', 'a'], ['l3', 'b']] as const) {
    const module = modules.get(concept) ?? new Module({ id: createModuleId(`m-${concept}`), title: 'و', description: '', orderIndex: 1 });
    modules.set(concept, module);
    module.addLesson(
      new Lesson({
        id: createLessonId(id),
        title: `درس ${id}`,
        segment: new VideoSegment({ videoId: 'abcdefghijk', startSeconds: 0, endSeconds: 60 }),
        sourceUrl: 'https://www.youtube.com/watch?v=abcdefghijk',
        channelName: 'قناة',
      }),
    );
  }
  for (const [concept, module] of modules) addCourseWithModule(path, module, concept);

  const q = (id: string, lessonId: string, concept: string, status: 'approved' | 'draft' = 'approved') =>
    new QuizQuestion({
      id: createQuestionId(id), lessonId: createLessonId(lessonId), conceptId: createConceptId(concept),
      prompt: id, choices: ['أ', 'ب', 'ج'], correctIndex: 0, explanation: '', status,
    });
  const all = [q('a1', 'l1', 'a'), q('a2', 'l2', 'a'), q('b1', 'l3', 'b'), q('b2', 'l3', 'b', 'draft')];

  const deps: DiagnosticDeps = {
    paths: { findById: async (id) => (id === 'p' ? path : null) } as PathRepositoryPort,
    questions: { findByLesson: async (id: LessonId) => all.filter((x) => x.lessonId === id) } as unknown as QuestionRepositoryPort,
    concepts: {
      findAll: async () => [
        new Concept({ id: createConceptId('a'), pathId: createPathId('p'), name: 'المفهوم أ', description: '', level: 1 }),
        new Concept({ id: createConceptId('b'), pathId: createPathId('p'), name: 'المفهوم ب', description: '', level: 1 }),
      ],
    } as unknown as ConceptRepositoryPort,
  };
  return deps;
}

describe('الاختبار التشخيصي', () => {
  it('يعرض المعتمد فقط وبلا إجابات', async () => {
    const shown = await new GetDiagnosticUseCase(build()).execute({ pathId: 'p' });
    expect(shown.map((s) => s.id)).toEqual(['a1', 'a2', 'b1']);
    expect(Object.keys(shown[0]!)).toEqual(['id', 'prompt', 'choices']);
  });

  it('التسليم: يتخطى مفهوم «أ» (سؤالان صحيحان) ولا يتخطى «ب» (سؤال واحد = دليل غير كافٍ)، ويحفظ المحاولة بمعرّفها', async () => {
    const events: LearningEvent[] = [];
    let seq = 0;
    const ids = { next: (prefix: string) => `${prefix}-${++seq}` };
    const reader = {
      listByUser: async (userId: string, types?: readonly LearningEvent['type'][]) =>
        events.filter((e) => e.userId === userId && (!types || types.includes(e.type))),
    };
    const deps = build();
    const submit = new SubmitDiagnosticUseCase(deps, { record: async (e) => void events.push(e) }, { now: () => new Date('2026-01-01') }, ids);

    const outcome = await submit.execute({ userId: 'u', pathId: 'p', answers: { a1: 0, a2: 0, b1: 0, bogus: 5 } });

    expect(outcome.attemptId).toBe('diag-1');
    expect(outcome.result).toMatchObject({ correct: 3, total: 3, percent: 100 });
    expect(outcome.skippedLessons.map((s) => s.lessonId)).toEqual(['l1', 'l2']);
    expect(outcome.skippedLessons[0]?.reason).toContain('«المفهوم أ»');
    // درسان مدة كل منهما 60 ثانية: estimateLessonMinutes(60) = 7 دقائق، المجموع 14 دقيقة
    expect(outcome.savedMinutes).toBe(14);

    expect(events.map((e) => e.type)).toEqual(['diagnostic_completed', 'plan_decision', 'plan_decision']);
    expect(events[0]?.payload).toMatchObject({
      attemptId: 'diag-1',
      pathId: 'p',
      questionIds: ['a1', 'a2', 'b1'],
      answers: { a1: 0, a2: 0, b1: 0 },
      wrongQuestionIds: [],
      masteredConceptIds: ['a'],
    });
    expect(events[1]?.payload).toMatchObject({ decision: 'skip_lesson', lessonId: 'l1', attemptId: 'diag-1' });
    expect(typeof events[1]?.payload['reason']).toBe('string');

    // جلب النتيجة بالمعرّف المحفوظ محصور بصاحب المحاولة وبالمسار الصحيح
    const getResult = new GetDiagnosticAttemptResultUseCase(deps, reader);
    const saved = await getResult.execute({ userId: 'u', pathId: 'p', attemptId: 'diag-1' });
    expect(saved?.result).toMatchObject({ correct: 3, total: 3, percent: 100 });
    expect(saved?.skippedLessons.map((s) => s.lessonId)).toEqual(['l1', 'l2']);
    expect(saved?.savedMinutes).toBe(14);
    expect(await getResult.execute({ userId: 'other', pathId: 'p', attemptId: 'diag-1' })).toBeNull();
    expect(await getResult.execute({ userId: 'u', pathId: 'other-path', attemptId: 'diag-1' })).toBeNull();
    expect(await getResult.execute({ userId: 'u', pathId: 'p', attemptId: 'missing' })).toBeNull();
  });

  it('خطأ في أحد أسئلة المفهوم يلغي تخطيه ويسجّل wrongQuestionIds، وجلب النتيجة لا يسجّل شيئًا', async () => {
    const events: LearningEvent[] = [];
    let seq = 0;
    const ids = { next: (prefix: string) => `${prefix}-${++seq}` };
    const reader = {
      listByUser: async (userId: string, types?: readonly LearningEvent['type'][]) =>
        events.filter((e) => e.userId === userId && (!types || types.includes(e.type))),
    };
    const deps = build();

    const submit = new SubmitDiagnosticUseCase(deps, { record: async (e) => void events.push(e) }, { now: () => new Date() }, ids);
    const outcome = await submit.execute({ userId: 'u', pathId: 'p', answers: { a1: 0, a2: 2, b1: 0 } });
    expect(outcome.skippedLessons).toEqual([]);
    expect(outcome.savedMinutes).toBe(0);
    expect(events.map((e) => e.type)).toEqual(['diagnostic_completed']);
    expect(events[0]?.payload['wrongQuestionIds']).toEqual(['a2']);

    const saved = await new GetDiagnosticAttemptResultUseCase(deps, reader).execute({ userId: 'u', pathId: 'p', attemptId: outcome.attemptId });
    expect(saved?.skippedLessons).toEqual([]);
    expect(saved?.savedMinutes).toBe(0);
    expect(events).toHaveLength(1);
  });

  it('يتجاهل القيم الفارغة وغير الرقمية والسالبة عند التسليم ولا يعدّها إجابات صحيحة', async () => {
    const events: LearningEvent[] = [];
    const deps = build();
    const submit = new SubmitDiagnosticUseCase(deps, { record: async (e) => void events.push(e) }, { now: () => new Date() }, { next: () => 'diag-1' });
    const outcome = await submit.execute({
      userId: 'u',
      pathId: 'p',
      answers: {
        a1: '' as unknown as number,
        a2: Number.NaN,
        b1: -1,
      },
    });
    expect(outcome.result).toMatchObject({ correct: 0, total: 3, percent: 0 });
    expect(outcome.skippedLessons).toEqual([]);
    expect(outcome.savedMinutes).toBe(0);
    expect(events[0]?.payload['answers']).toEqual({});
    expect(events[0]?.payload['wrongQuestionIds']).toEqual(['a1', 'a2', 'b1']);
  });

  it('يرفض مسارًا غير موجود أو بلا أسئلة معتمدة', async () => {
    await expect(new GetDiagnosticUseCase(build()).execute({ pathId: 'zzz' })).rejects.toThrow('غير موجود');
    const empty = { ...build(), questions: { findByLesson: async () => [] } as unknown as QuestionRepositoryPort };
    const submit = new SubmitDiagnosticUseCase(empty, { record: async () => {} }, { now: () => new Date() }, { next: () => 'diag-1' });
    await expect(submit.execute({ userId: 'u', pathId: 'p', answers: {} })).rejects.toThrow('لا يوجد اختبار تشخيصي');
  });
});
