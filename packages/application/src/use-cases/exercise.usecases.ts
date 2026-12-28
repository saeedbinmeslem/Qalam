/**
 * @file exercise.usecases.ts
 * @description حالات استخدام التمارين العملية البرمجية (PRD-15 — Python وC++):
 *  - للمتعلم: عرض التمارين المعتمدة (مع إخفاء الاختبارات المخفية)، وتسليم الحل للمحرّك المعزول،
 *    وتسجيل حدث `attempt_submitted` (`kind: 'code'`)، وتشغيل وكيل التعلّم فورًا عند الفشل أو النجاح.
 *  - للمدير: إنشاء/تعديل/اعتماد/حذف التمرين (محمية بـ `requireAdmin`).
 */

import {
  Exercise,
  LearningEvent,
  createConceptId,
  createExerciseId,
  createLessonId,
  createPathId,
  type ExerciseLanguage,
  type ExerciseTestCase,
} from '@qalam/domain';
import type { AgentAdvice, LearningAgent } from '../agent/learning-agent.js';
import type { CodeEvaluatorPort, EvaluateCodeResponse } from '../ports/code-evaluator.port.js';
import type { ClockPort, EventRecorderPort } from '../ports/event-recorder.port.js';
import type { ExerciseRepositoryPort } from '../ports/exercise-repository.port.js';
import type { IdGeneratorPort } from '../ports/id-generator.port.js';
import { requireAdmin, type AdminDeps, type AdminRequest } from './admin/admin-deps.js';

export interface PublicExerciseView {
  id: string;
  pathId: string;
  lessonId: string;
  conceptId: string;
  title: string;
  prompt: string;
  language: ExerciseLanguage;
  starterCode: string;
  publicTestCases: ExerciseTestCase[];
  totalTestCount: number;
}

function toPublicView(exercise: Exercise): PublicExerciseView {
  return {
    id: exercise.id as string,
    pathId: exercise.pathId as string,
    lessonId: exercise.lessonId as string,
    conceptId: exercise.conceptId as string,
    title: exercise.title,
    prompt: exercise.prompt,
    language: exercise.language,
    starterCode: exercise.starterCode,
    publicTestCases: exercise.publicTestCases(),
    totalTestCount: exercise.testCases.length,
  };
}

export class ListExercisesUseCase {
  constructor(private readonly exercises: ExerciseRepositoryPort) {}

  async execute(filter: { language?: ExerciseLanguage; lessonId?: string; includeDrafts?: boolean } = {}): Promise<PublicExerciseView[]> {
    const all = await this.exercises.findAll();
    return all
      .filter((ex) => (filter.includeDrafts ? true : ex.status === 'approved'))
      .filter((ex) => (!filter.language ? true : ex.language === filter.language))
      .filter((ex) => (!filter.lessonId ? true : ex.lessonId === filter.lessonId))
      .map(toPublicView);
  }
}

export class GetExerciseUseCase {
  constructor(private readonly exercises: ExerciseRepositoryPort) {}

  async execute(request: { exerciseId: string }): Promise<PublicExerciseView | null> {
    const exercise = await this.exercises.findById(createExerciseId(request.exerciseId));
    if (!exercise || exercise.status !== 'approved') return null;
    return toPublicView(exercise);
  }
}

export interface SubmitExerciseAttemptResult {
  evaluation: EvaluateCodeResponse;
  advice: AgentAdvice | null;
}

export class SubmitExerciseAttemptUseCase {
  constructor(
    private readonly deps: {
      exercises: ExerciseRepositoryPort;
      evaluator: CodeEvaluatorPort;
      recorder: EventRecorderPort;
      clock: ClockPort;
      ids: IdGeneratorPort;
      agent?: Pick<LearningAgent, 'run'>;
    },
  ) {}

