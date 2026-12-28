#pragma once

#include <string>
#include "../ports/sandbox.hpp"

namespace qalam::evaluator::adapters {

/**
 * Docker-based sandbox adapter implementing strict isolation rules from CLAUDE.md & evaluator-contract.md:
 * - --network=none (zero network)
 * - --user 65534:65534 (unprivileged nobody)
 * - --read-only rootfs with bounded --tmpfs /tmp
 * - --pids-limit=1 at runtime (prevents fork bombs)
 * - --memory & --memory-swap caps + timeout --signal=KILL
 * Never writes a custom sandbox from scratch.
 */
class DockerSandbox : public ports::ISandbox {
 public:
  DockerSandbox(std::string cpp_image, std::string python_image);

  std::string prepare_workspace(const domain::Submission& submission) override;
  void cleanup_workspace(const std::string& workspace_dir) override;
  domain::CompilationResult compile_or_check(const domain::Submission& submission, const std::string& workspace_dir) override;
  ports::SandboxRunResult run_test(const ports::SandboxRunRequest& request) override;

 private:
  std::string cpp_image_;
  std::string python_image_;
};

} // namespace qalam::evaluator::adapters
