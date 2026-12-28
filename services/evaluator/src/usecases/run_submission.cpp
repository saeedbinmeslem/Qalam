#include "run_submission.hpp"

#include <algorithm>
#include <sstream>
#include "classify_diagnostics.hpp"

namespace qalam::evaluator::usecases {
namespace {

constexpr std::size_t kMaxCodeBytes = 65536;

std::string normalize_output(const std::string& raw) {
  std::string out;
  out.reserve(raw.size());
  for (std::size_t i = 0; i < raw.size(); ++i) {
    if (raw[i] == '\r') continue;
    out.push_back(raw[i]);
  }
  while (!out.empty() && (out.back() == '\n' || out.back() == ' ' || out.back() == '\t')) {
    out.pop_back();
  }
  return out;
}

std::string truncate_output(const std::string& s, std::size_t max_bytes) {
  if (s.size() <= max_bytes) return s;
  return s.substr(0, max_bytes);
}

} // namespace

RunSubmission::RunSubmission(ports::ISandbox& sandbox) : sandbox_(sandbox) {}

domain::EvaluationResponse RunSubmission::execute(const domain::Submission& submission) {
  domain::EvaluationResponse response;
  response.submission_id = submission.submission_id;

  // Hard security invariant: never run untrusted code with network access
  if (submission.limits.allow_network) {
    response.verdict = domain::Verdict::InternalError;
    response.compilation.success = false;
    response.compilation.compiler_output = "Security policy violation: allow_network must be false.";
    return response;
  }

  if (submission.student_code.size() > kMaxCodeBytes) {
    response.verdict = domain::Verdict::CompileError;
    response.compilation.success = false;
    response.compilation.compiler_output = "Code exceeds maximum allowed size (64KB).";
    response.diagnostics = {"syntax_error", "حجم الكود تجاوز الحد المسموح به (64 كيلوبايت)."};
    return response;
  }

  if (submission.test_cases.empty()) {
    response.verdict = domain::Verdict::InternalError;
    response.compilation.success = false;
    response.compilation.compiler_output = "No test cases provided.";
    return response;
  }

  const std::string workspace = sandbox_.prepare_workspace(submission);
  try {
    response.compilation = sandbox_.compile_or_check(submission, workspace);
    if (!response.compilation.success) {
      response.verdict = domain::Verdict::CompileError;
      response.summary.total_tests = static_cast<int>(submission.test_cases.size());
      response.summary.passed_tests = 0;
      response.diagnostics = classify_diagnostics(
          submission.language, response.verdict, submission.student_code, response.compilation.compiler_output);
      sandbox_.cleanup_workspace(workspace);
      return response;
    }

    int passed = 0;
    int peak_mem = 0;
    int total_cpu = 0;
    domain::Verdict overall = domain::Verdict::Accepted;
    std::string first_error_stderr;

    for (const auto& tc : submission.test_cases) {
      ports::SandboxRunRequest req;
      req.language = submission.language;
      req.working_dir = workspace;
      req.executable_or_file = submission.language == domain::Language::Cpp ? "solution" : "solution.py";
      req.stdin_data = tc.input;
      req.limits = submission.limits;

      const auto run = sandbox_.run_test(req);
      peak_mem = std::max(peak_mem, run.memory_kb);
      total_cpu += run.cpu_time_ms;

      domain::TestResult tr;
      tr.test_case_id = tc.id;
      tr.cpu_time_ms = run.cpu_time_ms;
      tr.memory_kb = run.memory_kb;
      tr.actual_output = tc.is_hidden ? "" : truncate_output(run.stdout_data, submission.limits.max_output_bytes);

      if (run.timed_out) {
        tr.verdict = "time_limit_exceeded";
        if (overall == domain::Verdict::Accepted) overall = domain::Verdict::TimeLimitExceeded;
        if (first_error_stderr.empty()) first_error_stderr = run.stderr_data;
      } else if (run.memory_exceeded) {
        tr.verdict = "memory_limit_exceeded";
        if (overall == domain::Verdict::Accepted) overall = domain::Verdict::MemoryLimitExceeded;
        if (first_error_stderr.empty()) first_error_stderr = run.stderr_data;
      } else if (run.exit_code != 0) {
        tr.verdict = "runtime_error";
        if (overall == domain::Verdict::Accepted) overall = domain::Verdict::RuntimeError;
        if (first_error_stderr.empty()) first_error_stderr = run.stderr_data;
      } else if (normalize_output(run.stdout_data) == normalize_output(tc.expected_output)) {
        tr.verdict = "passed";
        ++passed;
      } else {
        tr.verdict = "wrong_answer";
        if (overall == domain::Verdict::Accepted) overall = domain::Verdict::WrongAnswer;
        if (!tc.is_hidden) {
          std::ostringstream diff;
          diff << "expected: " << normalize_output(tc.expected_output)
               << " | actual: " << normalize_output(run.stdout_data);
          tr.diff = diff.str();
        }
      }
      response.test_results.push_back(std::move(tr));
    }

    response.verdict = overall;
    response.summary.total_tests = static_cast<int>(submission.test_cases.size());
    response.summary.passed_tests = passed;
    response.summary.peak_memory_kb = peak_mem;
    response.summary.total_cpu_time_ms = total_cpu;
    response.diagnostics = classify_diagnostics(
        submission.language, overall, submission.student_code, first_error_stderr);
  } catch (...) {
    response.verdict = domain::Verdict::InternalError;
    response.compilation.success = false;
    response.compilation.compiler_output = "Internal evaluator exception.";
  }

  sandbox_.cleanup_workspace(workspace);
  return response;
}

} // namespace qalam::evaluator::usecases
