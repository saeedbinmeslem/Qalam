# خدمة المُقيّم (`services/evaluator`)

خدمة تقييم مستقلة بلغة **C++20** (وفق Clean Architecture) تدعم **Python** و**C++** معًا من البداية (`PRD-15`) وتلتزم حرفيًا بعقد [docs/evaluator-contract.md](../../docs/evaluator-contract.md) (الإصدار `1.1.0`).

## البنية (Clean Architecture)
- `src/domain/`: الكيانات (`models.hpp`) ومشفّر/محلّل JSON الخالي من التبعيات (`json_codec.*`).
- `src/ports/`: منفذ العزل الأمني `ISandbox`.
- `src/usecases/`: تشغيل الحل (`RunSubmission`) وتصنيف الأخطاء بالعربية للغتين Python وC++ (`classify_diagnostics.*`).
- `src/adapters/`:
  - `DockerSandbox`: ينفّذ كود الطالب **داخل حاوية Docker معزولة** (`--network=none`, `--read-only`, `--user 65534:65534`, `--cap-drop=ALL`, `--security-opt=no-new-privileges`, `--pids-limit=1`, `--memory`, `timeout --signal=KILL`). **لا يُكتب sandbox مخصص من الصفر.**
  - `HttpServer`: يقدّم `GET /health` و`POST /evaluate` (مع حماية اختيارية عبر `EVALUATOR_TOKEN`).
- `src/main.cpp`: Composition Root.

## التشغيل عبر Docker (موصى به للإنتاج والعرض الحي)
```bash
docker pull gcc:14
docker pull python:3.12-slim
EVALUATOR_TOKEN=your-secret docker compose up --build
```

## اختبارات الوحدة
```bash
cmake -B build && cmake --build build && ctest --test-dir build --output-on-failure
```
أو مباشرةً بـ `g++`:
```bash
g++ -std=c++20 -Wall -Wextra -Isrc src/domain/json_codec.cpp src/usecases/classify_diagnostics.cpp src/usecases/run_submission.cpp tests/evaluator_tests.cpp -o evaluator_tests && ./evaluator_tests
```
