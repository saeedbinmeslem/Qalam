import { describe, expect, it } from 'vitest';
import {
  AdminPolicy,
  Exercise,
  LearningEvent,
  createConceptId,
  createExerciseId,
  createLessonId,
  createPathId,
  decideNextStep,
  LearningPath,
  Course,
  Module,
  Lesson,
  VideoSegment,
  createCourseId,
  createModuleId,
} from '@qalam/domain';
import { FakeCodeEvaluator } from '../ports/code-evaluator.port.js';
import type { ExerciseRepositoryPort } from '../ports/exercise-repository.port.js';
import {
  GetExerciseUseCase,
  SaveExerciseUseCase,
  SetExerciseStatusUseCase,
  SubmitExerciseAttemptUseCase,
} from './exercise.usecases.js';
import { ForbiddenError } from '../errors.js';

const NOW = new Date('2026-12-28T10:00:00Z');
const ADMIN = { id: 'admin-1', email: 'admin@qalam.app' };
const USER = { id: 'u1', email: 'learner@example.com' };

class FakeExerciseRepo implements ExerciseRepositoryPort {
  items = new Map<string, Exercise>();
  async findAll() {
    return [...this.items.values()];
  }
  async findById(id: string) {
    return this.items.get(id) ?? null;
  }
  async findByLesson(lessonId: string) {
    return [...this.items.values()].filter((e) => e.lessonId === lessonId);
  }
  async save(ex: Exercise) {
    this.items.set(ex.id, ex);
  }
  async delete(id: string) {
    this.items.delete(id);
  }
}

function makePath(): LearningPath {
  const m = new Module({ id: createModuleId('m1'), title: 'و1', description: '', orderIndex: 1, isPublished: true });
  m.addLesson(
    new Lesson({
      id: createLessonId('l1'),
      title: 'الشروط والمقارنات',
      segment: new VideoSegment({ videoId: 'dQw4w9WgXcQ', startSeconds: 0, endSeconds: 300 }),
      sourceUrl: 'https://youtube.com/watch?v=1',
      channelName: 'قناة',
      isPublished: true,
    }),
  );
  const c = new Course({
    id: createCourseId('c1'),
    conceptId: createConceptId('con1'),
    title: 'كورس 1',
    description: '',
    orderIndex: 1,
    isPublished: true,
  });
  c.addModule(m);
  const p = new LearningPath({
    id: createPathId('p1'),
    title: 'مسار 1',
    description: '',
    targetGoal: 'هدف',
    subject: 'برمجة',
    isPublished: true,
    createdAt: NOW,
    updatedAt: NOW,
  });
  p.addCourse(c);
  return p;
}

describe('Exercise use cases & code error agent integration (PRD-15)', () => {
  it('redacts hidden test cases, records code attempt with errorCategory, and triggers agent review naming the error', async () => {
    const repo = new FakeExerciseRepo();
    const ex = new Exercise({
      id: createExerciseId('ex-1'),
      pathId: createPathId('p1'),
      lessonId: createLessonId('l1'),
      conceptId: createConceptId('con1'),
      title: 'تحقق من المساواة',
      prompt: 'اقرأ عددين واطبع متساويان إن تساويا',
      language: 'cpp',
      starterCode: 'int main(){}',
      testCases: [
        { id: 'tc-1', input: '5 5\n', expectedOutput: '1\n', isHidden: false },
        { id: 'tc-2', input: '5 6\n', expectedOutput: '0\n', isHidden: true },
      ],
      status: 'approved',
    });
    await repo.save(ex);

    const view = await new GetExerciseUseCase(repo).execute({ exerciseId: 'ex-1' });
    expect(view?.publicTestCases).toHaveLength(1);
    expect(view?.totalTestCount).toBe(2);

    const events: LearningEvent[] = [];
    const evaluator = new FakeCodeEvaluator((req) => ({
      submissionId: req.submissionId,
      verdict: 'wrong_answer',
      compilation: { success: true, compilerOutput: '', compilationTimeMs: 90 },
      summary: { totalTests: 2, passedTests: 1, peakMemoryKb: 2048, totalCpuTimeMs: 12 },
      testResults: [
        { testCaseId: 'tc-1', verdict: 'passed', actualOutput: '1\n', cpuTimeMs: 6, memoryKb: 1024, diff: null },
        { testCaseId: 'tc-2', verdict: 'wrong_answer', actualOutput: 'SECRET', cpuTimeMs: 6, memoryKb: 1024, diff: 'SECRET' },
      ],
      diagnostics: {
        detectedErrorCategory: 'assignment_vs_comparison',
        hintArabic: 'استخدم == بدل =',
      },
    }));

    let seq = 0;
    const submit = new SubmitExerciseAttemptUseCase({
      exercises: repo,
      evaluator,
      recorder: {
        record: async (e) => {
          events.push(e);
        },
      },
      clock: { now: () => NOW },
      ids: { next: (prefix) => `${prefix}-${++seq}` },
    });

    const out = await submit.execute({
      userId: 'u1',
      exerciseId: 'ex-1',
      studentCode: 'if (a = b) cout << 1;',
    });
    expect(out.evaluation.testResults[1]!.actualOutput).toBe('');
    expect(out.evaluation.testResults[1]!.diff).toBeNull();
    expect(events[0]!.payload).toMatchObject({
      kind: 'code',
      verdict: 'wrong_answer',
      errorCategory: 'assignment_vs_comparison',
      conceptId: 'con1',
    });

    // Simulate a second failure with same error -> LearningAgent decision must name error category
    await submit.execute({
      userId: 'u1',
      exerciseId: 'ex-1',
      studentCode: 'if (a = b) cout << 1;',
    });
    const decision = decideNextStep(makePath(), events, NOW);
    expect(decision?.action).toBe('review_lesson');
    expect(decision?.reason).toContain('تكرار');
    expect(decision?.reason).toContain('خلط علامة الإسناد (=) بالمقارنة (==)');
  });

  it('requires admin to create or approve exercises and defaults new exercises to draft', async () => {
    const repo = new FakeExerciseRepo();
    const policy = AdminPolicy.fromList('admin@qalam.app');
    const deps = { exercises: repo, policy, ids: { next: () => 'ex-new' } };

    const saveUc = new SaveExerciseUseCase(deps);
    await expect(
      saveUc.execute({
        actor: USER,
        pathId: 'p1',
        lessonId: 'l1',
        conceptId: 'con1',
        title: 't',
        prompt: 'p',
        language: 'python',
        starterCode: '',
        testCases: [{ id: '1', input: '', expectedOutput: '1', isHidden: false }],
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    const created = await saveUc.execute({
      actor: ADMIN,
      pathId: 'p1',
      lessonId: 'l1',
      conceptId: 'con1',
      title: 'مجموع عددين',
      prompt: 'اطبع المجموع',
      language: 'python',
      starterCode: '',
      testCases: [{ id: '1', input: '1 2\n', expectedOutput: '3\n', isHidden: false }],
    });
    expect(created.status).toBe('draft');

    const approved = await new SetExerciseStatusUseCase(deps).execute({
      actor: ADMIN,
      exerciseId: created.id,
      approved: true,
    });
    expect(approved.status).toBe('approved');
  });
});
