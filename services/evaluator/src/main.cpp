#include <cstdlib>
#include <string>

#include "adapters/docker_sandbox.hpp"
#include "adapters/http_server.hpp"
#include "usecases/run_submission.hpp"

namespace {

std::string env_or(const char* key, const char* fallback) {
  const char* val = std::getenv(key);
  return (val && *val) ? std::string(val) : std::string(fallback);
}

} // namespace

int main() {
  const int port = std::atoi(env_or("PORT", "8080").c_str());
  const std::string token = env_or("EVALUATOR_TOKEN", "");
  const std::string cpp_image = env_or("EVALUATOR_CPP_IMAGE", "gcc:14");
  const std::string python_image = env_or("EVALUATOR_PYTHON_IMAGE", "python:3.12-slim");

  qalam::evaluator::adapters::DockerSandbox sandbox(cpp_image, python_image);
  qalam::evaluator::usecases::RunSubmission runner(sandbox);
  qalam::evaluator::adapters::HttpServer server(port, token, runner);
  return server.listen_and_serve();
}
