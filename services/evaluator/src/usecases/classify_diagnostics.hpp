#pragma once

#include <string>
#include "../domain/models.hpp"

namespace qalam::evaluator::usecases {

/** Rule-based error classifier for both Python and C++ student submissions. */
domain::Diagnostics classify_diagnostics(
    domain::Language language,
    domain::Verdict verdict,
    const std::string& student_code,
    const std::string& compiler_or_stderr);

} // namespace qalam::evaluator::usecases
