#pragma once

#include <string>
#include "../usecases/run_submission.hpp"

namespace qalam::evaluator::adapters {

class HttpServer {
 public:
  HttpServer(int port, std::string auth_token, usecases::RunSubmission& runner);
  /** Blocks and serves GET /health and POST /evaluate on POSIX hosts (Linux Docker container). */
  int listen_and_serve();

 private:
  int port_;
  std::string auth_token_;
  usecases::RunSubmission& runner_;
};

} // namespace qalam::evaluator::adapters
