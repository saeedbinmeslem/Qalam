# فهرس وثائق المتطلبات (PRDs) — إصلاح وتطوير منصة قلم

يحتوي هذا المجلد على **16 وثيقة متطلبات (PRD)** مستقلة وجاهزة للتنفيذ، بحيث يمكن تنفيذ كل مشكلة في محادثة مستقلة.

> **كيف تبدأ محادثة جديدة لحل أي مشكلة؟**
> افتح محادثة جديدة داخل المشروع وأرسل:
> ```text
> اقرأ docs/prds/<اسم-الملف>.md ونفّذه كاملًا مع الالتزام بـ CLAUDE.md وتحديث docs/IMPLEMENTATION_LOG.md.
> ```

---

## جدول المشكلات الـ 16

| # | الملف | المشكلة | المجموعة | الأولوية | يعتمد على |
|---:|---|---|---|---|---|
| 01 | [01-hierarchical-publishing.md](file:///d:/my-projects/Qalam/docs/prds/01-hierarchical-publishing.md) | الاعتماد مستقل لكل مستوى (لا يعتمد ما قبله ولا ما تحته) | الاعتماد والنشر | عاجلة جدًا | — |
| 02 | [02-hide-empty-published-containers.md](file:///d:/my-projects/Qalam/docs/prds/02-hide-empty-published-containers.md) | ظهور بطاقات مسار أو كورس أو وحدة فارغة للمتعلم | الاعتماد والنشر | عاجلة جدًا | `01` (موصى به) |
| 03 | [03-unify-admin-approval-ux.md](file:///d:/my-projects/Qalam/docs/prds/03-unify-admin-approval-ux.md) | تضارب أزرار الاعتماد وازدواجية المراجعة البشرية واختلاف العدّاد | الاعتماد والنشر | عاجلة جدًا | `01` |
| 04 | [04-published-path-repository-guard.md](file:///d:/my-projects/Qalam/docs/prds/04-published-path-repository-guard.md) | تسرّب المسودات وغير المعتمد إلى 5 أجزاء من واجهة المتعلم | الاعتماد والنشر | عاجلة جدًا | — |
| 05 | [05-unify-quiz-pass-threshold.md](file:///d:/my-projects/Qalam/docs/prds/05-unify-quiz-pass-threshold.md) | تعارض عتبة النجاح بين الوكيل (`70%`) والواجهة (`60%`) | التقييم والتقدم | عالية | — |
| 06 | [06-link-completion-to-mastery-and-agent-cta.md](file:///d:/my-projects/Qalam/docs/prds/06-link-completion-to-mastery-and-agent-cta.md) | انفصال زر الإكمال عن الفهم وغياب قرار الوكيل في صفحة نتيجة الاختبار | التقييم والتقدم | عالية | `05` |
| 07 | [07-persist-quiz-attempts-server-side.md](file:///d:/my-projects/Qalam/docs/prds/07-persist-quiz-attempts-server-side.md) | تمرير إجابات الاختبار في الرابط (`?a=...`) بدل حفظها في الخادم | التقييم والتقدم | عالية | — |
| 08 | [08-navigation-and-today-hub.md](file:///d:/my-projects/Qalam/docs/prds/08-navigation-and-today-hub.md) | تشتّت التنقل (7 روابط) وغياب «اليوم» كمركز موحّد وتوجيه الرئيسية | تجربة المستخدم | عالية | — |
| 09 | [09-lesson-split-workspace.md](file:///d:/my-projects/Qalam/docs/prds/09-lesson-split-workspace.md) | غرفة الدرس بتمرير رأسي طويل يفصل الفيديو عن الأدوات | تجربة المستخدم | عالية | `06` (موصى به) |
| 10 | [10-diagnostic-step-by-step-and-dont-know.md](file:///d:/my-projects/Qalam/docs/prds/10-diagnostic-step-by-step-and-dont-know.md) | التشخيصي في صفحة طويلة بلا زر «لا أعرف» ولا عرض الوقت الموفَّر | تجربة المستخدم | عالية | — |
| 11 | [11-fix-outdated-auth-copy.md](file:///d:/my-projects/Qalam/docs/prds/11-fix-outdated-auth-copy.md) | نص قديم خاطئ في `/dashboard` («بلا كلمة مرور») | تجربة المستخدم | سريعة | — |
| 12 | [12-youtube-iframe-api-and-timestamps.md](file:///d:/my-projects/Qalam/docs/prds/12-youtube-iframe-api-and-timestamps.md) | مشغّل فيديو ساكن بلا ربط بالطوابع الزمنية أو حفظ موضع المشاهدة | الذكاء والوكيل | متوسطة | `09` (موصى به) |
| 13 | [13-conversational-ask-qalam.md](file:///d:/my-projects/Qalam/docs/prds/13-conversational-ask-qalam.md) | «اسأل قلم» أحادي السؤال ومنفصل عن أخطاء الطالب والوكيل | الذكاء والوكيل | متوسطة | `07` و`09` (موصى به) |
| 14 | [14-proactive-plan-spaced-review-and-reminders.md](file:///d:/my-projects/Qalam/docs/prds/14-proactive-plan-spaced-review-and-reminders.md) | انفصال المراجعة المتباعدة والوكيل عن «خطة اليوم» وغياب التذكيرات وكشف الانقطاع | الذكاء والوكيل | متوسطة | `05` و`08` (موصى به) |
| 15 | [15-practice-evaluator-mvp.md](file:///d:/my-projects/Qalam/docs/prds/15-practice-evaluator-mvp.md) | التمارين العملية غير منفّذة بعد (`services/evaluator`) | المسابقة والأثر | استراتيجية | — |
| 16 | [16-impact-measurement-dashboard.md](file:///d:/my-projects/Qalam/docs/prds/16-impact-measurement-dashboard.md) | غياب لوحة قياس الأثر لتجربة 20–30 متعلمًا | المسابقة والأثر | استراتيجية | `07` (موصى به) |

---

## ترتيب التنفيذ الموصى به (بحسب جدول المسابقة)

1. **الدفعة الأولى (الآن — حرجة):** `01` ← `02` ← `03` ← `04` *(ويمكن تنفيذ `04` و`05` و`11` فورًا بالتوازي في محادثات مستقلة)*
2. **الدفعة الثانية (قبل إغلاق تسجيل يناير 2027):** `05` ← `06` ← `07` ← `08` ← `09` ← `10` ← `11`
3. **الدفعة الثالثة (يناير–مارس 2027):** `12` ← `13` ← `14`
4. **الدفعة الرابعة (مارس–مايو 2027):** `15` ← `16`

---

## قاعدة عامة لكل المحادثات

- الالتزام الصارم بـ **Clean Architecture** (`Presentation → Application → Domain`، و`Infrastructure` تنفّذ المنافذ).
- بعد تعديل `packages/*` شغّل `npx tsc --build` قبل الاختبارات أو بناء الواجهة.
- شغّل `npm test` أو اختبارات Vitest المتأثرة وفحص ESLint، ولا تغيّر ملفات خارج نطاق الـ PRD إلا عند الضرورة القصوى.
- حدّث `docs/IMPLEMENTATION_LOG.md` بعد إنجاز كل PRD.
