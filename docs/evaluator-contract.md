# عقد محرّك التقييم (Evaluator Contract)

> **الإصدار:** 1.1.0  
> **الحالة:** معتمد للمرحلة 2 (`PRD-15` — يدعم **Python** و**C++** معًا من البداية بقرار المالك 2026-12-28)  
> **الهدف:** توثيق واجهة الاتصال (JSON Schema) بين نظام TypeScript (طبقة Infrastructure) وخدمة التقييم المستقلة المكتوبة بلغة C++ (`services/evaluator`).

---

## 1. نظرة عامة والمعمارية

محرّك التقييم هو خدمة مستقلة (Microservice) تعمل داخل حاوية Docker أو بيئة معزولة (`isolate sandbox`) خالية تمامًا من الاتصال بالشبكة الخارجية. **لا يُنفَّذ كود الطالب أبدًا داخل خادم Next.js.**

```mermaid
sequenceDiagram
    participant TS as TypeScript (Infrastructure)
    participant Cpp as C++ Evaluator Service
    participant Sandbox as Docker / Isolate Sandbox

    TS->>Cpp: POST /evaluate (JSON + optional Bearer token)
    alt language == "cpp"
        Cpp->>Sandbox: تجميع الكود (g++ -std=c++20 -O2 -Wall -Wextra)
        alt خطأ في التجميع
            Sandbox-->>Cpp: مخرجات المترجم
            Cpp-->>TS: verdict: compile_error + diagnostics
        end
    else language == "python"
        Cpp->>Sandbox: فحص الصياغة (python3 -m py_compile)
        alt خطأ في الصياغة
            Sandbox-->>Cpp: مخرجات الفحص
            Cpp-->>TS: verdict: compile_error + diagnostics
        end
    end
    loop لكل حالة اختبار (Test Case)
        Cpp->>Sandbox: تشغيل الكود مع الإدخال والحدود
        Sandbox-->>Cpp: المخرجات + استهلاك الذاكرة والوقت
    end
    Cpp-->>TS: verdict + test_results + diagnostics
```

---

## 2. نقاط النهاية (Endpoints)

- **البروتوكول:** HTTP/1.1
- **فحص الجاهزية:** `GET /health` → `{ "status": "ok", "languages": ["python", "cpp"] }`
- **التقييم:** `POST /evaluate`
  - **الترويسات (Headers):**
    - `Content-Type: application/json; charset=utf-8`
    - `Accept: application/json`
    - `Authorization: Bearer <EVALUATOR_TOKEN>` *(مطلوبة إذا كان المتغير `EVALUATOR_TOKEN` مضبوطًا في الخدمة)*

---

## 3. مواصفة الطلب (Evaluation Request)

### 3.1 بنية الـ JSON

```json
{
  "submission_id": "sub-12345-abc",
  "exercise_id": "ex-py-001",
  "language": "python",
  "language_version": "3.12",
  "student_code": "a, b = map(int, input().split())\nprint(a + b)\n",
  "test_cases": [
    {
      "id": "tc-1",
      "input": "5 10\n",
      "expected_output": "15\n",
      "is_hidden": false
    },
    {
      "id": "tc-2",
      "input": "-3 7\n",
      "expected_output": "4\n",
      "is_hidden": true
    }
  ],
  "limits": {
    "max_cpu_time_ms": 2000,
    "max_wall_time_ms": 4000,
    "max_memory_mb": 128,
    "max_output_bytes": 65536,
    "allow_network": false
  }
}
```

### 3.2 تفاصيل الحقول (Request Fields)

| الحقل | النوع | إلزامي؟ | الوصف |
|---|---|---|---|
| `submission_id` | `string` | نعم | معرّف فريد للمحاولة لتتبع السجلات |
| `exercise_id` | `string` | نعم | معرّف التمرين التعليمي |
| `language` | `string` | نعم | اللغة المستهدفة: **`"python"`** أو **`"cpp"`** |
| `language_version` | `string` | لا | الافتراضي: `"c++20"` للـ C++ و`"3.12"` للـ Python |
| `student_code` | `string` | نعم | الشفرة المصدرية التي كتبها المتعلم (الحد الأقصى 64KB) |
| `test_cases` | `array` | نعم | قائمة حالات الاختبار المطلوبة للتحقق من الحل |
| `test_cases[].id` | `string` | نعم | معرّف حالة الاختبار |
| `test_cases[].input` | `string` | نعم | المدخلات عبر `stdin` |
| `test_cases[].expected_output` | `string` | نعم | المخرجات المتوقعة عبر `stdout` |
| `test_cases[].is_hidden` | `boolean` | لا | هل حالة الاختبار مخفية عن المتعلّم؟ (الافتراضي `false`) |
| `limits.max_cpu_time_ms` | `number` | نعم | أقصى وقت لمعالج التشغيل بالميللي ثانية (مثال: `2000`) |
| `limits.max_wall_time_ms` | `number` | نعم | أقصى وقت حقيقي كلي بالميللي ثانية (مثال: `4000`) |
| `limits.max_memory_mb` | `number` | نعم | سقف استهلاك الذاكرة بالميجابايت (مثال: `128`) |
| `limits.max_output_bytes` | `number` | لا | أقصى حجم مخرجات مسموح به لمنع الامتلاء (افتراضي `65536`) |
| `limits.allow_network` | `boolean` | نعم | **يجب أن يكون `false` دائمًا** — تُرفض أي قيمة `true` فورًا |

