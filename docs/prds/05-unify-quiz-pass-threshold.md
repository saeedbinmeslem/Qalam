# PRD-05: توحيد عتبة النجاح في الاختبارات القصيرة (`QUIZ_PASS_PERCENT`)

- **المجموعة:** منطق التقييم والتقدم
- **الأولوية:** عالية
- **الاعتماديات:** لا يوجد (مستقل وسريع)
- **الحالة:** جاهز للتنفيذ

---

## 1. المشكلة الحالية (ما يحدث الآن)

توجد عتبتان متناقضتان لاعتبار المتعلم «ناجحًا» في اختبار الدرس:
- في **وكيل التعلّم** ([learning-agent-rules.ts](file:///d:/my-projects/Qalam/packages/domain/src/services/learning-agent-rules.ts#L23)): `QUIZ_PASS_PERCENT = 70`.
- في **صفحة المراجعة** ([review/page.tsx](file:///d:/my-projects/Qalam/apps/web/src/app/review/page.tsx#L15)): `const WEAK_PERCENT = 60;`.
- في **صفحة نتيجة الاختبار** ([quiz/page.tsx](file:///d:/my-projects/Qalam/apps/web/src/app/paths/%5BpathId%5D/lessons/%5BlessonId%5D/quiz/page.tsx#L57)): `result.percent >= 60` تعرض رسالة «جيد. راجع الأسئلة الخاطئة قبل أن تنتقل.».

النتيجة: لو حصل متعلم على **65%**، لا يظهر الدرس في قائمة «دروس نتيجتها أقل من 60%» في `/review`، ورسالة النتيجة تطمئنه، لكن الوكيل يُعدّه راسبًا ويمنعه من التقدم ويطلب منه إعادة الاختبار!

---

## 2. السبب الجذري

تكرار الرقم الثابت (`60`) داخل ملفات العرض (`Presentation`) بدل استيراد الثابت الرسمي من `Domain` (`QUIZ_PASS_PERCENT`).

---

## 3. الحل المناسب

1. **فحص كل المواضع** التي تقارن نسبة الاختبار بأرقام ثابتة (`60`, `70`, `WEAK_PERCENT`, `PASS_PERCENT`) داخل `packages/` و`apps/web/src/`.
2. **التأكد من تصدير `QUIZ_PASS_PERCENT`** من `packages/domain/src/index.ts`.
3. **استبدال كل العتبات المكرّرة بـ `QUIZ_PASS_PERCENT`:**
   - في [review/page.tsx](file:///d:/my-projects/Qalam/apps/web/src/app/review/page.tsx): حذف `WEAK_PERCENT = 60` واستخدام `QUIZ_PASS_PERCENT` في الشرط والعنوان («دروس نتيجتها أقل من 70%»).
   - في [quiz/page.tsx](file:///d:/my-projects/Qalam/apps/web/src/app/paths/%5BpathId%5D/lessons/%5BlessonId%5D/quiz/page.tsx#L55-L59):
     - `100%`: ممتاز! أتقنتَ هذا الدرس.
     - `>= QUIZ_PASS_PERCENT`: اجتزتَ الاختبار! يمكنك المتابعة للدرس التالي (مع مراجعة أي خطأ).
     - `< QUIZ_PASS_PERCENT`: لم تبلغ درجة الاجتياز (`${QUIZ_PASS_PERCENT}%`). راجع الدرس أو الأسئلة الخاطئة وأعد المحاولة.
   - *(مراجعة `student-achievements.ts` إن كانت فيه عتبة نجاح أخرى لتوحيدها كذلك.)*

---

## 4. خارج النطاق (Non-goals)

- تغيير قيمة `QUIZ_PASS_PERCENT` نفسها (تبقى `70` ما لم يطلب المالك رقمًا آخر).
- تغيير تدفق ما بعد الاختبار أو أزرار الوكيل (**PRD-06**).

---

## 5. الملفات المتأثرة

- `apps/web/src/app/review/page.tsx`
- `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/quiz/page.tsx`
- `packages/domain/src/services/student-achievements.ts` (فحص فقط وتوحيد إن وُجدت عتبة مكرّرة)
- `packages/domain/src/index.ts` (تصدير `QUIZ_PASS_PERCENT` إن لم يكن مُصدَّرًا)
- `docs/IMPLEMENTATION_LOG.md`

---

## 6. معايير القبول (Acceptance Criteria)

- [ ] لا توجد قيمة `60` ثابتة لتحديد النجاح/الضعف في الاختبارات بأي صفحة من صفحات `apps/web`.
- [ ] كل الرسائل والشروط في `/review` و`/quiz` تستعمل `QUIZ_PASS_PERCENT` (`70%`) من `@qalam/domain`.
- [ ] درجة `65%` تُصنَّف الآن بوضوح «تحتاج مراجعة / لم تجتز» في النتيجة وفي `/review` ولدى الوكيل.
- [ ] نجاح `npx tsc --build` و`npm run lint` و`npm test` وتحديث `docs/IMPLEMENTATION_LOG.md`.

---

## 7. خطة التحقق

```bash
rg "WEAK_PERCENT|>= 60|< 60" apps/web/src packages/
npx tsc --build
npm run lint
npm test
```
