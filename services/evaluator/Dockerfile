FROM gcc:14 AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends cmake && rm -rf /var/lib/apt/lists/*
COPY CMakeLists.txt ./
COPY src ./src
COPY tests ./tests
RUN cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build -j 1 && ctest --test-dir build --output-on-failure

FROM gcc:14 AS runtime
# Matches the exact GLIBC/libstdc++ ABI of the builder stage and installs only the Docker CLI (host daemon via /var/run/docker.sock).
RUN apt-get update && (apt-get install -y --no-install-recommends docker-cli || apt-get install -y --no-install-recommends docker.io) && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/build/qalam_evaluator /usr/local/bin/qalam_evaluator
ENV PORT=8080
ENV EVALUATOR_CPP_IMAGE=gcc:14
ENV EVALUATOR_PYTHON_IMAGE=python:3.12-slim
EXPOSE 8080
CMD ["/usr/local/bin/qalam_evaluator"]
