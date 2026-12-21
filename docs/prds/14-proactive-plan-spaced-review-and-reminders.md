# PRD-14: دمج المراجعة المتباعدة في «خطة اليوم» وكشف الانقطاع وتذكيرات البريد (Resend)

- **المجموعة:** الذكاء والوكيل الاستباقي
- **الأولوية:** متوسطة (الدفعة الثالثة: يناير–مارس 2027)
- **الاعتماديات:** يُوصى بتنفيذ `05` (عتبة النجاح) و`08` (صفحة «اليوم») قبله
- **الحالة:** جاهز للتنفيذ

---

## 1. المشكلة الحالية (ما يحدث الآن)

1. **انفصال الوكيل عن الخطة اليومية:** قواعد `spaced_review`, `review_lesson`, و`alternative_lesson` في [`learning-agent-rules.ts`](file:///d:/my-projects/Qalam/packages/domain/src/services/learning-agent-rules.ts) تظهر في `/dashboard` و`/review` وصفحة المسار، لكنها **لا تظهر إطلاقًا داخل «خطة اليوم»** في [`plan/page.tsx`](file:///d:/my-projects/Qalam/apps/web/src/app/plan/page.tsx)!
2. **خطة بلا تقويم فعلي:** [`study-plan.ts`](file:///d:/my-projects/Qalam/packages/domain/src/services/study-plan.ts) يحسب `today` كأول يوم فيه درس غير منجز (`buildPlanDays`) دون تواريخ حقيقية ولا حساب لعدد أيام الانقطاع.
3. **غياب الاستباقية (Proactive Agent):** مجلد [`packages/infrastructure/src/notifications`](file:///d:/my-projects/Qalam/packages/infrastructure/src/notifications) فارغ (`.gitkeep` فقط)، فلا توجد تذكيرات بريدية (**Resend — محسوم في `SPEC.md`**) ولا كشف انقطاع ولا ملخص أسبوعي!

---

## 2. السبب الجذري

أُنجزت المراجعة المتباعدة (`spaced_review`) والخطة الشخصية (`study-plan.ts`) في خطوتين منفصلتين دون ربطهما، كما لم يُبنَ محوّل Resend ومهمة التذكير المجدولة بعد.

---

## 3. الحل المناسب

### أ) دمج المراجعات المتباعدة في «خطة اليوم» (Domain + Application)
- في [`study-plan.ts`](file:///d:/my-projects/Qalam/packages/domain/src/services/study-plan.ts) أو عبر دالة نقية جديدة في Domain `buildTodayAgenda(...)`:
  - تستقبل `plan.today` + قرار `LearningAgent` / قائمة كل الدروس المستحقة للمراجعة المتباعدة (`REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30]`).
  - تخصّص أول `5–10` دقائق من اليوم لـ **«مراجعات مستحقة قبل الدرس الجديد»** (بحد أقصى 3 مراجعات يوميًا لتجنب التراكم).
  - تحدّد **«انقطاعًا» (`inactivityDays`)** اعتمادًا على تاريخ آخر حدث تعلّمي (`lesson_completed` / `attempt_submitted` / `lesson_opened`).
- عند `inactivityDays >= 3`:
  - إعادة جدولة هادئة (تخفيف اليوم الأول عند العودة إلى درس واحد قصير أو مراجعة سريعة، مع رسالة داعمة: *«غبتَ 4 أيام — خفّفنا لك خطة اليوم لتعود بسلاسة بلا تراكم»*).
  - تسجيل `plan_decision` بسببه للشفافية.

### ب) التذكيرات البريدية (Resend) والملخص الأسبوعي
1. **Application Port:** `packages/application/src/ports/notifier.port.ts` (`sendEmail({ to, subject, html, text })`).
2. **Infrastructure Adapter:** `packages/infrastructure/src/notifications/resend-notifier.ts` + fake adapter للاختبار.
   - يستخدم متغيرات البيئة: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `CRON_SECRET`.
3. **Use Case:** `SendStudyRemindersUseCase` في `packages/application/src/use-cases/reminders.usecases.ts`:
   - يفحص المتعلمين الذين فعّلوا التذكيرات فقط (Opt-in في `/profile` أو إعداد واضح احترامًا للخصوصية!).
   - يرسل **بريدًا واحدًا مختصرًا فقط** في إحدى حالتين (بحد أقصى تذكير كل 48 ساعة — لا إزعاج!):
     1. **مراجعة متباعدة مستحقة** (`spaced_review`).
     2. **انقطاع 3 أيام أو أكثر** مع رابط مباشر لدرس العودة السريع.
   - **ملخص أسبوعي:** عدد الدروس المكتملة، المفاهيم المتقنة، متوسط الاختبارات، وخطوة الأسبوع القادم.
4. **مسار Cron آمن:** `apps/web/src/app/api/cron/reminders/route.ts` محمي بـ `Authorization: Bearer ${CRON_SECRET}` ويُضبط في `apps/web/vercel.json`.

### ج) التحكم من صفحة الحساب (`/profile`)
- خيار بسيط: تفعيل/إيقاف تذكيرات البريد والملخص الأسبوعي (مخزَّن كإعداد أو في `learners`/جدول بسيط مع هجرة SQL نظيفة `010_reminder_preferences.sql`).

### د) العرض في `/plan` (و`/dashboard` إن وُجدت `PRD-08`)
- داخل بطاقة «خطة اليوم»: قسم علوي **«ابدأ بهذه المراجعة (دقائق قليلة)»** قبل دروس اليوم الجديدة.
- عند الانقطاع: شريط هادئ يعرض رسالة العودة السلسة مع زر «أعد جدولة خطتي».

---

## 4. خارج النطاق (Non-goals)

- إشعارات تيليجرام أو SMS أو Push (المحسوم في `SPEC.md`: بريد عبر **Resend** فقط).
- تشغيل خدمة C++ `services/spaced-repetition` الآن (تبقى TypeScript إلى أن يرتفع عدد المتعلمين).

---

## 5. الملفات المتأثرة

- `packages/domain/src/services/learning-agent-rules.ts` (تصدير دالة ترجع كل المراجعات المستحقة وليس الأشد تأخرًا فقط)
- `packages/domain/src/services/study-plan.ts` (أو خدمة نطاق `today-agenda.ts` + اختبارات)
- `packages/application/src/ports/notifier.port.ts` (جديد)
- `packages/application/src/use-cases/reminders.usecases.ts` (جديد + اختبارات)
- `packages/application/src/use-cases/personal-plan.usecases.ts` (إرفاق المراجعات المستحقة وأيام الانقطاع في `GetPersonalPlanUseCase`)
- `packages/infrastructure/src/notifications/resend-notifier.ts` (جديد + fake + اختبار)
- `packages/infrastructure/src/persistence/migrations/010_reminder_preferences.sql` (جديد)
- `apps/web/src/app/api/cron/reminders/route.ts` (جديد) + `apps/web/vercel.json`
- `apps/web/src/app/plan/page.tsx` + `apps/web/src/app/profile/page.tsx`
- `.env.example` (إضافة `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `CRON_SECRET`)
- `docs/IMPLEMENTATION_LOG.md`

---

## 6. معايير القبول (Acceptance Criteria)

- [ ] بطاقة «خطة اليوم» في `/plan` تعرض المراجعات المستحقة (`spaced_review`) قبل الدرس الجديد.
- [ ] عند انقطاع المتعلم ≥ 3 أيام، تظهر رسالة إعادة الجدولة الهادئة ويُخفَّف اقتراح يوم العودة.
- [ ] وجود `NotifierPort` وتنفيذ `ResendNotifier` مع تنفيذ وهمي للاختبار (بلا استدعاءات شبكة في الاختبارات).
- [ ] احترام تفضيل المتعلم (Opt-in / Opt-out) وعدم إرسال أكثر من تذكير واحد خلال 48 ساعة.
- [ ] مسار `/api/cron/reminders` يرفض أي طلب بلا `CRON_SECRET` صحيح (`401`).
- [ ] نجاح `npx tsc --build` و`npm run lint` و`npm test` وتحديث `docs/IMPLEMENTATION_LOG.md`.

---

## 7. خطة التحقق

```bash
npx tsc --build
npm run lint
npm test
```
اختبار منطق المراجعة والانقطاع بأحداث افتراضية وتواريخ مزوّرة (`ClockPort`)، والتحقق يدويًا من عرض المراجعات المستحقة داخل `/plan`، ثم تجربة إرسال بريد حقيقي لحساب المالك فقط عبر `Resend`.
