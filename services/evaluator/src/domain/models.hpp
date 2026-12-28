#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <vector>

namespace qalam::evaluator::domain {

enum class Language {
  Cpp,
  Python,
};

enum class Verdict {
  Accepted,
  WrongAnswer,
  CompileError,
  TimeLimitExceeded,
  MemoryLimitExceeded,
  RuntimeError,
  InternalError,
};

struct TestCase {
  std::string id;
  std::string input;
  std::string expected_output;
  bool is_hidden = false;
};

struct Limits {
  int max_cpu_time_ms = 2000;
  int max_wall_time_ms = 4000;
  int max_memory_mb = 128;
  std::size_t max_output_bytes = 65536;
  bool allow_network = false;
};

struct Submission {
  std::string submission_id;
  std::string exercise_id;
  Language language = Language::Python;
  std::string language_version;
  std::string student_code;
  std::vector<TestCase> test_cases;
  Limits limits;
};

struct CompilationResult {
  bool success = true;
  std::string compiler_output;
  int compilation_time_ms = 0;
};

struct TestResult {
  std::string test_case_id;
  std::string verdict; // "passed" | "wrong_answer" | "time_limit_exceeded" | "memory_limit_exceeded" | "runtime_error"
  std::string actual_output;
  int cpu_time_ms = 0;
  int memory_kb = 0;
  std::optional<std::string> diff;
};

struct Summary {
  int total_tests = 0;
  int passed_tests = 0;
  int peak_memory_kb = 0;
  int total_cpu_time_ms = 0;
};

struct Diagnostics {
  std::optional<std::string> detected_error_category;
  std::optional<std::string> hint_arabic;
};

struct EvaluationResponse {
  std::string submission_id;
  Verdict verdict = Verdict::Accepted;
  CompilationResult compilation;
  Summary summary;
  std::vector<TestResult> test_results;
  Diagnostics diagnostics;
};

inline std::string to_string(Verdict verdict) {
  switch (verdict) {
    case Verdict::Accepted: return "accepted";
    case Verdict::WrongAnswer: return "wrong_answer";
    case Verdict::CompileError: return "compile_error";
    case Verdict::TimeLimitExceeded: return "time_limit_exceeded";
    case Verdict::MemoryLimitExceeded: return "memory_limit_exceeded";
    case Verdict::RuntimeError: return "runtime_error";
    case Verdict::InternalError: return "internal_error";
  }
  return "internal_error";
}

inline std::optional<Language> parse_language(const std::string& raw) {
  if (raw == "cpp" || raw == "c++") return Language::Cpp;
  if (raw == "python" || raw == "py") return Language::Python;
  return std::nullopt;
}

inline std::string to_string(Language lang) {
  return lang == Language::Cpp ? "cpp" : "python";
}

} // namespace qalam::evaluator::domain
