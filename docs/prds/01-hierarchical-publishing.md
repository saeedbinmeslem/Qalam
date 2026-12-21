# PRD-01: الاعتماد الهرمي للمحتوى (للأعلى وللأسفل بلا مساس بالإخوة)

- **المجموعة:** نظام الاعتماد والنشر
- **الأولوية:** عاجلة جدًا
- **الاعتماديات:** لا يوجد (ابدأ بهذا أولًا قبل `02` و`03`)
- **الحالة:** جاهز للتنفيذ

---

## 1. المشكلة الحالية (ما يحدث الآن)

في النظام الحالي، حالة النشر (`isPublished`) مستقلة تمامًا لكل مستوى، ما يسبّب تجربة مكسورة عند النشر:
- عند **اعتماد كورس**: يصبح الكورس `isPublished: true` بينما تبقى **وحداته ودروسه** `false`، ويظل **المسار** الذي يحويه `false` إن لم يُعتمد سابقًا. النتيجة: يظهر للمتعلم **كارت كورس فارغ بلا دروس** (أو لا يظهر المسار أصلًا).
- عند **اعتماد وحدة**: لا تُعتمد دروسها ولا يُعتمد كورسها أو مسارها.
- عند **اعتماد درس** أو **اعتماد دفعة دروس** (`ApproveLessonsUseCase`): لا تُعتمد وحدته ولا كورسه ولا مساره، فلا يرى المتعلم الدرس رغم اعتماده!
- عند **اعتماد مسار**: لا تُعتمد كورساته ووحداته ودروسه.

