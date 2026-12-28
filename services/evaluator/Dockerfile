FROM gcc:14 AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends cmake && rm -rf /var/lib/apt/lists/*
COPY CMakeLists.txt ./
COPY src ./src
COPY tests ./tests
RUN cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build -j && ctest --test-dir build --output-on-failure

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates coreutils docker.io libstdc++6 && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/build/qalam_evaluator /usr/local/bin/qalam_evaluator
ENV PORT=8080
ENV EVALUATOR_CPP_IMAGE=gcc:14
ENV EVALUATOR_PYTHON_IMAGE=python:3.12-slim
EXPOSE 8080
CMD ["/usr/local/bin/qalam_evaluator"]
