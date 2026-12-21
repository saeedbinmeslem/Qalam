# PRD-07: حفظ محاولات الاختبار في الخادم بدل تمرير الإجابات في الرابط

- **المجموعة:** منطق التقييم والتقدم
- **الأولوية:** عالية
- **الاعتماديات:** لا يوجد (ويُفيد `06` و`13` و`16`)
- **الحالة:** جاهز للتنفيذ

---

## 1. المشكلة الحالية (ما يحدث الآن)

بعد تسليم الاختبار القصير أو الاختبار التشخيصي:
- [`submitQuizAction`](file:///d:/my-projects/Qalam/apps/web/src/app/paths/%5BpathId%5D/lessons/%5BlessonId%5D/actions.ts#L31-L34) يحوّل الإجابات إلى سلسلة نصية داخل الرابط:
  `/paths/<pathId>/lessons/<lessonId>/quiz?a=q1:2,q2:0,...`
- [`submitDiagnosticAction`](file:///d:/my-projects/Qalam/apps/web/src/app/paths/%5BpathId%5D/diagnostic/actions.ts#L29-L32) يفعل الأمر نفسه:
  `/paths/<pathId>/diagnostic?a=q1:2,...`
- [`GetQuizResultUseCase`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/learner-quiz.usecases.ts#L35-L42) يعيد التصحيح على الطاير من الرابط ولا يقرأ محاولة محفوظة.

### الأثر السلبي
1. أي متعلم يمكنه تعديل `?a=` لرؤية الإجابات الصحيحة لأسئلة لم يُسجَّل أنه أجابها (اختبار مفتوح للغش/التخمين!).
2. الرابط يتضخم مع التشخيصي (15+ سؤالًا) وقد ينقطع أو يظهر في سجل المتصفح.
3. **لا يوجد سجل حقيقي لمحاولات المتعلم التفصيلية** (أي سؤال أخطأ فيه؟ وأي خيار اختاره؟)، فلا يمكن عرض المحاولات السابقة أو ربط «اسأل قلم» (**PRD-13**) بأخطاء المتعلم الفعلية!

---

## 2. السبب الجذري

لم يُخزَّن معرّف المحاولة (`attemptId`) ولا خريطة الإجابات (`answers`) داخل `payload` الحدث `attempt_submitted` / `diagnostic_completed`.

---

## 3. الحل المناسب

**أقل تعقيد ممكن بدون هجرة SQL جديدة!**
جدول `learning_events` في [002_lesson_order_and_events.sql](file:///d:/my-projects/Qalam/packages/infrastructure/src/persistence/migrations/002_lesson_order_and_events.sql) يخزّن `payload` من نوع `JSONB` (وهو خاضع لسياسة RLS بحيث لا يقرأ المتعلم إلا أحداثه فقط!).

### التصميم وفق Clean Architecture

1. **Application (`packages/application`):**
   - في [`SubmitQuizUseCase`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/learner-quiz.usecases.ts#L44-L79):
     - حقن `IdGeneratorPort` (أو توليد `attemptId` عبر `ids.next('att')` — لاحظ الحفاظ على توافق الاختبارات القائمة بجعله اختياريًا أو تمرير fake id generator).
     - إضافة `attemptId`, `answers`, و`questionIds` (الأسئلة المعروضة وقت المحاولة بالترتيب) و`wrongQuestionIds` داخل `payload` الحدث `attempt_submitted`.
     - إرجاع `{ attemptId, result }`.
   - في `GetQuizResultUseCase` (أو حالة استخدام جديدة `GetQuizAttemptResultUseCase`):
     - يأخذ `{ userId, lessonId, attemptId }` (مع التحقق أن الحدث يعود لهذا المستخدم ولهذا الدرس!) ويجلب `answers` من `EventReaderPort` ثم يصحّح ويُرجع `{ attemptId, occurredAt, result }`.
     - إضافة `ListLessonQuizAttemptsUseCase({ userId, lessonId })` لعرض تاريخ محاولات الدرس (التاريخ + الدرجة + رابط عرض التفاصيل).
   - **نفس النمط للاختبار التشخيصي** في [`diagnostic.usecases.ts`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/diagnostic.usecases.ts):
     - تخزين `attemptId` و`answers` داخل `payload` حدث `diagnostic_completed`.
     - جلب النتيجة عبر `attemptId` من `EventReaderPort`.

2. **Presentation (`apps/web`):**
   - `submitQuizAction` يوجّه إلى `/paths/${pathId}/lessons/${lessonId}/quiz?attempt=${attemptId}`.
   - `submitDiagnosticAction` يوجّه إلى `/paths/${pathId}/diagnostic?attempt=${attemptId}`.
   - صفحة `quiz/page.tsx` تعرض النتيجة من `attemptId` + قسم مطوي «محاولاتك السابقة (N)» يقارن التحسّن.
   - إذا لم يوجد `attempt` (أو أرسل المستخدم معرّفًا لا يملكه/خاطئًا): عرض رسالة واضحة ورابط العودة للدرس/الاختبار.
   - تحديث `container.ts` لتمرير `events` و`randomIdGenerator` للـ use cases.

---

## 4. خارج النطاق (Non-goals)

- تغيير واجهة الأسئلة أو طريقة التصحيح `gradeQuiz`.
- إضافة جدول SQL جديد (استخدام `learning_events.payload` يكفي تمامًا الآن ويمكن تطبيعه لاحقًا إن كبر الحجم).
- دمج توصية الوكيل داخل `/quiz` (**PRD-06**).

---

## 5. الملفات المتأثرة

- `packages/application/src/use-cases/learner-quiz.usecases.ts` (+ اختبارات جديدة)
- `packages/application/src/use-cases/diagnostic.usecases.ts` (+ تحديث `diagnostic.usecases.test.ts`)
- `apps/web/src/composition/container.ts`
- `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/actions.ts`
- `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/quiz/page.tsx`
- `apps/web/src/app/paths/[pathId]/diagnostic/actions.ts`
- `apps/web/src/app/paths/[pathId]/diagnostic/page.tsx`
- `docs/IMPLEMENTATION_LOG.md`

---

## 6. معايير القبول (Acceptance Criteria)

- [ ] تسليم اختبار الدرس والتشخيصي يوجّه برابط قصير `?attempt=<id>` بلا أي إجابات في الـ URL.
- [ ] لا يمكن لمستخدم رؤية محاولة مستخدم آخر أو التلاعب برابط النتيجة لكشف الإجابات الصحيحة.
- [ ] صفحة `/quiz` تعرض سجل المحاولات السابقة للدرس (الدرجة + التاريخ + إمكانية فتح تفاصيل أي محاولة).
- [ ] أحداث `attempt_submitted` تتضمن `attemptId` و`answers` و`wrongQuestionIds` (جاهزة لـ `PRD-13` و`PRD-16`).
- [ ] لا حاجة لهجرة SQL جديدة.
- [ ] نجاح `npx tsc --build` و`npm run lint` و`npm test` وتحديث `docs/IMPLEMENTATION_LOG.md`.

---

## 7. خطة التحقق

```bash
npx tsc --build
npm run lint
npm test
```
فحص يدوي: حلّ اختبار درس مرتين بنتيجتين مختلفتين، تحقق من أن الرابط يحوي `?attempt=` فقط، وأن المحاولة الأولى والثانية تظهران في سجل المحاولات بعد تحديث الصفحة، وأن تغيير قيمة `attempt` لمعرّف عشوائي لا يكشف إجابات صحيحة.
