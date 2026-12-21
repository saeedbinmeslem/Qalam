# PRD-15: بناء التمارين العملية (`services/evaluator` MVP + محرر Monaco)

- **المجموعة:** التميّز وإثبات الأثر للمسابقة
- **الأولوية:** استراتيجية (حاسمة للعرض الحي في نهائي مايو 2027)
- **الاعتماديات:** لا يوجد
- **الحالة:** ينتظر قرار لغة التمارين الأولى (`Python` أو `C++` أو كلاهما) قبل بدء التنفيذ

---

## 1. المشكلة الحالية (ما يحدث الآن)

- صفحة التمارين العملية [`apps/web/src/app/practice/page.tsx`](file:///d:/my-projects/Qalam/apps/web/src/app/practice/page.tsx) مجرد صفحة تعريفية تقول **«قيد البناء — المرحلة 2»**.
- مجلد [`services/evaluator`](file:///d:/my-projects/Qalam/services/evaluator/README.md) لا يحتوي إلا على ملف `README.md` من 5 أسطر، ومجلد [`packages/infrastructure/src/evaluator-client`](file:///d:/my-projects/Qalam/packages/infrastructure/src/evaluator-client) فارغ (`.gitkeep`).
- بدون تنفيذ هذا الجزء، يظل معيار النجاح الأساسي في [SPEC.md](file:///d:/my-projects/Qalam/docs/SPEC.md#L282) غير مكتمل:
  > «عرض حي من دقيقتين: متعلم يبدأ → تشخيص → مسار → تمرين فيه خطأ → الوكيل يكتشف المفهوم الضعيف ويعدّل الخطة.»

---

## 2. السبب الجذري

أُجّل تنفيذ المرحلة 2 لإكمال الأساسيات ولوحة التحكم والاختبارات القصيرة والخطة الشخصية أولًا، بينما كُتب العقد المبدئي في [evaluator-contract.md](file:///d:/my-projects/Qalam/docs/evaluator-contract.md).

---

## 3. الحل المناسب (MVP واقعي لفرد واحد)

### أ) قرار إلزامي قبل الكود
- تحديد **لغة البرمجة الأولى** المطلوبة للتمارين:
  - وفق `CLAUDE.md` (سطر 91)، يلزم حسم هل ندعم **Python** أم **C++** أم الاثنين معًا.
  - **التوصية:** تحديث [docs/evaluator-contract.md](file:///d:/my-projects/Qalam/docs/evaluator-contract.md) أولًا لإضافة حقل `language` صريح، والبدء بلغة واحدة فعلية مطابقة للمسار الأول المنشور، ثم إضافة الثانية.

### ب) خدمة `services/evaluator` (C++ وفق `SPEC.md` و`CLAUDE.md` — Clean Architecture)
- **الهيكل:**
  - `domain/`: `Submission`, `TestCase`, `Verdict` (`accepted` / `wrong_answer` / `compile_error` / `time_limit_exceeded` / `runtime_error`), `ErrorCategory`.
  - `usecases/`: `RunSubmission`, `ClassifyDiagnostics`.
  - `ports/`: `ISandbox`, `ICompiler`.
  - `adapters/`:
    - **`IsolateSandbox` أو `DockerSandbox`** بعزل أمني صارم (**لا تكتب sandbox من الصفر** — قاعدة إلزامية في `CLAUDE.md`): بدون شبكة (`--network=none`)، حدود صارمة للوقت والذاكرة والعمليات (`--pids-limit`)، نظام ملفات للقراءة فقط قدر الإمكان.
    - `HttpServer` يقدّم `POST /evaluate` مطابقًا تمامًا لـ `docs/evaluator-contract.md`.
  - `main.cpp`: composition root.
- **تصنيف الأخطاء الأساسية (Rule-based أولًا):**
  - ربط الأخطاء الشائعة بفئات مفهومة (مثل: خطأ إسناد/مقارنة `=` vs `==`، خطأ حدود الحلقة / `IndexError`، خطأ صياغة، خطأ قسمة على صفر / `segfault`).
- **اختبارات:** GoogleTest أو Catch2 على `domain` و`usecases` و`ClassifyDiagnostics`.

### ج) تكامل TypeScript (`packages/*`)
1. **Domain:** كيانات `Exercise` و`Attempt` (مرتبطة بـ `lessonId` و`conceptId` + حالات اختبار + `errorCategory`).
2. **Application:**
   - منفذ `CodeEvaluatorPort` + تنفيذ وهمي `FakeCodeEvaluator` للاختبارات.
   - منفذ `ExerciseRepositoryPort` (مع تنفيذ بالذاكرة وSupabase + هجرة SQL `011_exercises.sql`).
   - `SubmitExerciseAttemptUseCase` يسجّل حدث `attempt_submitted` (`payload.kind = 'code'`, `verdict`, `errorCategory`, `conceptId`).
   - **تحديث `learning-agent-rules.ts`:** ربط فشل التمارين العملية (`kind === 'code'`) وتكرار `errorCategory` بنفس المفهوم بقرار الوكيل (`review_lesson` / `alternative_lesson` مع ذكر **نوع الخطأ** في `reason`!).
3. **Infrastructure:** `HttpCodeEvaluator` داخل `packages/infrastructure/src/evaluator-client/`.

### د) الواجهة (`apps/web`)
- صفحة `/practice` تعرض قائمة التمارين العملية المتاحة حسب المسار/المفهوم.
- محرر **Monaco Editor** داخل صفحة التمرين (وداخل تبويب «تمرّن» في صفحة الدرس إن وُجد تمرين مرتبط به).
- عرض نتيجة كل حالة اختبار (نجح / فشل)، وتصنيف الخطأ بالعربية، ورسالة الوكيل الفورية («لاحظنا تكرار خطأ ... راجع درس ...»).
- **إدارة التمارين (مبسّطة):** إضافة/تعديل تمرين من `/admin` مع اعتماد بشري قبل ظهوره للمتعلم.

---

## 4. خارج النطاق (Non-goals)

- تشغيل كود الطالب في المتصفح بـ Pyodide/WebAssembly (مرفوض في `SPEC.md`).
- كتابة sandbox مخصص من الصفر.
- ASan / UBSan / clang-tidy الكامل في أول MVP (تأتي بعد استقرار الأساس وفق `SPEC.md` §8).
- بقية خدمات C++ (`graph-engine`, `spaced-repetition`, `adaptation-engine`).

---

## 5. الملفات المتأثرة

- `docs/evaluator-contract.md` (تحديث اللغة وحقل `errorCategory` إن لزم)
- `services/evaluator/*` (`CMakeLists.txt`, `src/{domain,usecases,ports,adapters,main.cpp}`, `tests/`, `Dockerfile`)
- `packages/domain/src/entities/exercise.ts` (جديد) + تحديث `learning-agent-rules.ts`
- `packages/application/src/ports/code-evaluator.port.ts` و`exercise-repository.port.ts` (جديدان)
- `packages/application/src/use-cases/exercise.usecases.ts` (جديد + اختبارات)
- `packages/infrastructure/src/evaluator-client/http-code-evaluator.ts` (جديد + اختبار)
- `packages/infrastructure/src/persistence/migrations/011_exercises.sql` (جديد)
- `apps/web/src/app/practice/page.tsx` + `apps/web/src/app/practice/[exerciseId]/page.tsx`
- `.env.example` (`EVALUATOR_URL`, `EVALUATOR_TOKEN`)
- `docs/IMPLEMENTATION_LOG.md`

---

## 6. معايير القبول (Acceptance Criteria)

- [ ] خدمة `services/evaluator` تعمل في Docker بعزل كامل (لا شبكة، حدود زمن/ذاكرة/عمليات، حماية من Fork Bombs والحلقات اللانهائية).
- [ ] `POST /evaluate` يلتزم بالكامل بعقد `docs/evaluator-contract.md`.
- [ ] اختبارات C++ للـ domain والـ usecases وتصنيف الأخطاء كلها ناجحة.
- [ ] المتعلم يحل تمرينًا واحدًا على الأقل في `/practice` بمحرر Monaco ويحصل على حكم فوري لكل حالة اختبار وتصنيف خطأ بالعربية.
- [ ] فشل التمرين مرتين يظهر في قرار وكيل التعلّم بسبب واضح يذكر المفهوم ونوع الخطأ.
- [ ] كل كود الطالب يُنفَّذ داخل الخدمة المعزولة فقط (لا تنفيذ في خادم Next.js أبدًا).
- [ ] نجاح `npx tsc --build` و`npm run lint` و`npm test` وتحديث `docs/IMPLEMENTATION_LOG.md`.

---

## 7. خطة التحقق

```bash
# داخل services/evaluator (CMake + ctest)
# تجربة حالات: accepted, wrong_answer, compile_error, infinite loop (TLE), memory limit, fork bomb
npx tsc --build
npm run lint
npm test
```
ثم تنفيذ سيناريو العرض الحي كاملًا من المتصفح (`SPEC.md` §13).
