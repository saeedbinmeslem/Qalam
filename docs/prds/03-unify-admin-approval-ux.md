# PRD-03: توحيد تجربة الاعتماد والمراجعة البشرية في لوحة التحكم

- **المجموعة:** نظام الاعتماد والنشر
- **الأولوية:** عاجلة جدًا
- **الاعتماديات:** يعتمد على `01` (الاعتماد الهرمي)
- **الحالة:** جاهز للتنفيذ

---

## 1. المشكلة الحالية (ما يحدث الآن)

في لوحة التحكم توجد عدة تناقضات تربك المالك عند اعتماد المحتوى:
1. **زرّان متنافسان في صفحة الكورس** ([admin-course.tsx](file:///d:/my-projects/Qalam/apps/web/src/components/admin-course.tsx#L256-L275)):
   - زر «اعتماد الكورس للنشر» (`publishCourseAction`) لا يعرض نافذة مسودات الاختبارات.
   - زر ثانٍ «اعتماد دروس الكورس (X)» (`ApproveDialog` ← `approveLessonsAction`) يقوم بمهمة شبه مطابقة مع خيار الاختبارات!
   - نفس التكرار في بطاقة الوحدة (`ModuleCard`، الأسطر 86–103).
2. **زرّان متداخلان في صفحة الدرس** ([admin/paths/[pathId]/lessons/[lessonId]/page.tsx](file:///d:/my-projects/Qalam/apps/web/src/app/admin/paths/%5BpathId%5D/lessons/%5BlessonId%5D/page.tsx#L73-L100)):
   - زر علوي «اعتماد الدرس للنشر» (`publishLessonAction`).
   - زر ثانٍ في بطاقة «المراجعة البشرية» (`setLessonReviewAction`).
3. **`Lesson.unpublish()` يمسح `reviewedByHuman`:** في [lesson.ts](file:///d:/my-projects/Qalam/packages/domain/src/entities/lesson.ts#L118-L120)، سحب نشر درس مؤقتًا يضبط `reviewedByHuman: false`، فيفقد المالك سجل أن الدرس سبق مراجعته بشريًا!
4. **تناقض عدّاد المعلّق بين صفحتين:**
   - في [admin/paths/[pathId]/page.tsx](file:///d:/my-projects/Qalam/apps/web/src/app/admin/paths/%5BpathId%5D/page.tsx#L126): `const pending = ...filter((l) => !l.reviewedByHuman).length;`
   - في [admin-course.tsx](file:///d:/my-projects/Qalam/apps/web/src/components/admin-course.tsx#L234): `const pending = ...filter((l) => !l.reviewedByHuman || !l.isPublished).length;`
5. **لا يوجد زر اعتماد مباشر على بطاقة الكورس في صفحة المسار:** البطاقة في [admin/paths/[pathId]/page.tsx](file:///d:/my-projects/Qalam/apps/web/src/app/admin/paths/%5BpathId%5D/page.tsx#L125-L156) مجرد `<Link>` يضطر المالك للدخول لكل كورس لاعتماده.
6. **ملاحظة في نافذة الاعتماد:** النص في [approve-dialog.tsx](file:///d:/my-projects/Qalam/apps/web/src/components/approve-dialog.tsx#L67-L70) لا يوضّح للمالك **ما سيُعتمد فعليًا** بعد الاعتماد الهرمي (مثل: «سيُعتمد المسار + هذا الكورس + X وحدة + Y درس، دون الكورسات الأخرى»).

---

## 2. السبب الجذري

أُضيفت ميزة `isPublished` (الهجرة 009) لاحقًا فوق نظام «المراجعة البشرية» و`ApproveDialog` الموجود أصلًا، فبقيت المساران والأزرار والعدّادات مزدوجة بدل دمجها في تدفق واحد.

---

## 3. الحل المناسب

### أ) Domain (`packages/domain/src/entities/lesson.ts`)
- **فصل المعنى بوضوح:**
  - `reviewedByHuman`: هل راجع المالك محتوى الدرس؟
  - `isPublished`: هل الدرس ظاهر للمتعلمين الآن؟
- تعديل `Lesson.unpublish()` ليضبط `{ isPublished: false }` **دون** مسح `reviewedByHuman` (يبقى محفوظًا كسجل للمراجعة السابقة).
- إبقاء `UpdateLessonUseCase` يمسح الاثنين (`reviewedByHuman: false, isPublished: false`) لأن **محتوى الدرس نفسه** تغيّر ويلزم إعادة مراجعته.
- إبقاء `Lesson.publish()` يضبط `isPublished: true` (ومراجعة بشرية `true` عند الاعتماد الصريح).

### ب) Application (`packages/application`)
- توحيد مسار الاعتماد مع الاختبارات: تمكين `approveLessonsAction` / `ApproveLessonsUseCase` (بعد `PRD-01`) من العمل كإجراء واحد لاعتماد كورس/وحدة (هرميًا) مع خيار `withQuizzes`.
- إضافة helper مشترك (أو خاصية على الكورس/الوحدة) لعدّ الدروس غير المنشورة/غير المراجعة بشرط واحد موحّد (`!l.isPublished || !l.reviewedByHuman`).

### ج) Presentation (`apps/web`)
1. **صفحة الكورس ([admin-course.tsx](file:///d:/my-projects/Qalam/apps/web/src/components/admin-course.tsx)):**
   - **زر اعتماد واحد فقط** على مستوى الكورس:
     - إن لم يكن الكورس وكل دروسه معتمدين: زر «اعتماد الكورس للنشر» يفتح `ApproveDialog` الذي يوضّح **عدد الوحدات والدروس والمسار** التي ستُعتمد (ولا يمس الكورسات المجاورة) + خانة «اعتماد مسودات الاختبارات معه» (إن وُجدت).
     - إن كان الكورس وكل دروسه معتمدين: يظهر وسم `معتمد ✓` + زر «سحب اعتماد الكورس» (مع تأكيد `ConfirmSubmit`)، وإن بقيت مسودات اختبارات يظهر زر «اعتماد الاختبارات (N)».
   - **نفس التوحيد** على مستوى `ModuleCard`.
2. **صفحة المسار ([admin/paths/[pathId]/page.tsx](file:///d:/my-projects/Qalam/apps/web/src/app/admin/paths/%5BpathId%5D/page.tsx)):**
   - فصل رابط الدخول للكورس عن شريط إجراءات البطاقة لإضافة زر **«اعتماد الكورس» / «سحب الاعتماد»** مباشرة من صفحة المسار (دون الحاجة للدخول لكل كورس).
   - توحيد عدّاد المعلّق ليطابق صفحة الكورس.
   - إضافة وسم يوضّح حالة النشر بدقة (معتمد كاملًا / معتمد جزئيًا: X من Y درس / مسودة).
3. **صفحة الدرس ([admin/paths/[pathId]/lessons/[lessonId]/page.tsx](file:///d:/my-projects/Qalam/apps/web/src/app/admin/paths/%5BpathId%5D/lessons/%5BlessonId%5D/page.tsx)):**
   - زر واحد واضح في الرأس: **«اعتماد ونشر الدرس»** / **«سحب نشر الدرس»**.
   - في بطاقة «المراجعة البشرية»: عرض الحالة بوضوح، وإتاحة سحب وسم المراجعة منفردًا فقط إن رغب المالك، مع توضيح أن سحب النشر لا يمحو سجل المراجعة.
4. **نافذة التأكيد ([approve-dialog.tsx](file:///d:/my-projects/Qalam/apps/web/src/components/approve-dialog.tsx)):**
   - نص واضح يصف الأثر الهرمي: *«سيُعتمد هذا الكورس بكل وحداته (X) ودروسه (Y)، كما سيُعتمد المسار تلقائيًا. الكورسات الأخرى لن تتأثر.»*
   - عرض أثر سحب الاعتماد بوضوح عند السحب (بما فيه احتمال سحب الأب إن لم يبقَ فيه محتوى معتمد).

---

## 4. خارج النطاق (Non-goals)

- تغيير قاعدة الاعتماد الهرمي في Domain (**PRD-01**).
- تغيير فلتر `toPublishedView()` (**PRD-02**).
- تعديل آلية اعتماد الأسئلة الفردية داخل صفحة الدرس.

---

## 5. الملفات المتأثرة

- `packages/domain/src/entities/lesson.ts` (+ `lesson.test.ts` و`publishing.test.ts`)
- `apps/web/src/components/admin-course.tsx`
- `apps/web/src/components/approve-dialog.tsx`
- `apps/web/src/app/admin/paths/[pathId]/page.tsx`
- `apps/web/src/app/admin/paths/[pathId]/courses/[courseId]/page.tsx`
- `apps/web/src/app/admin/paths/[pathId]/lessons/[lessonId]/page.tsx`
- `apps/web/src/app/admin/actions.ts`
- `docs/IMPLEMENTATION_LOG.md`

---

## 6. معايير القبول (Acceptance Criteria)

- [ ] كل كورس ووحدة في صفحة الكورس له **زر اعتماد واحد** (يعتمد هرميًا + خيار الاختبارات عبر `ApproveDialog`)، وليس زرّين منفصلين.
- [ ] `Lesson.unpublish()` يُبقي `reviewedByHuman` محفوظًا كما كان، بينما `UpdateLessonUseCase` يستمر في إسقاطهما معًا عند تعديل المحتوى.
- [ ] بطاقة الكورس في `/admin/paths/[pathId]` تتضمن زر اعتماد/سحب اعتماد مباشرًا، وعدّاد المعلّق يطابق صفحة الكورس 100%.
- [ ] صفحة `/admin/paths/[pathId]/lessons/[lessonId]` لا تحتوي على زرّين متضاربين للاعتماد والمراجعة.
- [ ] نافذة التأكيد تعرض الأثر الهرمي بوضوح (الآباء + الأبناء + عدم تأثر الإخوة).
- [ ] نجاح `npx tsc --build` و`npm run lint` و`npm test` وتحديث `docs/IMPLEMENTATION_LOG.md`.

---

## 7. خطة التحقق

```bash
npx tsc --build
npm run lint
npm test
```
فحص يدوي لصفحات: `/admin/paths/[pathId]`، `/admin/paths/[pathId]/courses/[courseId]`، و`/admin/paths/[pathId]/lessons/[lessonId]` للتأكد من وجود زر اعتماد واحد واضح وتحديث الحالة فورًا بعد الضغط.
