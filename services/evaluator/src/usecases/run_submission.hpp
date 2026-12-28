#pragma once

#include "../domain/models.hpp"
#include "../ports/sandbox.hpp"

namespace qalam::evaluator::usecases {

class RunSubmission {
 public:
  explicit RunSubmission(ports::ISandbox& sandbox);
  domain::EvaluationResponse execute(const domain::Submission& submission);

 private:
  ports::ISandbox& sandbox_;
};

} // namespace qalam::evaluator::usecases
