#include <cassert>
#include <iostream>
#include <map>
#include <string>

#include "domain/json_codec.hpp"
#include "domain/models.hpp"
#include "ports/sandbox.hpp"
#include "usecases/classify_diagnostics.hpp"
#include "usecases/run_submission.hpp"

using namespace qalam::evaluator;

namespace {

class FakeSandbox : public ports::ISandbox {
 public:
  domain::CompilationResult compile_result;
  std::map<std::string, ports::SandboxRunResult> results_by_input;
  int cleaned = 0;

  std::string prepare_workspace(const domain::Submission&) override { return "/tmp/fake-ws"; }
  void cleanup_workspace(const std::string&) override { ++cleaned; }
  domain::CompilationResult compile_or_check(const domain::Submission&, const std::string&) override {
    return compile_result;
  }
  ports::SandboxRunResult run_test(const ports::SandboxRunRequest& req) override {
    auto it = results_by_input.find(req.stdin_data);
    if (it != results_by_input.end()) return it->second;
    ports::SandboxRunResult r;
    r.exit_code = 0;
    r.stdout_data = "";
    return r;
  }
};

void test_json_roundtrip_and_languages() {
  const std::string req = R"({
    "submission_id": "sub-1",
    "exercise_id": "ex-py-1",
    "language": "python",
    "student_code": "print(\"hello\")\n",
    "test_cases": [{"id":"tc-1","input":"5\n","expected_output":"5\n","is_hidden":false}],
    "limits": {"max_cpu_time_ms":1000,"max_wall_time_ms":2000,"max_memory_mb":64,"allow_network":false}
  })";
  auto sub = domain::parse_submission_json(req);
  assert(sub.submission_id == "sub-1");
  assert(sub.language == domain::Language::Python);
  assert(sub.student_code == "print(\"hello\")\n");
  assert(sub.test_cases.size() == 1);
  assert(!sub.limits.allow_network);

  auto cpp = domain::parse_submission_json(
      R"({"submission_id":"s2","exercise_id":"ex-cpp-1","language":"cpp","student_code":"int main(){}","test_cases":[]})");
  assert(cpp.language == domain::Language::Cpp);
  assert(cpp.language_version == "c++20");

  bool rejected = false;
  try {
    (void)domain::parse_submission_json(
        R"({"submission_id":"s3","exercise_id":"e","language":"ruby","student_code":"","test_cases":[]})");
  } catch (...) {
    rejected = true;
  }
  assert(rejected);
}

void test_rejects_network_enabled() {
  FakeSandbox sandbox;
  usecases::RunSubmission runner(sandbox);
  domain::Submission sub;
  sub.submission_id = "sub-net";
  sub.language = domain::Language::Python;
  sub.student_code = "print(1)";
  sub.test_cases.push_back({"tc-1", "", "1\n", false});
  sub.limits.allow_network = true;

  auto resp = runner.execute(sub);
  assert(resp.verdict == domain::Verdict::InternalError);
  assert(sandbox.cleaned == 0);
}

void test_python_accepted_and_hidden_test_redaction() {
  FakeSandbox sandbox;
  sandbox.compile_result.success = true;
  sandbox.results_by_input["2 3\n"] = {false, false, 0, "5\n", "", 12, 1024};
  sandbox.results_by_input["10 20\n"] = {false, false, 0, "30\n", "", 15, 1024};

  usecases::RunSubmission runner(sandbox);
  domain::Submission sub;
  sub.submission_id = "sub-py-ok";
  sub.language = domain::Language::Python;
  sub.student_code = "a,b=map(int,input().split());print(a+b)";
  sub.test_cases.push_back({"tc-1", "2 3\n", "5\n", false});
  sub.test_cases.push_back({"tc-2", "10 20\n", "30\n", true});

  auto resp = runner.execute(sub);
  assert(resp.verdict == domain::Verdict::Accepted);
  assert(resp.summary.passed_tests == 2);
  assert(resp.test_results[0].actual_output == "5\n");
  assert(resp.test_results[1].actual_output.empty()); // hidden test redacted
  assert(!resp.diagnostics.detected_error_category.has_value());
  assert(sandbox.cleaned == 1);

  std::string json = domain::serialize_response_json(resp);
  assert(json.find("\"verdict\":\"accepted\"") != std::string::npos);
}

void test_diagnostics_python_and_cpp() {
  auto d_indent = usecases::classify_diagnostics(
      domain::Language::Python, domain::Verdict::CompileError, "if True:\nprint(1)", "IndentationError: expected an indented block");
  assert(d_indent.detected_error_category == "indentation_error");

  auto d_div = usecases::classify_diagnostics(
      domain::Language::Python, domain::Verdict::RuntimeError, "print(1/0)", "ZeroDivisionError: division by zero");
  assert(d_div.detected_error_category == "division_by_zero");

  auto d_idx = usecases::classify_diagnostics(
      domain::Language::Python, domain::Verdict::RuntimeError, "a=[1];print(a[5])", "IndexError: list index out of range");
  assert(d_idx.detected_error_category == "off_by_one");

  auto d_assign = usecases::classify_diagnostics(
      domain::Language::Cpp, domain::Verdict::WrongAnswer, "if (x = 5) return 0;", "");
  assert(d_assign.detected_error_category == "assignment_vs_comparison");

  auto d_seg = usecases::classify_diagnostics(
      domain::Language::Cpp, domain::Verdict::RuntimeError, "int a[2]; return a[99999];", "Segmentation fault (SIGSEGV)");
  assert(d_seg.detected_error_category == "out_of_bounds");

  auto d_tle = usecases::classify_diagnostics(
      domain::Language::Cpp, domain::Verdict::TimeLimitExceeded, "while(true){}", "");
  assert(d_tle.detected_error_category == "infinite_loop");

  auto d_syntax = usecases::classify_diagnostics(
      domain::Language::Cpp, domain::Verdict::CompileError, "int main(){ return 0 }", "error: expected ';' before '}' token");
  assert(d_syntax.detected_error_category == "syntax_error");
}

void test_cpp_compile_error_and_tle() {
  FakeSandbox sandbox;
  sandbox.compile_result = {false, "solution.cpp:1: error: expected ';' before '}'", 85};
  usecases::RunSubmission runner(sandbox);

  domain::Submission sub;
  sub.submission_id = "sub-cpp-ce";
  sub.language = domain::Language::Cpp;
  sub.student_code = "int main(){ return 0 }";
  sub.test_cases.push_back({"tc-1", "", "0", false});

  auto resp = runner.execute(sub);
  assert(resp.verdict == domain::Verdict::CompileError);
  assert(resp.diagnostics.detected_error_category == "syntax_error");
  assert(sandbox.cleaned == 1);

  sandbox.compile_result = {true, "", 100};
  sandbox.results_by_input[""] = {true, false, 124, "", "", 4000, 1024};
  auto tle_resp = runner.execute(sub);
  assert(tle_resp.verdict == domain::Verdict::TimeLimitExceeded);
  assert(tle_resp.diagnostics.detected_error_category == "infinite_loop");
}

} // namespace

int main() {
  test_json_roundtrip_and_languages();
  test_rejects_network_enabled();
  test_python_accepted_and_hidden_test_redaction();
  test_diagnostics_python_and_cpp();
  test_cpp_compile_error_and_tle();
  std::cout << "All evaluator C++ unit tests passed!\n";
  return 0;
}
