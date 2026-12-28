/**
 * @file code-evaluator.port.ts
 * @description منفذ الاتصال بخدمة التقييم المعزولة `services/evaluator` (عقد evaluator-contract.md v1.1.0).
 * لا يُنفَّذ كود الطالب داخل Next.js أبدًا؛ يتم التنفيذ في المحرّك المعزول خلف هذا المنفذ.
 */

import type { ExerciseLanguage, ExerciseTestCase, ExerciseVerdict } from '@qalam/domain';

export interface EvaluateCodeRequest {
  submissionId: string;
  exerciseId: string;
  language: ExerciseLanguage;
  languageVersion?: string;
  studentCode: string;
  testCases: readonly ExerciseTestCase[];
  limits?: {
    maxCpuTimeMs?: number;
    maxWallTimeMs?: number;
    maxMemoryMb?: number;
    maxOutputBytes?: number;
  };
}

export interface EvaluatedTestResult {
  testCaseId: string;
  verdict: 'passed' | 'wrong_answer' | 'time_limit_exceeded' | 'memory_limit_exceeded' | 'runtime_error';
  actualOutput: string;
  cpuTimeMs: number;
  memoryKb: number;
  diff: string | null;
}

export interface EvaluateCodeResponse {
  submissionId: string;
  verdict: ExerciseVerdict;
  compilation: {
    success: boolean;
    compilerOutput: string;
    compilationTimeMs: number;
  };
  summary: {
    totalTests: number;
    passedTests: number;
    peakMemoryKb: number;
    totalCpuTimeMs: number;
  };
  testResults: EvaluatedTestResult[];
  diagnostics: {
    detectedErrorCategory: string | null;
    hintArabic: string | null;
  };
}

export interface CodeEvaluatorPort {
  /** هل خدمة التقييم المعزولة مفعّلة ومهيّأة بـ EVALUATOR_URL؟ */
  readonly configured: boolean;
  evaluate(request: EvaluateCodeRequest): Promise<EvaluateCodeResponse>;
}

/** تنفيذ وهمي للاختبارات والتطوير بدون تشغيل Docker */
export class FakeCodeEvaluator implements CodeEvaluatorPort {
  readonly configured = true;
  readonly requests: EvaluateCodeRequest[] = [];

  constructor(
    private readonly handler: (req: EvaluateCodeRequest) => EvaluateCodeResponse = (req) => ({
      submissionId: req.submissionId,
      verdict: 'accepted',
      compilation: { success: true, compilerOutput: '', compilationTimeMs: 50 },
      summary: {
        totalTests: req.testCases.length,
        passedTests: req.testCases.length,
        peakMemoryKb: 2048,
        totalCpuTimeMs: 15,
      },
      testResults: req.testCases.map((tc) => ({
        testCaseId: tc.id,
        verdict: 'passed',
        actualOutput: tc.isHidden ? '' : tc.expectedOutput,
        cpuTimeMs: 5,
        memoryKb: 1024,
        diff: null,
      })),
      diagnostics: { detectedErrorCategory: null, hintArabic: null },
    }),
  ) {}

  async evaluate(request: EvaluateCodeRequest): Promise<EvaluateCodeResponse> {
    this.requests.push(request);
    return this.handler(request);
  }
}
