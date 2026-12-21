/**
 * @file learner-quiz.usecases.ts
 * @description الاختبار القصير للمتعلم: الأسئلة المعتمدة فقط، والتصحيح في الخادم (الواجهة لا ترى
 * الإجابة الصحيحة قبل الإرسال)، وحفظ المحاولة بمعرّف `attemptId` داخل حدث `attempt_submitted`
 * (مع الإجابات والأسئلة الخاطئة) حتى لا تُمرَّر الإجابات في الرابط.
 */

import { LearningEvent, QUIZ_PASS_PERCENT, createLessonId, gradeQuiz, type QuizQuestion, type QuizResult } from '@qalam/domain';
import type { EventReaderPort } from '../ports/event-reader.port.js';
import type { ClockPort, EventRecorderPort } from '../ports/event-recorder.port.js';
import type { IdGeneratorPort } from '../ports/id-generator.port.js';
import type { QuestionRepositoryPort } from '../ports/question-repository.port.js';

/** السؤال كما يراه المتعلم: بلا الإجابة الصحيحة */
export interface QuizQuestionView {
  id: string;
  prompt: string;
  choices: readonly string[];
}

export interface QuizAttemptSubmission {
  attemptId: string;
  result: QuizResult;
}

export interface QuizAttemptResult {
  attemptId: string;
  occurredAt: Date;
  result: QuizResult;
}

export interface QuizAttemptSummary {
  attemptId: string;
  occurredAt: Date;
  correct: number;
  total: number;
  percent: number;
}

async function approvedQuestions(questions: QuestionRepositoryPort, lessonId: string) {
  return (await questions.findByLesson(createLessonId(lessonId))).filter((q) => q.isApproved);
}

/** استخراج خريطة إجابات صالحة (معرّف سؤال → رقم خيار صحيح غير سالب) من `payload` الحدث */
export function parseSavedAnswers(raw: unknown): Record<string, number> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const answers: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) answers[key] = value;
  }
  return answers;
}

/** استخراج معرّفات الأسئلة بترتيبها وقت المحاولة من `payload` الحدث */
export function parseSavedQuestionIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string');
}

/** الاحتفاظ بالإجابات المرتبطة بالأسئلة المعروضة فقط وبقيم صحيحة غير سالبة */
export function sanitizeSubmittedAnswers(answers: Record<string, number>, questionIds: readonly string[]): Record<string, number> {
  const allowed = new Set(questionIds);
  const clean: Record<string, number> = {};
  for (const [id, index] of Object.entries(answers)) {
    if (allowed.has(id) && typeof index === 'number' && Number.isInteger(index) && index >= 0) {
      clean[id] = index;
    }
  }
  return clean;
}

/** إعادة ترتيب الأسئلة وفق القائمة المحفوظة وقت المحاولة إن توفّرت */
export function orderQuestionsBySavedIds<T extends { id: string }>(questions: readonly T[], savedIds: readonly string[]): T[] {
  if (savedIds.length === 0) return [...questions];
  const byId = new Map(questions.map((q) => [q.id as string, q]));
  return savedIds.map((id) => byId.get(id)).filter((q): q is T => q !== undefined);
}

export class GetLessonQuizUseCase {
  constructor(private readonly questions: QuestionRepositoryPort) {}

  async execute(request: { lessonId: string }): Promise<QuizQuestionView[]> {
    return (await approvedQuestions(this.questions, request.lessonId)).map((q) => ({
      id: q.id,
      prompt: q.prompt,
      choices: q.choices,
    }));
  }
}

/** جلب نتيجة محاولة محفوظة للمتعلم نفسه وللدرس نفسه، وإعادة تصحيحها من الإجابات المخزّنة في الخادم */
export class GetQuizAttemptResultUseCase {
  constructor(
    private readonly questions: QuestionRepositoryPort,
    private readonly events: EventReaderPort,
  ) {}

  async execute(request: {
    userId: string;
    lessonId: string;
    attemptId: string;
  }): Promise<QuizAttemptResult | null> {
    if (!request.attemptId) return null;
    const events = await this.events.listByUser(request.userId, ['attempt_submitted']);
    const match = events.find(
      (e) =>
        e.userId === request.userId &&
        e.payload['kind'] === 'quiz' &&
        e.payload['lessonId'] === request.lessonId &&
        e.payload['attemptId'] === request.attemptId,
    );
    if (!match) return null;

    const savedAnswers = parseSavedAnswers(match.payload['answers']);
    if (!savedAnswers) return null;

    const approved = await approvedQuestions(this.questions, request.lessonId);
    const savedIds = parseSavedQuestionIds(match.payload['questionIds']);
    const ordered: QuizQuestion[] = orderQuestionsBySavedIds(approved, savedIds);
    if (ordered.length === 0) return null;

    return {
      attemptId: request.attemptId,
      occurredAt: match.occurredAt,
      result: gradeQuiz(ordered, new Map(Object.entries(savedAnswers))),
    };
  }
}

/** سجل محاولات المتعلم المحفوظة لدرس معين، الأحدث أولًا */
export class ListLessonQuizAttemptsUseCase {
  constructor(private readonly events: EventReaderPort) {}