  async execute(request: {
    userId: string;
    exerciseId: string;
    studentCode: string;
  }): Promise<SubmitExerciseAttemptResult> {
    if (!request.studentCode.trim()) {
      throw new Error('اكتب الحل البرمجي قبل التسليم');
    }
    if (request.studentCode.length > 65_536) {
      throw new Error('حجم الكود تجاوز الحد المسموح به (64 كيلوبايت)');
    }
    if (!this.deps.evaluator.configured) {
      throw new Error('محرّك التقييم المعزول غير متاح الآن (لم يُضبط EVALUATOR_URL). لا نُشغّل كود الطالب داخل خادم الويب أبدًا.');
    }

    const exercise = await this.deps.exercises.findById(createExerciseId(request.exerciseId));
    if (!exercise || exercise.status !== 'approved') {
      throw new Error('التمرين غير موجود أو غير معتمد');
    }

    const submissionId = this.deps.ids.next('sub');
    const evaluation = await this.deps.evaluator.evaluate({
      submissionId,
      exerciseId: exercise.id as string,
      language: exercise.language,
      studentCode: request.studentCode,
      testCases: exercise.testCases,
      limits: {
        maxCpuTimeMs: 2000,
        maxWallTimeMs: 4000,
        maxMemoryMb: 128,
        maxOutputBytes: 65536,
      },
    });

    // إخفاء المخرجات المتوقعة/الفعلية للحالات المخفية قبل إرجاعها للواجهة
    const hiddenIds = new Set(exercise.testCases.filter((tc) => tc.isHidden).map((tc) => tc.id));
    const safeEvaluation: EvaluateCodeResponse = {
      ...evaluation,
      testResults: evaluation.testResults.map((tr) =>
        hiddenIds.has(tr.testCaseId) ? { ...tr, actualOutput: '', diff: null } : tr,
      ),
    };

    await this.deps.recorder.record(
      new LearningEvent({
        userId: request.userId,
        type: 'attempt_submitted',
        payload: {
          kind: 'code',
          submissionId,
          exerciseId: exercise.id,
          pathId: exercise.pathId,
          lessonId: exercise.lessonId,
          conceptId: exercise.conceptId,
          language: exercise.language,
          verdict: safeEvaluation.verdict,
          passedTests: safeEvaluation.summary.passedTests,
          totalTests: safeEvaluation.summary.totalTests,
          ...(safeEvaluation.diagnostics.detectedErrorCategory
            ? { errorCategory: safeEvaluation.diagnostics.detectedErrorCategory }
            : {}),
        },
        occurredAt: this.deps.clock.now(),
      }),
    );

    const advice = this.deps.agent
      ? await this.deps.agent.run({ userId: request.userId, pathId: exercise.pathId }).catch(() => null)
      : null;

    return { evaluation: safeEvaluation, advice };
  }
}

// ───── حالات الاستخدام الإدارية للتمارين ─────

export interface AdminExerciseDeps extends Pick<AdminDeps, 'policy' | 'ids'> {
  exercises: ExerciseRepositoryPort;
}

export class AdminListExercisesUseCase {
  constructor(private readonly deps: AdminExerciseDeps) {}

  async execute(request: AdminRequest): Promise<Exercise[]> {
    requireAdmin(this.deps.policy, request.actor);
    return this.deps.exercises.findAll();
  }
}

export class SaveExerciseUseCase {
  constructor(private readonly deps: AdminExerciseDeps) {}

  async execute(
    request: AdminRequest & {
      id?: string;
      pathId: string;
      lessonId: string;
      conceptId: string;
      title: string;
      prompt: string;
      language: ExerciseLanguage;
      starterCode: string;
      testCases: ExerciseTestCase[];
    },
  ): Promise<Exercise> {
    requireAdmin(this.deps.policy, request.actor);
    const id = request.id?.trim() ? createExerciseId(request.id.trim()) : createExerciseId(this.deps.ids.next('ex'));
    const exercise = new Exercise({
      id,
      pathId: createPathId(request.pathId.trim()),
      lessonId: createLessonId(request.lessonId.trim()),
      conceptId: createConceptId(request.conceptId.trim()),
      title: request.title,
      prompt: request.prompt,
      language: request.language,
      starterCode: request.starterCode,
      testCases: request.testCases,
      // أي إنشاء أو تعديل يبقى مسودة إلى أن يعتمده المدير بشريًا
      status: 'draft',
    });
    await this.deps.exercises.save(exercise);
    return exercise;
  }
}

export class SetExerciseStatusUseCase {
  constructor(private readonly deps: Pick<AdminExerciseDeps, 'policy' | 'exercises'>) {}

  async execute(request: AdminRequest & { exerciseId: string; approved: boolean }): Promise<Exercise> {
    requireAdmin(this.deps.policy, request.actor);
    const existing = await this.deps.exercises.findById(createExerciseId(request.exerciseId));
    if (!existing) throw new Error('التمرين غير موجود');
    const updated = existing.withStatus(request.approved ? 'approved' : 'draft');
    await this.deps.exercises.save(updated);
    return updated;
  }
}

export class DeleteExerciseUseCase {
  constructor(private readonly deps: Pick<AdminExerciseDeps, 'policy' | 'exercises'>) {}

  async execute(request: AdminRequest & { exerciseId: string }): Promise<void> {
    requireAdmin(this.deps.policy, request.actor);
    await this.deps.exercises.delete(createExerciseId(request.exerciseId));
  }
}
