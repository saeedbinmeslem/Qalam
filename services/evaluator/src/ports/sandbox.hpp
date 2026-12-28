#pragma once

#include <string>
#include "../domain/models.hpp"

namespace qalam::evaluator::ports {

struct SandboxRunRequest {
  domain::Language language = domain::Language::Python;
  std::string working_dir;
  std::string executable_or_file;
  std::string stdin_data;
  domain::Limits limits;
};

struct SandboxRunResult {
  bool timed_out = false;
  bool memory_exceeded = false;
  int exit_code = 0;
  std::string stdout_data;
  std::string stderr_data;
  int cpu_time_ms = 0;
  int memory_kb = 0;
};

class ISandbox {
 public:
  virtual ~ISandbox() = default;
  virtual std::string prepare_workspace(const domain::Submission& submission) = 0;
  virtual void cleanup_workspace(const std::string& workspace_dir) = 0;
  virtual domain::CompilationResult compile_or_check(const domain::Submission& submission, const std::string& workspace_dir) = 0;
  virtual SandboxRunResult run_test(const SandboxRunRequest& request) = 0;
};

} // namespace qalam::evaluator::ports