  async execute(request: { userId: string; lessonId: string }): Promise<QuizAttemptSummary[]> {
    const events = await this.events.listByUser(request.userId, ['attempt_submitted']);
    return events
      .filter(
        (e) =>
          e.userId === request.userId &&
          e.payload['kind'] === 'quiz' &&
          e.payload['lessonId'] === request.lessonId &&
          typeof e.payload['attemptId'] === 'string' &&
          typeof e.payload['correct'] === 'number' &&
          typeof e.payload['total'] === 'number' &&
          typeof e.payload['percent'] === 'number',
      )
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())
      .map((e) => ({
        attemptId: e.payload['attemptId'] as string,
        occurredAt: e.occurredAt,
        correct: e.payload['correct'] as number,
        total: e.payload['total'] as number,
        percent: e.payload['percent'] as number,
      }));
  }
}

export class SubmitQuizUseCase {
  constructor(
    private readonly questions: QuestionRepositoryPort,
    private readonly recorder: EventRecorderPort,
    private readonly clock: ClockPort,
    private readonly events: EventReaderPort,
    private readonly ids: IdGeneratorPort,
  ) {}

  async execute(request: {
    userId: string;
    pathId: string;
    lessonId: string;
    answers: Record<string, number>;
  }): Promise<QuizAttemptSubmission> {
    const approved = await approvedQuestions(this.questions, request.lessonId);
    if (approved.length === 0) throw new Error('لا يوجد اختبار معتمد لهذا الدرس');

    const now = this.clock.now();
    const attemptId = this.ids.next('att');
    const questionIds = approved.map((q) => q.id as string);
    const answers = sanitizeSubmittedAnswers(request.answers, questionIds);
    const result = gradeQuiz(approved, new Map(Object.entries(answers)));
    const wrongQuestionIds = result.results.filter((r) => !r.isCorrect).map((r) => r.questionId);

    await this.recorder.record(
      new LearningEvent({
        userId: request.userId,
        type: 'attempt_submitted',
        payload: {
          kind: 'quiz',
          attemptId,
          pathId: request.pathId,
          lessonId: request.lessonId,
          questionIds,
          answers,
          wrongQuestionIds,
          correct: result.correct,
          total: result.total,
          percent: result.percent,
          weakConceptIds: result.weakConceptIds,
        },
        occurredAt: now,
      }),
    );

    // عند الاجتياز يُسجَّل إكمال الدرس تلقائيًا مرة واحدة دون تكرار
    if (result.percent >= QUIZ_PASS_PERCENT) {
      const completedEvents = await this.events.listByUser(request.userId, ['lesson_completed']);
      const alreadyCompleted = completedEvents.some((e) => e.payload['lessonId'] === request.lessonId);
      if (!alreadyCompleted) {
        await this.recorder.record(
          new LearningEvent({
            userId: request.userId,
            type: 'lesson_completed',
            payload: { pathId: request.pathId, lessonId: request.lessonId, source: 'quiz_pass', attemptId },
            occurredAt: now,
          }),
        );
      }
    }

    return { attemptId, result };
  }
}

export type CompleteLessonResult =
  | { completed: true; alreadyCompleted: boolean }
  | { completed: false; reason: 'quiz_required' };

/**
 * إكمال الدرس يدويًا: مسموح فقط إن لم يكن للدرس اختبار معتمد، أو كان المتعلم قد اجتاز آخر محاولة،
 * أو كان الدرس مكتملًا سابقًا (توافق مع الأحداث القديمة). يمنع تكرار `lesson_completed`.
 */
export class CompleteLessonUseCase {
  constructor(
    private readonly questions: QuestionRepositoryPort,
    private readonly events: EventReaderPort,
    private readonly recorder: EventRecorderPort,
    private readonly clock: ClockPort,
  ) {}

  async execute(request: { userId: string; pathId: string; lessonId: string }): Promise<CompleteLessonResult> {
    const [approved, userEvents] = await Promise.all([
      approvedQuestions(this.questions, request.lessonId),
      this.events.listByUser(request.userId, ['lesson_completed', 'attempt_submitted']),
    ]);

    const alreadyCompleted = userEvents.some(
      (e) => e.type === 'lesson_completed' && e.payload['lessonId'] === request.lessonId,
    );
    if (alreadyCompleted) return { completed: true, alreadyCompleted: true };

    if (approved.length > 0) {
      const latestQuiz = userEvents
        .filter(
          (e) =>
            e.type === 'attempt_submitted' &&
            e.payload['kind'] === 'quiz' &&
            e.payload['lessonId'] === request.lessonId &&
            typeof e.payload['percent'] === 'number',
        )
        .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime())
        .at(-1);
      const passed = latestQuiz !== undefined && (latestQuiz.payload['percent'] as number) >= QUIZ_PASS_PERCENT;
      if (!passed) return { completed: false, reason: 'quiz_required' };
    }

    await this.recorder.record(
      new LearningEvent({
        userId: request.userId,
        type: 'lesson_completed',
        payload: { pathId: request.pathId, lessonId: request.lessonId },
        occurredAt: this.clock.now(),
      }),
    );
    return { completed: true, alreadyCompleted: false };
  }
}
