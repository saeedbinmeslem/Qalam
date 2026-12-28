/**
 * @file http-code-evaluator.ts
 * @description محوّل HTTP لخدمة التقييم المعزولة `services/evaluator` خلف `CodeEvaluatorPort`.
 * يلتزم بعقد docs/evaluator-contract.md v1.1.0 ويمنع تنفيذ أي كود للطالب داخل خادم Next.js.
 */

import type {
  CodeEvaluatorPort,
  EvaluateCodeRequest,
  EvaluateCodeResponse,
} from '@qalam/application';
import { EXERCISE_VERDICTS, type ExerciseVerdict } from '@qalam/domain';

export interface HttpCodeEvaluatorConfig {
  baseUrl?: string;
  token?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export class HttpCodeEvaluator implements CodeEvaluatorPort {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(config: HttpCodeEvaluatorConfig = {}) {
    this.baseUrl = (config.baseUrl ?? '').trim().replace(/\/+$/, '');
    this.token = (config.token ?? '').trim();
    this.timeoutMs = config.timeoutMs ?? 15_000;
    this.fetchFn = config.fetchFn ?? fetch;
  }

  get configured(): boolean {
    return this.baseUrl.length > 0;
  }

  async evaluate(request: EvaluateCodeRequest): Promise<EvaluateCodeResponse> {
    if (!this.configured) {
      throw new Error('محرّك التقييم غير مهيّأ (EVALUATOR_URL غير مضبوط).');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json; charset=utf-8',
        Accept: 'application/json',
      };
      if (this.token) {
        headers['Authorization'] = `Bearer ${this.token}`;
      }

      const response = await this.fetchFn(`${this.baseUrl}/evaluate`, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          submission_id: request.submissionId,
          exercise_id: request.exerciseId,
          language: request.language,
          language_version:
            request.languageVersion ?? (request.language === 'cpp' ? 'c++20' : '3.12'),
          student_code: request.studentCode,
          test_cases: request.testCases.map((tc) => ({
            id: tc.id,
            input: tc.input,
            expected_output: tc.expectedOutput,
            is_hidden: tc.isHidden,
          })),
          limits: {
            max_cpu_time_ms: request.limits?.maxCpuTimeMs ?? 2000,
            max_wall_time_ms: request.limits?.maxWallTimeMs ?? 4000,
            max_memory_mb: request.limits?.maxMemoryMb ?? 128,
            max_output_bytes: request.limits?.maxOutputBytes ?? 65536,
            allow_network: false,
          },
        }),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`فشل محرّك التقييم (${response.status}): ${text.slice(0, 200)}`);
      }

      const raw = (await response.json()) as {
        submission_id: string;
        verdict: string;
        compilation?: { success?: boolean; compiler_output?: string; compilation_time_ms?: number };
        summary?: {
          total_tests?: number;
          passed_tests?: number;
          peak_memory_kb?: number;
          total_cpu_time_ms?: number;
        };
        test_results?: Array<{
          test_case_id: string;
          verdict: string;
          actual_output?: string;
          cpu_time_ms?: number;
          memory_kb?: number;
          diff?: string | null;
        }>;
        diagnostics?: {
          detected_error_category?: string | null;
          hint_arabic?: string | null;
        };
      };

      const verdict: ExerciseVerdict = (EXERCISE_VERDICTS as readonly string[]).includes(raw.verdict)
        ? (raw.verdict as ExerciseVerdict)
        : 'internal_error';

      return {
        submissionId: raw.submission_id ?? request.submissionId,
        verdict,
        compilation: {
          success: raw.compilation?.success === true,
          compilerOutput: raw.compilation?.compiler_output ?? '',
          compilationTimeMs: raw.compilation?.compilation_time_ms ?? 0,
        },
        summary: {
          totalTests: raw.summary?.total_tests ?? request.testCases.length,
          passedTests: raw.summary?.passed_tests ?? 0,
          peakMemoryKb: raw.summary?.peak_memory_kb ?? 0,
          totalCpuTimeMs: raw.summary?.total_cpu_time_ms ?? 0,
        },
        testResults: (raw.test_results ?? []).map((tr) => ({
          testCaseId: tr.test_case_id,
          verdict: tr.verdict as EvaluateCodeResponse['testResults'][number]['verdict'],
          actualOutput: tr.actual_output ?? '',
          cpuTimeMs: tr.cpu_time_ms ?? 0,
          memoryKb: tr.memory_kb ?? 0,
          diff: tr.diff ?? null,
        })),
        diagnostics: {
          detectedErrorCategory: raw.diagnostics?.detected_error_category ?? null,
          hintArabic: raw.diagnostics?.hint_arabic ?? null,
        },
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
