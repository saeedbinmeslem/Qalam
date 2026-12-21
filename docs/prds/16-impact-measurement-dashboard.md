# PRD-16: لوحة قياس الأثر لتجربة المتعلمين (20–30 متعلمًا)

- **المجموعة:** التميّز وإثبات الأثر للمسابقة
- **الأولوية:** استراتيجية (حاسمة لإثبات الأثر في [SPEC.md §10](file:///d:/my-projects/Qalam/docs/SPEC.md#L225-L233))
- **الاعتماديات:** يُوصى بتنفيذ `07` قبله (لأحداث المحاولات التفصيلية)، ويعمل أيضًا على الأحداث الحالية
- **الحالة:** جاهز للتنفيذ

---

## 1. المشكلة الحالية (ما يحدث الآن)

تنص وثيقة المسابقة ([SPEC.md §10](file:///d:/my-projects/Qalam/docs/SPEC.md#L225-L233)) على أن إثبات الأثر هو العنصر الحاسم في التقييم:
- مقارنة مجموعتين: **(أ) قوائم يوتيوب وحدها** مقابل **(ب) منصة قلم**.
- قياس: اختبار قبلي وبعدي موحّد، نسبة إكمال المسار، الوقت المستغرق، رضا المتعلم، وتأثير قرارات الوكيل.
- الجملة المستهدفة للعرض: *«رفع نسبة إكمال المسار من X% إلى Y%»*.

**الوضع الحالي:** الأحداث تُسجّل في `learning_events` (مع RLS تحصر القراءة بكل مستخدم لنفسه فقط في [002_lesson_order_and_events.sql](file:///d:/my-projects/Qalam/packages/infrastructure/src/persistence/migrations/002_lesson_order_and_events.sql#L23-L27))، لكن:
1. لا توجد أي **صفحة إدارية (`/admin/impact`)** تحسب المؤشرات الإجمالية عبر كل المتعلمين.
2. لا توجد طريقة لتحديد **مجموعة كل مشارك** (قلم / ضابطة / متعلم عام) أو تسجيل **درجة الاختبار القبلي/البعدي ورضا المتعلم**.
3. لا توجد إمكانية لتصدير البيانات المجمّعة (CSV) **مجهّلة الهوية** لتضمينها في تقرير المسابقة وعرض الحكّام.

---

## 2. السبب الجذري

تم بناء جدول `learning_events` لقياس الأثر منذ المرحلة 0، لكن لم يُبنَ بعد قارئ الأحداث الإداري (`AdminEventReaderPort`) ولا نماذج الدراسة التجريبية (`StudyCohort`) ولا صفحة `/admin/impact`.

---

## 3. الحل المناسب

### أ) قاعدة البيانات (`010_study_cohorts.sql` أو الرقم التالي المتاح)
إنشاء جدول صغير اختياري ومبسّط للتجربة (يحترم الخصوصية — الحد الأدنى من البيانات):
- `study_participants`:
  - `user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
  - `cohort TEXT CHECK (cohort IN ('qalam', 'control', 'organic')) DEFAULT 'organic'`
  - `pre_test_score NUMERIC` (اختياري)
  - `post_test_score NUMERIC` (اختياري)
  - `satisfaction_rating INT CHECK (satisfaction_rating BETWEEN 1 AND 5)` (اختياري)
  - `notes TEXT`
  - RLS: للمدير فقط عبر `service_role` على الخادم.

### ب) Domain (`packages/domain/src/services/impact-metrics.ts`)
- دوال نقية ومختبرة بالكامل تحسب من الأحداث + المسارات + المشاركين:
  - إجمالي المتعلمين النشطين (والتوزيع حسب المجموعة).
  - **نسبة إكمال المسار** (متوسط + وسيط، منفصلًا لكل مجموعة؛ والدروس المتخطاة بالتشخيصي تُعرَض منفصلة ولا تُحتسب «مكتملة» كما في [path-progress.ts](file:///d:/my-projects/Qalam/packages/domain/src/services/path-progress.ts#L14)).
  - **متوسط درجة الاختبارات القصيرة** (أول محاولة vs آخر محاولة لقياس التحسّن).
  - **توزيع قرارات الوكيل** (`proceed`, `retake_quiz`, `review_lesson`, `alternative_lesson`, `spaced_review`) ونسبة المتعلمين الذين تحسّنت نتيجتهم بعد قرار المراجعة!
  - **الوقت الموفَّر بالتشخيصي** (عدد الدروس المتخطاة).
  - **مقارنة الاختبار القبلي/البعدي** بين `qalam` و`control` (وملاحظة صريحة عند صغر العينة حتى لا يُبالغ في الادعاء!).
  - **مؤشر رضا المتعلم** (متوسط التقييم 1–5).

### ج) Application (`packages/application`)
- منفذ `AdminAnalyticsRepositoryPort`:
  - `listAllEvents(filter?)` (مجمّعة وبلا تسريب بريد أو بيانات شخصية للعموم).
  - `listParticipants()` / `upsertParticipant(...)`.
- حالات استخدام إدارية (محمية بـ `requireAdmin`):
  - `GetImpactReportUseCase`.
  - `SaveStudyParticipantUseCase`.
  - `ExportImpactCsvUseCase` (تصدير مجهّل الهوية: `participant_01`, `cohort`, `completion_percent`, ...).

### د) Infrastructure (`packages/infrastructure`)
- محوّل Supabase يقرأ بمفتاح الخدمة على الخادم فقط + محوّل بالذاكرة للتطوير والاختبارات.

### هـ) Presentation (`apps/web`)
- صفحة جديدة `/admin/impact` (تُضاف في `admin-nav.tsx`):
  - بطاقات مؤشرات رئيسية (المشاركون، متوسط الإكمال، التحسّن بعد المراجعة، الوقت الموفَّر بالتشخيصي، الرضا).
  - جدول مقارنة واضح: مجموعة **قلم** vs مجموعة **قوائم يوتيوب**.
  - عرض توزيع قرارات الوكيل.
  - نموذج سريع لإدخال/تحديث مجموعة مشارك ودرجته القبلية/البعدية (بمعرّف مختصر).
  - زر **«تصدير CSV مجهّل الهوية»**.
- عرض ملاحظة الصدق العلمي في أعلى التقرير: الأرقام تُعرض كما هي دون تجميل (`SPEC.md` §10).

---

## 4. خارج النطاق (Non-goals)

- عرض بيانات أي متعلم للعامة أو ربط الإحصاءات بأسماء/إيميلات في التصدير.
- أداة إحصاء متقدمة (R/Python) — يكفي CSV نظيف يمكن تحليله لاحقًا لأي اختبارات دلالة.

---

## 5. الملفات المتأثرة

- `packages/domain/src/services/impact-metrics.ts` (جديد + `impact-metrics.test.ts`)
- `packages/application/src/ports/admin-analytics.port.ts` (جديد)
- `packages/application/src/use-cases/admin/admin-impact.usecases.ts` (جديد + اختبارات)
- `packages/infrastructure/src/persistence/migrations/010_study_cohorts.sql` (أو الرقم المتاح)
- `packages/infrastructure/src/persistence/supabase-admin-analytics.ts` + in-memory fake
- `apps/web/src/composition/admin.ts`
- `apps/web/src/components/admin-nav.tsx`
- `apps/web/src/app/admin/impact/page.tsx` + `apps/web/src/app/api/admin/impact-export/route.ts`
- `docs/IMPLEMENTATION_LOG.md`

---

## 6. معايير القبول (Acceptance Criteria)

- [ ] `/admin/impact` محمية بـ `requireAdmin` ولا يستطيع أي غير مدير الوصول إليها أو لملف CSV.
- [ ] الفصل التام بين الدروس المكتملة فعلًا والدروس المتخطاة تشخيصيًا (لا تضخيم لنسب الإكمال).
- [ ] حساب التحسّن بعد قرارات المراجعة/البديل والوقت الموفَّر بالتشخيصي بدقة ومُغطّى باختبارات وحدة.
- [ ] مقارنة واضحة بين `qalam` و`control`، مع تنبيه صريح عند صغر حجم العينة.
- [ ] تصدير CSV مجهّل الهوية بالكامل (بلا بريد إلكتروني أو معرّف شخصي مباشر).
- [ ] نجاح `npx tsc --build` و`npm run lint` و`npm test` وتحديث `docs/IMPLEMENTATION_LOG.md`.

---

## 7. خطة التحقق

```bash
npx tsc --build
npm run lint
npm test
```
اختبار يدوي بأحداث تجريبية لمشاركين وهميين (مجموعة `qalam` ومجموعة `control`) والتأكد من تطابق الأرقام في `/admin/impact` وفي ملف CSV المصدَّر.
