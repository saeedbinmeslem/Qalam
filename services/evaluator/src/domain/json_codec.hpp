#pragma once

#include <string>
#include "../domain/models.hpp"

namespace qalam::evaluator::domain {

/** Parses a JSON request matching docs/evaluator-contract.md v1.1.0. Throws std::runtime_error on invalid input. */
Submission parse_submission_json(const std::string& json_text);

/** Serializes EvaluationResponse matching docs/evaluator-contract.md v1.1.0. */
std::string serialize_response_json(const EvaluationResponse& response);

} // namespace qalam::evaluator::domain
