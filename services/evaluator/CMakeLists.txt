cmake_minimum_required(VERSION 3.16)
project(qalam_evaluator LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(qalam_evaluator_lib
  src/domain/json_codec.cpp
  src/usecases/classify_diagnostics.cpp
  src/usecases/run_submission.cpp
  src/adapters/docker_sandbox.cpp
  src/adapters/http_server.cpp
)
target_include_directories(qalam_evaluator_lib PUBLIC src)
target_compile_options(qalam_evaluator_lib PRIVATE -Wall -Wextra -Wpedantic)

add_executable(qalam_evaluator src/main.cpp)
target_link_libraries(qalam_evaluator PRIVATE qalam_evaluator_lib)

enable_testing()
add_executable(qalam_evaluator_tests tests/evaluator_tests.cpp)
target_link_libraries(qalam_evaluator_tests PRIVATE qalam_evaluator_lib)
add_test(NAME evaluator_unit_tests COMMAND qalam_evaluator_tests)