### المراجع في الكود الحالي
- [admin-publish.usecases.ts](file:///d:/my-projects/Qalam/packages/application/src/use-cases/admin/admin-publish.usecases.ts) (الأسطر 1–66)
- [admin-lessons.usecases.ts](file:///d:/my-projects/Qalam/packages/application/src/use-cases/admin/admin-lessons.usecases.ts#L169-L202) (`ApproveLessonsUseCase`)
- [learning-path.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/learning-path.ts#L202-L210)
- [course.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/course.ts#L141-L149)
- [module.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/module.ts#L128-L150)
- [publishing.test.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/publishing.test.ts)
- [admin-publish.usecases.test.ts](file:///d:/my-projects/Qalam/packages/application/src/use-cases/admin/admin-publish.usecases.test.ts)

---

## 2. السبب الجذري

تم تصميم دوال `publish()` و`unpublish()` والهجرة [009_publish_flags.sql](file:///d:/my-projects/Qalam/packages/infrastructure/src/persistence/migrations/009_publish_flags.sql) على مبدأ «كل مستوى مستقل عن أبنائه وآبائه»، دون أي قواعد لنشر التسلسل الهرمي (`LearningPath → Course → Module → Lesson`).

---

## 3. الحل المناسب

### القاعدة الحاكمة: **Cascade Up + Cascade Down (دون المساس بالإخوة)**

#### أ) عند الاعتماد (`publish = true`)
| العنصر المعتمَد | ما يُعتمد للأعلى (الآباء) | ما يُعتمد للأسفل (الأبناء) | ما لا يُمسّ (الإخوة) |
|---|---|---|---|
| **درس** | وحدته + كورسه + مساره | — | بقية الدروس والوحدات والكورسات |
| **وحدة** | كورسها + مسارها | كل دروسها | بقية الوحدات والكورسات |
| **كورس** | مساره فقط | كل وحداته + كل دروسها | **بقية الكورسات داخل المسار** |
| **مسار** | — | كل كورساته + كل وحداتها + كل دروسها | بقية المسارات |

#### ب) عند سحب الاعتماد (`publish = false`)
| العنصر المسحوب | ما يُسحب للأسفل | ما يُسحب للأعلى (تلقائيًا) | ما لا يُمسّ |
|---|---|---|---|
| **درس** | — | وحدته **فقط إن لم يبقَ فيها أي درس معتمد**، ثم كورسه **إن خلا من وحدات معتمدة**، ثم مساره **إن خلا من كورسات معتمدة** | الإخوة المعتمدون وآباؤهم |
| **وحدة** | كل دروسها | كورسها **إن خلا من وحدات معتمدة**، ثم مسارها **إن خلا من كورسات معتمدة** | بقية الوحدات |
| **كورس** | كل وحداته وكل دروسها | مساره **إن خلا من كورسات معتمدة** | بقية الكورسات |
| **مسار** | كل كورساته وكل وحداتها وكل دروسها | — | بقية المسارات |

> **ملاحظة:** لا حاجة لتعديل قاعدة البيانات أو كتابة هجرة جديدة؛ [supabase-path.repository.ts](file:///d:/my-projects/Qalam/packages/infrastructure/src/persistence/supabase-path.repository.ts) يحفظ شجرة `LearningPath` كاملةً بصفوفها (`learning_paths`, `courses`, `modules`, `lessons`) مع أعمدة `is_published`.

### التصميم وفق Clean Architecture

1. **Domain (`packages/domain`):**
   - تحديث `Lesson`, `Module`, `Course`, `LearningPath` بإضافة عمليات هرمية صريحة ونقية (مع إبقاء `publish()/unpublish()` للكيانات نفسها إن لزم أو تحويلها لمساعدات واضحة):
     - على `LearningPath`:
       - `publishPathTree()` / `unpublishPathTree()`
       - `publishCourseTree(courseId)` / `unpublishCourseTree(courseId)`
       - `publishModuleTree(moduleId)` / `unpublishModuleTree(moduleId)`
       - `publishLessonTree(lessonId)` / `unpublishLessonTree(lessonId)`
     - على `Module` و`Course`: دوال مساعدة مثل `withPublishedSubtree(published: boolean)` بحيث تمنع التكرار، مع فحص دقيق لحالة الأب عند السحب (إن بقي أي ابن معتمد فلا يُسحب الأب).
   - **قاعدة `reviewedByHuman`:** عند اعتماد الدروس ضمن الاعتماد الهرمي، حدّد بوضوح هل يُضبط `reviewedByHuman = true` أيضًا أم لا (الوضع الحالي في `Lesson.publish()` يضبط `reviewedByHuman: true` — حافظ على ذلك عند الاعتماد، لكن راجع **PRD-03** لفصلها عند السحب).

2. **Application (`packages/application`):**
   - تحديث [`PublishPathUseCase`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/admin/admin-publish.usecases.ts#L16-L24) و[`PublishCourseUseCase`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/admin/admin-publish.usecases.ts#L27-L38) و[`PublishModuleUseCase`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/admin/admin-publish.usecases.ts#L41-L52) و[`PublishLessonUseCase`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/admin/admin-publish.usecases.ts#L55-L66) لاستدعاء الدوال الهرمية في `LearningPath`.
   - تحديث [`ApproveLessonsUseCase`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/admin/admin-lessons.usecases.ts#L173-L202) ليستدعي `publishCourseTree` أو `publishModuleTree` بدل تعديل الدروس وحدها.
   - تحديث [`SetLessonReviewUseCase`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/admin/admin-lessons.usecases.ts#L154-L167) عند `reviewed: true` ليعتمد الأبناء/الآباء بالطريقة نفسها (`publishLessonTree`).
   - إرجاع ملخّص واضح إن أفاد الواجهة (مثل `{ updatedCourses, updatedModules, updatedLessons }` أو الإبقاء على `void` إن لم تكن هناك حاجة لتغيير تواقيع Actions الآن).

3. **Presentation (`apps/web`):**
   - لا حاجة لتغيير منطق الأعمال في الصفحات؛ تتولى `admin/actions.ts` استدعاء الـ use cases كما هي.
   - تحديث النصوص التوضيحية في تعليقات/واجهات الإدارة إن كانت لا تزال تذكر «مستقل تمامًا» (التوحيد الكامل للأزرار في **PRD-03**).

4. **الاختبارات:**
   - تحديث وإضافة اختبارات في [publishing.test.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/publishing.test.ts) تغطي كل حالة من الجدولين أعلاه، خصوصًا:
     - اعتماد كورس داخل مسار به كورسان ← المسار والكورس الأول ووحداته ودروسه = `true`، الكورس الثاني ووحداته ودروسه = `false`.
     - اعتماد درس ← الدرس + وحدته + كورسه + مساره = `true`، والدرس المجاور والوحدة المجاورة والكورس المجاور = `false`.
     - سحب آخر درس معتمد في وحدة ← تُسحب الوحدة (والكورس والمسار إن فرغا).
     - سحب درس مع وجود درس آخر معتمد في نفس الوحدة ← لا تُسحب الوحدة ولا الكورس ولا المسار.
   - تحديث [admin-publish.usecases.test.ts](file:///d:/my-projects/Qalam/packages/application/src/use-cases/admin/admin-publish.usecases.test.ts) واختبارات `ApproveLessonsUseCase` في `admin.usecases.test.ts`.

---

## 4. خارج النطاق (Non-goals)

- إخفاء الحاويات الفارغة من `toPublishedView()` (**PRD-02**).
- توحيد أزرار لوحة التحكم والاختبارات والعدّادات (**PRD-03**).
- إحاطة مستودعات واجهة المتعلم بـ `PublishedPathRepository` (**PRD-04**).
- اعتماد مسودات أسئلة الاختبارات تلقائيًا ضمن هذا الـ PRD (يُعالَج ضمن **PRD-03** أو عبر `ApproveQuizzesUseCase`).

---

## 5. قرار يُؤكَّد قبل التنفيذ

- عند **سحب اعتماد** عنصر حتى يفرغ الأب تمامًا (صفر أبناء معتمدين)، **التوصية:** سحب اعتماد الأب تلقائيًا (كما في الجدول أعلاه). أكّد ذلك مع المالك إن كان هناك تفضيل آخر.
- ماذا عن `UpdateLessonUseCase` (تعديل درس يسقط اعتماده تلقائيًا)؟ إذا كان هو الدرس الوحيد المعتمد في وحدته، هل يُسحب اعتماد الأب تلقائيًا أم يكتفي بفلتر الحماية في `PRD-02`؟ يُفضّل استخدام نفس منطق السحب الهرمي أو الاعتماد على `PRD-02`.

---

## 6. الملفات المتأثرة

- `packages/domain/src/entities/learning-path.ts`
- `packages/domain/src/entities/course.ts`
- `packages/domain/src/entities/module.ts`
- `packages/domain/src/entities/lesson.ts` (فحص التعليقات والسلوك فقط)
- `packages/domain/src/entities/publishing.test.ts`
- `packages/application/src/use-cases/admin/admin-publish.usecases.ts`
- `packages/application/src/use-cases/admin/admin-publish.usecases.test.ts`
- `packages/application/src/use-cases/admin/admin-lessons.usecases.ts`
- `packages/application/src/use-cases/admin/admin.usecases.test.ts`
- `docs/IMPLEMENTATION_LOG.md`

---

## 7. معايير القبول (Acceptance Criteria)

- [ ] اعتماد **كورس** داخل مسار غير معتمد يعتمد: المسار + الكورس + كل وحداته + كل دروسها، ولا يغيّر حالة الكورسات الأخرى في المسار.
- [ ] اعتماد **وحدة** يعتمد: المسار + الكورس + الوحدة + كل دروسها، ولا يغيّر حالة الوحدات أو الكورسات الأخرى.
- [ ] اعتماد **درس** يعتمد: المسار + الكورس + الوحدة + الدرس، ولا يغيّر حالة الدروس أو الوحدات أو الكورسات الأخرى.
- [ ] اعتماد **مسار** يعتمد كل ما بداخله (كورسات + وحدات + دروس).
- [ ] سحب اعتماد أي عنصر يسحب كل ما تحته، ويسحب الأب **فقط** إذا لم يبقَ تحته أي ابن معتمد.
- [ ] `ApproveLessonsUseCase` يتبع القاعدة الهرمية نفسها ولا يترك الآباء مسودات.
- [ ] لا توجد تغييرات في مخطط قاعدة البيانات.
- [ ] `npx tsc --build` وESLint واختبارات Vitest كلها ناجحة.
- [ ] تحديث `docs/IMPLEMENTATION_LOG.md`.

---

## 8. خطة التحقق

```bash
npx tsc --build
npm run lint
npm test
```
ثم التحقق اليدوي في `/admin`: إنشاء مسار به كورسان (مسودتان)، اعتماد الكورس الأول فقط، التأكد من ظهور المسار والكورس الأول بكامل وحداته ودروسه في `/paths` واختفاء الكورس الثاني تمامًا.
