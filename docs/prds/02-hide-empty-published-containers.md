# PRD-02: منع ظهور بطاقات مسار أو كورس أو وحدة فارغة للمتعلم

- **المجموعة:** نظام الاعتماد والنشر
- **الأولوية:** عاجلة جدًا
- **الاعتماديات:** يُوصى بتنفيذ `01` قبله (لكن يعمل مستقلًا أيضًا كطبقة حماية)
- **الحالة:** جاهز للتنفيذ

---

## 1. المشكلة الحالية (ما يحدث الآن)

حتى لو كانت حالة النشر `isPublished: true` على مسار أو كورس أو وحدة، قد لا يوجد بداخلها أي درس معتمد (مثلًا بعد تعديل آخر درس عبر `UpdateLessonUseCase` فيسقط اعتماده تلقائيًا، أو عند إنشاء كورس/وحدة فارغة واعتمادها).

حاليًا دالة `toPublishedView()` تعيد الكائن كما هو بمصفوفة أبناء فارغة، فيظهر للمتعلم:
- **مسار** في `/paths` بعدد `0 دروس`!
- **كورس** في صفحة المسار بعدد `0 وحدات، 0 دروس`!
- **وحدة** داخل صفحة الكورس بلا أي دروس!

### المراجع في الكود الحالي
- [learning-path.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/learning-path.ts#L212-L230) (`LearningPath.toPublishedView`)
- [course.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/course.ts#L151-L167) (`Course.toPublishedView`)
- [module.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/module.ts#L152-L163) (`Module.toPublishedView`)
- [publishing.test.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/publishing.test.ts)

---

## 2. السبب الجذري

`toPublishedView()` تتحقق فقط من `if (!this.isPublished) return null;` وتصفّي الأبناء، دون التحقق من أن الناتج المصفّى ما زال يحتوي على عنصر واحد على الأقل (`length === 0`).

---

## 3. الحل المناسب

تطبيق قاعدة **عدم عرض الحاويات الفارغة** من الأسفل للأعلى داخل `toPublishedView()` في طبقة Domain فقط:

1. **`Module.toPublishedView()`** ([module.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/module.ts#L153-L163)):
   - إن كان `!this.isPublished` ← يعيد `null`.
   - صفِّ `lessons` بـ `l.isPublished`.
   - **جديد:** إن كان `publishedLessons.length === 0` ← يعيد `null`.
2. **`Course.toPublishedView()`** ([course.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/course.ts#L152-L167)):
   - إن كان `!this.isPublished` ← يعيد `null`.
   - صفِّ `modules` بـ `m.toPublishedView()`.
   - **جديد:** إن كان `publishedModules.length === 0` ← يعيد `null`.
3. **`LearningPath.toPublishedView()`** ([learning-path.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/learning-path.ts#L213-L230)):
   - إن كان `!this.isPublished` ← يعيد `null`.
   - صفِّ `courses` بـ `c.toPublishedView()`.
   - **جديد:** إن كان `publishedCourses.length === 0` ← يعيد `null`.

> **أثر مهم:** لوحة التحكم (`/admin`) تستخدم `{ onlyPublished: false }` ولا تستدعي `toPublishedView()`، لذا ستبقى كل المسارات والكورسات والوحدات الفارغة والمسودات ظاهرة للمالك كاملةً ليضيف إليها الدروس أو يعتمدها.

### التحقق من التأثيرات الجانبية
- في `GetLearnerDashboardUseCase`, `ListLearningPathsUseCase`, `SearchLessonLibraryUseCase`, `GetConceptMapUseCase`: كل هذه تستبعد القيم `null` من `toPublishedView()` بأمان.
- في `GetLearningPathUseCase` مع `{ onlyPublished: true }`: يعيد خطأ «غير موجود» (فتظهر `notFound()` في صفحة المسار) إن فرغ المسار تمامًا من الدروس المعتمدة.

---

## 4. خارج النطاق (Non-goals)

- تغيير منطق `publish()`/`unpublish()` الهرمي (**PRD-01**).
- فرض `toPublishedView()` في الـ use cases الناقصة (**PRD-04**).

---

## 5. الملفات المتأثرة

- `packages/domain/src/entities/module.ts`
- `packages/domain/src/entities/course.ts`
- `packages/domain/src/entities/learning-path.ts`
- `packages/domain/src/entities/publishing.test.ts`
- `docs/IMPLEMENTATION_LOG.md`

---

## 6. معايير القبول (Acceptance Criteria)

- [ ] وحدة `isPublished: true` لكن كل دروسها غير معتمدة ← `module.toPublishedView()` يعيد `null`.
- [ ] كورس `isPublished: true` لكن كل وحداته بلا دروس معتمدة ← `course.toPublishedView()` يعيد `null`.
- [ ] مسار `isPublished: true` لكن كل كورساته بلا دروس معتمدة ← `path.toPublishedView()` يعيد `null`.
- [ ] مسار فيه كورس واحد معتمد بدرس واحد معتمد وكورس آخر معتمد فارغ ← يعرض المسار والكورس الأول فقط.
- [ ] لوحة التحكم `/admin` لا تتأثر وتواصل عرض كل العناصر الفارغة والمسودات.
- [ ] تحديث اختبارات `publishing.test.ts` لتطابق السلوك الجديد.
- [ ] نجاح `npx tsc --build` و`npm run lint` و`npm test` وتحديث `docs/IMPLEMENTATION_LOG.md`.

---

## 7. خطة التحقق

```bash
npx tsc --build
npm run lint
npm test
```
