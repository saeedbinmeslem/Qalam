# PRD-04: إغلاق تسرّب المسودات وغير المعتمد إلى واجهة المتعلم

- **المجموعة:** نظام الاعتماد والنشر
- **الأولوية:** عاجلة جدًا
- **الاعتماديات:** لا يوجد (يعمل مستقلًا تمامًا؛ ويتكامل ممتازًا مع `01` و`02`)
- **الحالة:** جاهز للتنفيذ

---

## 1. المشكلة الحالية (ما يحدث الآن)

في [`apps/web/src/composition/container.ts`](file:///d:/my-projects/Qalam/apps/web/src/composition/container.ts#L104-L138)، يتم تفعيل `onlyPublished: true` لبعض حالات الاستخدام فقط (`getLearningPath`, `getLesson`, `listLearningPaths`) وتستدعي `catalog.usecases.ts` الدالة `toPublishedView()` داخليًا.

**لكن 5 أجزاء حساسة تتلقى المستودع الخام (`paths`) مباشرةً دون أي تصفية:**
1. **الخطة الشخصية والتعارف (`planDeps`):**
   - `startOnboarding`: قد يختار الذكاء الاصطناعي مسارًا غير منشور (`isPublished: false`)!
   - `buildPersonalPlan`, `getPersonalPlan`, `revisePersonalPlan`, `editPersonalPlan`, `changePlanPath`: قد تعرض دروسًا مسودة أو تضيفها لخطة المتعلم أو تسمح بالانتقال لمسار غير منشور!
2. **الاختبار التشخيصي (`diagnosticDeps`):**
   - [`diagnostic.usecases.ts`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/diagnostic.usecases.ts#L32-L38): يقرأ `deps.paths.findById(...)` الخام، فيسحب أسئلة لدروس/كورسات مسودة (إن اعتُمدت أسئلتها) وقد يسجّل قرارات تخطٍّ لدروس غير منشورة!
3. **وكيل التعلّم (`learningAgent`):**
   - [`learning-agent.ts`](file:///d:/my-projects/Qalam/packages/application/src/agent/learning-agent.ts#L87): يقرأ المسار الخام، فقد يقترح `alternative_lesson` أو `proceed` إلى درس غير منشور!
4. **حساب التقدم (`getPathProgress`):**
   - [`get-path-progress.usecase.ts`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/get-path-progress.usecase.ts#L17): يحسب إجمالي الدروس ونسبة الإكمال شاملًا المسودات (فلو كان بالمسار 5 دروس منشورة و5 مسودة، يرى المتعلم تقدمه `50%` رغم إنهائه كل الظاهر!).
5. **إنجازاتي (`getStudentAchievements`):**
   - [`get-student-achievements.usecase.ts`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/get-student-achievements.usecase.ts#L30): يقرأ `paths.findAll()` الخام فيحتسب المسارات والدروس المسودة في الإحصاءات!
6. **«اسأل قلم» (`askLesson`):**
   - [`ask-lesson.usecase.ts`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/ask-lesson.usecase.ts#L45): يقرأ المسار الخام، فيمكن استدعاء الـ server action مباشرةً على درس مسودة.

---

## 2. السبب الجذري

اعتمدت المنصة على تمرير خيار `onlyPublished: true` يدويًا لكل use case على حدة، بدل فرض الحاجز مرة واحدة في Composition Root الخاص بواجهة المتعلم عبر Decorator يطبّق `PathRepositoryPort`.

---

## 3. الحل المناسب

### تصميم Clean Architecture نظيف وبأقل تعديل ممكن

1. **إنشاء `PublishedPathRepository` في `packages/infrastructure/src/persistence/`** (أو في `packages/application` كـ decorator صرف لأنه يعتمد على `Domain` و`PathRepositoryPort` فقط — الأفضل داخل `packages/infrastructure/src/persistence/published-path.repository.ts` أو `packages/application` إن أردنا إعادة استخدامه في الاختبارات بسهولة):
   - ينفّذ `PathRepositoryPort`:
     - `findById(id)` ← يقرأ من `inner.findById(id)` ويعيد `path?.toPublishedView() ?? null`.
     - `findAll()` ← يقرأ من `inner.findAll()` ويعيد فقط نتائج `toPublishedView()` غير الـ `null`.
     - `findBySubject(subject)` ← يقرأ من `inner.findBySubject(subject)` ويعيد فقط نتائج `toPublishedView()` غير الـ `null`.
     - `save()` / `delete()` ← **يرمي خطأ صريحًا** (مستودع قراءة فقط لواجهة المتعلم، لا كتابة منه!).
2. **تفعيله في نقطة واحدة فقط داخل [`apps/web/src/composition/container.ts`](file:///d:/my-projects/Qalam/apps/web/src/composition/container.ts#L98-L139):**
   - داخل `assemble(...)`:
     ```ts
     const publishedPaths = new PublishedPathRepository(paths);
     ```
   - تمرير `publishedPaths` لكل dependencies واجهة المتعلم: `planDeps`, `diagnosticDeps`, `learningAgent`, `getPathProgress`, `getStudentAchievements`, `askLesson`, `getLearningPath`, `getLesson`, `listLearningPaths`, `searchLessonLibrary`, `getConceptMap`, `getConceptDetail`, `getLearnerDashboard`.
   - **تأكيد:** يبقى [`apps/web/src/composition/admin.ts`](file:///d:/my-projects/Qalam/apps/web/src/composition/admin.ts) يستخدم المستودع الخام `paths` كاملًا للتحرير والإدارة!
3. **تنبيه خاص لـ `getLessonSummarizer()` في `admin.ts`:**
   - بما أن المتعلم يستدعي `summarizeLessonAction` من صفحة الدرس، تحقق من أن الدرس منشور قبل التلخيص (عبر فحص `publishedPaths.findById(pathId)?.findLesson(lessonId)` أو تمرير شرط `onlyPublished`).

### حالات حدية يجب التعامل معها
- إذا سبق أن اختار المتعلم مسارًا ثم سحب المالك اعتماده لاحقًا:
  - `GetPersonalPlanUseCase` يعيد `null` (تعرض صفحة `/plan` رسالة لطيفة تطلب إعادة التعارف أو اختيار مسار آخر) — تحقق من عدم حدوث خطأ غير مُلتقط!
  - `GetPathProgressUseCase` يحسب النسبة من الدروس المنشورة فقط.
- في `apps/web/src/app/paths/[pathId]/page.tsx`: صفحة المسار تتحقق من `notFound()` تلقائيًا عندما يعود `getLearningPath` بخطأ.

---

## 4. خارج النطاق (Non-goals)

- تعديل سلوك `toPublishedView()` مع الحاويات الفارغة (**PRD-02**).
- تغيير منطق `publish()`/`unpublish()` (**PRD-01**).
- تغيير أي سياسة RLS في Supabase (يُمكن لاحقًا تعزيزها كطبقة إضافية، لكن هذا الـ PRD يعالج طبقة التطبيق).

---

## 5. الملفات المتأثرة

- `packages/infrastructure/src/persistence/published-path.repository.ts` (جديد) + تصديره من `packages/infrastructure/src/index.ts`
- `packages/infrastructure/src/persistence/published-path.repository.test.ts` (جديد)
- `apps/web/src/composition/container.ts`
- `apps/web/src/composition/admin.ts` (تحقق بسيط في `getLessonSummarizer` أو `summarizeLessonAction`)
- `docs/IMPLEMENTATION_LOG.md`

---

## 6. معايير القبول (Acceptance Criteria)

- [ ] وجود `PublishedPathRepository` يطبّق `PathRepositoryPort` ويختبر الحالات: مسار مسودة، مسار معتمد بكورس مسودة، مسار معتمد بدرس مسودة، ورفض `save/delete`.
- [ ] كل use cases داخل `container.ts` (التعارف، الخطة، التشخيصي، الوكيل، التقدم، الإنجازات، اسأل قلم) تتلقى `publishedPaths` فقط.
- [ ] لوحة التحكم (`/admin`) ما زالت ترى وتحرر وتحفظ جميع المسارات والكورسات والوحدات والدروس المسودة بشكل طبيعي.
- [ ] لا يمكن للمتعلم رؤية مسودة في `/start` أو `/plan` أو `/diagnostic` أو `/achievements` أو `/dashboard` أو عبر `askLesson`.
- [ ] نسبة التقدم في `/paths/[pathId]` تُحسب من الدروس المنشورة فقط (لا يتأثر المتعلم بوجود دروس مسودة يجهّزها المالك).
- [ ] نجاح `npx tsc --build` و`npm run lint` و`npm test` وتحديث `docs/IMPLEMENTATION_LOG.md`.

---

## 7. خطة التحقق

```bash
npx tsc --build
npm run lint
npm test
```
اختبار يدوي: أضف درسًا مسودة داخل مسار معتمد وتأكد أن: (1) نسبة التقدم لا تنخفض، (2) الدرس لا يظهر في `/plan` ولا `/library` ولا `/paths/[pathId]`، (3) يبقى ظاهرًا في `/admin`.
