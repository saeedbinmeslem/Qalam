import { describe, expect, it } from 'vitest';
import {
  LearningEvent,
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
} from '@qalam/domain';
import type { LlmClient, LlmJsonRequest } from '../ports/llm-client.port.js';
import { AskLessonUseCase } from './ask-lesson.usecase.js';
import { addModule } from '../test-support/path-builder.js';

const NOW = new Date('2026-12-28T09:00:00Z');

function pathWith(notes?: string): LearningPath {
  const path = new LearningPath({ id: createPathId('p'), title: 'م', description: '', targetGoal: 'هدف', subject: 'عام' });
  const module = new Module({ id: createModuleId('m'), title: 'و', description: '', orderIndex: 1 });
  module.addLesson(
    new Lesson({
      id: createLessonId('l'),
      title: 'النظام الثنائي',
      segment: new VideoSegment({ videoId: 'abcdefghijk', startSeconds: 0, endSeconds: 300 }),
      sourceUrl: 'https://www.youtube.com/watch?v=abcdefghijk',
      channelName: 'قناة',
      notes,
    }),
  );
  addModule(path, module);
  return path;
}

const paths = (path: LearningPath) => ({
  save: async () => {},
  delete: async () => {},
  findById: async () => path,
  findBySubject: async () => [],
  findAll: async () => [path],
});

const ask = { pathId: 'p', lessonId: 'l', question: 'ما هو البت؟' };

describe('AskLessonUseCase (PRD-13 حواري + سياق + تسجيل)', () => {
  it('يرسل مادة الدرس والسؤال ويعيد الإجابة مع followUps', async () => {
    const calls: LlmJsonRequest[] = [];
    const llm: LlmClient = {
      generateJson: async (r) => (
        calls.push(r),
        { answerable: true, answer: ' البت أصغر وحدة بيانات. ', followUps: ['ما الفرق بين البت والبايت؟', 'أعطني مثالًا'] }
      ),
    };
    const out = await new AskLessonUseCase({ paths: paths(pathWith('البت هو 0 أو 1')), llm }).execute(ask);
    expect(out).toEqual({
      answer: 'البت أصغر وحدة بيانات.',
      grounded: true,
      followUps: ['ما الفرق بين البت والبايت؟', 'أعطني مثالًا'],
    });
    expect(calls[0]?.user).toContain('البت هو 0 أو 1');
    expect(calls[0]?.user).toContain('ما هو البت؟');
    expect(calls[0]?.system).toContain('من خارجها');
  });

  it('يمرر آخر 6 رسائل فقط، والنية السريعة، وسياق أخطاء الاختبار، ويسجّل questionText', async () => {
    const calls: LlmJsonRequest[] = [];
    const recorded: LearningEvent[] = [];
    const llm: LlmClient = {
      generateJson: async (r) => (calls.push(r), { answerable: true, answer: 'شرح مبسط', followUps: [] }),
    };
    const q1 = new QuizQuestion({
      id: createQuestionId('q1'),
      lessonId: createLessonId('l'),
      conceptId: createConceptId('con1'),
      prompt: 'كم بت في البايت الواحد؟',
      choices: ['4', '8', '16'],
      correctIndex: 1,
      explanation: 'البايت 8 بت.',
      status: 'approved',
      origin: 'manual',
    });
    const history = Array.from({ length: 8 }, (_, i) => ({
      role: i % 2 === 0 ? ('user' as const) : ('assistant' as const),
      content: `msg-${i + 1}`,
    }));

    const out = await new AskLessonUseCase({
      paths: paths(pathWith('البايت يساوي 8 بت')),
      llm,
      events: {
        listByUser: async () => [
          new LearningEvent({
            userId: 'u1',
            type: 'attempt_submitted',
            payload: { kind: 'quiz', lessonId: 'l', percent: 0, wrongQuestionIds: ['q1'] },
            occurredAt: NOW,
          }),
        ],
      },
      recorder: {
        record: async (e) => {
          recorded.push(e);
        },
      },
      clock: { now: () => NOW },
      questions: {
        findByLesson: async () => [q1],
        findById: async () => q1,
        save: async () => undefined,
        delete: async () => undefined,
      },
      transcriptStore: {
        find: async () => [{ startSeconds: 120, text: 'الحديث هنا عن تحويل البت إلى بايت' }],
        existing: async () => new Set(['abcdefghijk']),
        save: async () => undefined,
      },
    }).execute({
      ...ask,
      userId: 'u1',
      history,
      quickIntent: 'explain_simply',
      atSeconds: 130,
    });

    expect(out.grounded).toBe(true);
    expect(calls[0]?.user).not.toContain('msg-1');
    expect(calls[0]?.user).not.toContain('msg-2');
    expect(calls[0]?.user).toContain('msg-8');
    expect(calls[0]?.user).toContain('كم بت في البايت الواحد؟');
    expect(calls[0]?.user).toContain('بسّط الفكرة');
    expect(calls[0]?.user).toContain('2:10'); // 130s
    expect(calls[0]?.user).toContain('تحويل البت إلى بايت');

    expect(recorded).toHaveLength(1);
    expect(recorded[0]!.type).toBe('lesson_question_asked');
    expect(recorded[0]!.payload).toMatchObject({
      pathId: 'p',
      lessonId: 'l',
      grounded: true,
      questionText: 'ما هو البت؟',
      hadHistory: true,
      quickIntent: 'explain_simply',
      atSeconds: 130,
    });
  });

  it('يعيد grounded=false حين لا تغطي المادة السؤال ولا يتعطل إذا فشل تسجيل الحدث', async () => {
    const llm: LlmClient = {
      generateJson: async () => ({ answerable: false, answer: 'لا تغطيه المادة، راجع الفيديو.', followUps: [] }),
    };
    const out = await new AskLessonUseCase({
      paths: paths(pathWith('نص')),
      llm,
      recorder: {
        record: async () => {
          throw new Error('db down');
        },
      },
      clock: { now: () => NOW },
    }).execute({ ...ask, userId: 'u1' });
    expect(out.grounded).toBe(false);
  });

  it('يرفض: سؤال فارغ/طويل، بلا مفتاح، بلا مادة، وردّ تالف', async () => {
    const ok: LlmClient = { generateJson: async () => ({ answerable: true, answer: 'x', followUps: [] }) };
    const useCase = new AskLessonUseCase({ paths: paths(pathWith('نص')), llm: ok });
    await expect(useCase.execute({ ...ask, question: '  ' })).rejects.toThrow('اكتب سؤالك');
    await expect(useCase.execute({ ...ask, question: 'س'.repeat(501) })).rejects.toThrow('طويل');
    await expect(new AskLessonUseCase({ paths: paths(pathWith('نص')), llm: undefined }).execute(ask)).rejects.toThrow('غير مفعّل');
    await expect(new AskLessonUseCase({ paths: paths(pathWith()), llm: ok }).execute(ask)).rejects.toThrow('مادة نصية');
    const bad: LlmClient = { generateJson: async () => ({ answer: 5 }) };
    await expect(new AskLessonUseCase({ paths: paths(pathWith('نص')), llm: bad }).execute(ask)).rejects.toThrow('غير صالح');
  });
});
