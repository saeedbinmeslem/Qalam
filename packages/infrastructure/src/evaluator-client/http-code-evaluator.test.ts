import { describe, expect, it, vi } from 'vitest';
import { HttpCodeEvaluator } from './http-code-evaluator.js';

describe('HttpCodeEvaluator (PRD-15)', () => {
  it('sends contract v1.1.0 request with allow_network=false and Bearer token, and maps response', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          submission_id: 'sub-1',
          verdict: 'accepted',
          compilation: { success: true, compiler_output: '', compilation_time_ms: 40 },
          summary: { total_tests: 1, passed_tests: 1, peak_memory_kb: 2048, total_cpu_time_ms: 8 },
          test_results: [
            { test_case_id: 'tc-1', verdict: 'passed', actual_output: '15\n', cpu_time_ms: 8, memory_kb: 2048, diff: null },
          ],
          diagnostics: { detected_error_category: null, hint_arabic: null },
        }),
        { status: 200 },
      ),
    );

    const client = new HttpCodeEvaluator({
      baseUrl: 'http://localhost:8080/',
      token: 'eval-secret',
      fetchFn,
    });
    expect(client.configured).toBe(true);

    const res = await client.evaluate({
      submissionId: 'sub-1',
      exerciseId: 'ex-py-1',
      language: 'python',
      studentCode: 'print(15)',
      testCases: [{ id: 'tc-1', input: '', expectedOutput: '15\n', isHidden: false }],
    });

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('http://localhost:8080/evaluate');
    expect(init.headers.Authorization).toBe('Bearer eval-secret');
    const sent = JSON.parse(init.body);
    expect(sent.language).toBe('python');
    expect(sent.limits.allow_network).toBe(false);
    expect(res.verdict).toBe('accepted');
    expect(res.summary.passedTests).toBe(1);
  });

  it('reports configured=false when EVALUATOR_URL is empty', async () => {
    const client = new HttpCodeEvaluator({ baseUrl: '' });
    expect(client.configured).toBe(false);
    await expect(
      client.evaluate({ submissionId: 's', exerciseId: 'e', language: 'cpp', studentCode: 'int main(){}', testCases: [] }),
    ).rejects.toThrow(/EVALUATOR_URL/);
  });
});
