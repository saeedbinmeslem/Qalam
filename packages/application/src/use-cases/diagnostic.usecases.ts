/**
 * @file diagnostic.usecases.ts
 * @description الاختبار التشخيصي للمتعلم: أسئلة معتمدة فقط (بلا الإجابات)، تصحيح في الخادم، حفظ
 * المحاولة بمعرّف `attemptId` داخل حدث `diagnostic_completed` مع قرارات التخطي بأسبابها.
 */

import {
  LearningEvent,
  createPathId,
  gradeQuiz,
  planDiagnosticSkips,
  selectDiagnosticQuestions,
  type QuizQuestion,
  type QuizResult,
} from '@qalam/domain';
import type { ConceptRepositoryPort } from '../ports/concept-repository.port.js';
import type { EventReaderPort } from '../ports/event-reader.port.js';
import type { ClockPort, EventRecorderPort } from '../ports/event-recorder.port.js';
import type { IdGeneratorPort } from '../ports/id-generator.port.js';
import type { PathRepositoryPort } from '../ports/path-repository.port.js';
import type { QuestionRepositoryPort } from '../ports/question-repository.port.js';
import {
  orderQuestionsBySavedIds,
  parseSavedAnswers,
  parseSavedQuestionIds,
  sanitizeSubmittedAnswers,
  type QuizQuestionView,
} from './learner-quiz.usecases.js';

export interface DiagnosticDeps {
  paths: PathRepositoryPort;
  questions: QuestionRepositoryPort;
  concepts: ConceptRepositoryPort;
}

export interface DiagnosticOutcome {
  result: QuizResult;
  skippedLessons: Array<{ lessonId: string; title: string; reason: string }>;
  /** الوقت التقديري الموفَّر بالدقائق (مجموع المدد التقديرية للدروس المتخطاة) */
  savedMinutes: number;
}

export interface DiagnosticAttemptOutcome extends DiagnosticOutcome {
  attemptId: string;
  occurredAt: Date;
}

async function prepare(deps: DiagnosticDeps, pathId: string) {
  const path = await deps.paths.findById(createPathId(pathId));
  if (!path) throw new Error('المسار غير موجود');
  const lessons = path.modules.flatMap((m) => m.lessons);
  const approved = (await Promise.all(lessons.map((l) => deps.questions.findByLesson(l.id)))).flat().filter((q) => q.isApproved);
  return { path, approved, questions: selectDiagnosticQuestions(path, approved) };
}

async function evaluate(
  deps: DiagnosticDeps,
  pathId: string,
  answers: Record<string, number>,
  savedQuestionIds: readonly string[] = [],
) {
  const { path, approved, questions } = await prepare(deps, pathId);
  const source: QuizQuestion[] = savedQuestionIds.length > 0 ? orderQuestionsBySavedIds(approved, savedQuestionIds) : questions;
  if (source.length === 0) throw new Error('لا يوجد اختبار تشخيصي لهذا المسار بعد');
  const cleanAnswers = sanitizeSubmittedAnswers(
    answers,
    source.map((q) => q.id as string),
  );
  const result = gradeQuiz(source, new Map(Object.entries(cleanAnswers)));
  const names = new Map((await deps.concepts.findAll()).map((c) => [c.id as string, c.name]));
  return {
    questions: source,
    answers: cleanAnswers,
    result,
    plan: planDiagnosticSkips(path, source, result, names),
  };
}

const toOutcome = (result: QuizResult, plan: ReturnType<typeof planDiagnosticSkips>): DiagnosticOutcome => ({
  result,
  skippedLessons: plan.skips.map((s) => ({ lessonId: s.lesson.id, title: s.lesson.title, reason: s.reason })),
  savedMinutes: plan.savedMinutes,
});

/** أسئلة التشخيصي (مصفوفة فارغة عند غياب أسئلة معتمدة كافية، فلا يُعرض الزر) */
export class GetDiagnosticUseCase {
  constructor(private readonly deps: DiagnosticDeps) {}

  async execute(request: { pathId: string }): Promise<QuizQuestionView[]> {
    const { questions } = await prepare(this.deps, request.pathId);
    return questions.map((q) => ({ id: q.id, prompt: q.prompt, choices: q.choices }));
  }
}

/** جلب نتيجة محاولة تشخيصية محفوظة للمتعلم نفسه وللمسار نفسه */
export class GetDiagnosticAttemptResultUseCase {
  constructor(
    private readonly deps: DiagnosticDeps,
    private readonly events: EventReaderPort,
  ) {}

  async execute(request: {
    userId: string;
    pathId: string;
    attemptId: string;
  }): Promise<DiagnosticAttemptOutcome | null> {
    if (!request.attemptId) return null;
    const events = await this.events.listByUser(request.userId, ['diagnostic_completed']);
    const match = events.find(
      (e) =>
        e.userId === request.userId &&
        e.payload['pathId'] === request.pathId &&
        e.payload['attemptId'] === request.attemptId,
    );
    if (!match) return null;

    const savedAnswers = parseSavedAnswers(match.payload['answers']);
    if (!savedAnswers) return null;

    const savedIds = parseSavedQuestionIds(match.payload['questionIds']);
    try {
      const { result, plan } = await evaluate(this.deps, request.pathId, savedAnswers, savedIds);
      return { attemptId: request.attemptId, occurredAt: match.occurredAt, ...toOutcome(result, plan) };
    } catch {
      return null;
    }
  }
}

export class SubmitDiagnosticUseCase {
  constructor(
    private readonly deps: DiagnosticDeps,
    private readonly recorder: EventRecorderPort,
    private readonly clock: ClockPort,
    private readonly ids: IdGeneratorPort,
  ) {}

  async execute(request: {
    userId: string;
    pathId: string;
    answers: Record<string, number>;
  }): Promise<DiagnosticAttemptOutcome> {
    const { questions, answers, result, plan } = await evaluate(this.deps, request.pathId, request.answers);
    const at = this.clock.now();
    const attemptId = this.ids.next('diag');
    const questionIds = questions.map((q) => q.id as string);
    const wrongQuestionIds = result.results.filter((r) => !r.isCorrect).map((r) => r.questionId);

    await this.recorder.record(
      new LearningEvent({
        userId: request.userId,
        type: 'diagnostic_completed',
        payload: {
          attemptId,
          pathId: request.pathId,
          questionIds,
          answers,
          wrongQuestionIds,
          correct: result.correct,
          total: result.total,
          percent: result.percent,
          masteredConceptIds: plan.masteredConceptIds,
          weakConceptIds: result.weakConceptIds,
        },
        occurredAt: at,
      }),
    );
    for (const skip of plan.skips) {
      await this.recorder.record(
        new LearningEvent({
          userId: request.userId,
          type: 'plan_decision',
          payload: { decision: 'skip_lesson', pathId: request.pathId, lessonId: skip.lesson.id, reason: skip.reason, attemptId },
          occurredAt: at,
        }),
      );
    }
    return { attemptId, occurredAt: at, ...toOutcome(result, plan) };
  }
}