---

## 4. مواصفة الاستجابة (Evaluation Response)

### 4.1 بنية الـ JSON

```json
{
  "submission_id": "sub-12345-abc",
  "verdict": "accepted",
  "compilation": {
    "success": true,
    "compiler_output": "",
    "compilation_time_ms": 140
  },
  "summary": {
    "total_tests": 2,
    "passed_tests": 2,
    "peak_memory_kb": 2048,
    "total_cpu_time_ms": 14
  },
  "test_results": [
    {
      "test_case_id": "tc-1",
      "verdict": "passed",
      "actual_output": "15\n",
      "cpu_time_ms": 7,
      "memory_kb": 2048,
      "diff": null
    },
    {
      "test_case_id": "tc-2",
      "verdict": "passed",
      "actual_output": "4\n",
      "cpu_time_ms": 7,
      "memory_kb": 2048,
      "diff": null
    }
  ],
  "diagnostics": {
    "detected_error_category": null,
    "hint_arabic": null
  }
}
```

### 4.2 أنواع الأحكام النهائية (Verdict Types)

| الحكم (`verdict`) | المعنى بالعربية |
|---|---|
| `accepted` | الحل صحيح واجتاز جميع الاختبارات بنجاح |
| `wrong_answer` | الكود يعمل ولكنه أعطى مخرجات غير متطابقة مع المتوقع |
| `compile_error` | فشل في تجميع الكود أو فحص صياغته (Syntax Error / Compiler Error) |
| `time_limit_exceeded` | تجاوز الكود الحد الأقصى للوقت المسموح (حلقة لا نهائية مثلًا) |
| `memory_limit_exceeded` | تجاوز الكود سقف الذاكرة المخصص |
| `runtime_error` | توقف البرنامج بخطأ أثناء التشغيل (Crash / Segfault / Exception) |
| `internal_error` | خطأ في خادم التقييم المعزول نفسه |

### 4.3 تصنيف الأخطاء (Error Categories & Diagnostics — Python & C++)

```json
"diagnostics": {
  "detected_error_category": "assignment_vs_comparison",
  "hint_arabic": "يبدو أنك استخدمت علامة الإسناد (=) داخل شرط بدل المقارنة (==)."
}
```

الفئات المعتمدة:
- `syntax_error` — أخطاء صياغة الأقواس والفواصل المنقوطة والنقطتين (`SyntaxError` / `expected ';'`).
- `indentation_error` — خطأ المسافات البادئة في Python (`IndentationError`).
- `assignment_vs_comparison` — خلط `=` بـ `==` داخل شرط `if` / `while`.
- `off_by_one` — خطأ حدود الحلقة أو الفهرس (`IndexError` / `out_of_range`).
- `infinite_loop` — حلقة غير منتهية (`time_limit_exceeded`).
- `uninitialized_variable` — استخدام متغير قبل تعريفه أو تهيئته (`NameError` / `UnboundLocalError` / تحذير المترجم).
- `division_by_zero` — قسمة على صفر (`ZeroDivisionError` / `SIGFPE`).
- `out_of_bounds` — الوصول لموقع خارج حدود المصفوفة أو الذاكرة (`SIGSEGV` / `IndexError`).
- `type_error` — تعارض أنواع البيانات (`TypeError` / compiler type mismatch).

---

## 5. قواعد الأمان الإلزامية لمحرّك C++

1. **لا شبكة مطلقًا:** `--network=none` في Docker (أو `unshare(CLONE_NEWNET)`).
2. **صلاحيات غير جذرية (Unprivileged User):** `--user 65534:65534` (`nobody`) مع `--cap-drop=ALL --security-opt=no-new-privileges`.
3. **نظام ملفات للقراءة فقط (Read-only Root):** `--read-only` مع مجلد مؤقت محدود الحجم فقط (`--tmpfs /tmp:rw,noexec,nosuid,size=64m`).
4. **تحديد سقف العمليات والذاكرة والوقت:** `--pids-limit=1` أثناء التشغيل (لمنع Fork Bombs)، `--memory=<max_memory_mb>m --memory-swap=<max_memory_mb>m --cpus=1`، و`timeout --signal=KILL`.
5. **لا كتابة sandbox من الصفر:** التنفيذ المعزول يتم عبر Docker أو `isolate` فقط.
