# PRD-13: تطوير «اسأل قلم» إلى معلم حواري متصل بالوكيل وأخطاء الاختبار

- **المجموعة:** الذكاء والوكيل الاستباقي
- **الأولوية:** متوسطة (الدفعة الثالثة: يناير–مارس 2027)
- **الاعتماديات:** يُوصى بتنفيذ `07` (سجل الإجابات الخاطئة) و`09` (مساحة الدرس المنقسمة) قبله
- **الحالة:** جاهز للتنفيذ

---

## 1. المشكلة الحالية (ما يحدث الآن)

في التنفيذ الحالي ([`ask-qalam.tsx`](file:///d:/my-projects/Qalam/apps/web/src/components/ask-qalam.tsx) و[`ask-lesson.usecase.ts`](file:///d:/my-projects/Qalam/packages/application/src/use-cases/ask-lesson.usecase.ts)):
1. **سؤال واحد فقط:** كل سؤال جديد يمسح السؤال والإجابة السابقين (لا يمكن المتابعة بـ «لم أفهم، أعطني مثالًا أبسط»).
2. **لا توجد أزرار مساعدة سريعة:** المتعلم قد لا يعرف كيف يصوغ سؤاله (مثل: شرح بمثال، تبسيط، اختبرني في نقطة، أو ترجمة المصطلح التقني بالإنجليزية).
3. **منفصل تمامًا عن أخطاء المتعلم:** لا يعرف «اسأل قلم» أي أسئلة أخطأ فيها الطالب في اختبار الدرس.
4. **منفصل عن الوكيل وقياس الأثر:** `AskLessonUseCase` لا يسجّل أي حدث (`learning_events`)، فلا يعلم الوكيل ولا المالك أكثر النقاط التي تحيّر المتعلمين!

---

## 2. السبب الجذري

صُمّم `AskLessonUseCase` كنسخة أولى سريعة (`stateless single-turn`) دون تمرير سياق المحادثة أو أخطاء الاختبار ودون تسجيل أحداث.

---

## 3. الحل المناسب

### أ) Domain (`packages/domain/src/value-objects/learning-event.ts`)
- إضافة نوع حدث جديد: `'lesson_question_asked'` في `LEARNING_EVENT_TYPES`.
  - الحقول داخل `payload`: `{ pathId, lessonId, grounded, atSeconds?, hadHistory: boolean }` (**بدون تخزين نص السؤال الخاص إن أردنا حدًا أدنى من البيانات، أو يُخزَّن نصه إن وافق المالك لتحليل نقاط اللبس** — راجع قسم القرارات أدناه).

### ب) Application (`packages/application/src/use-cases/ask-lesson.usecase.ts`)
- توسيع الطلب ليقبل:
  - `userId?: string` (لتسجيل الحدث وجلب آخر أخطاء المتعلم اختياريًا).
  - `history?: Array<{ role: 'user' | 'assistant'; content: string }>` (آخر **6 رسائل** فقط لتقليل استهلاك التوكنات، مع التحقق من الحد الأقصى لطول كل رسالة).
  - `quickIntent?: 'explain_simply' | 'give_example' | 'quiz_me' | 'english_terms'`.
  - `wrongQuizSummary?: string[]` (تُجلب داخليًا من `EventReaderPort` + `QuestionRepositoryPort` إن وُجد `attempt_submitted` بأخطاء وفق `PRD-07`).
- **الإبقاء على قاعدة منع الهلوسة الصارمة:** يجيب من مادة الدرس فقط (`summary`, `notes`, `studyGuide` + المقطع الزمني القريب إن توفر من `PRD-12`)، ويعيد `grounded: false` بصدق عند نقص المادة.
- التحقق بمخطط JSON كما هو حاليًا (وإضافة حقل اختياري `followUps: string[]` لاقتراح سؤالين للمتابعة!).
- تسجيل حدث `lesson_question_asked` بعد كل إجابة ناجحة (فشل التسجيل لا يمنع عرض الإجابة).

### ج) Presentation (`apps/web/src/components/ask-qalam.tsx` و`ask-action.ts`)
- **عرض محادثة متكاملة** (سجل الرسائل، مع مؤشر تفكير قلم واضح، وزر «محادثة جديدة»).
- **أزرار سريعة (Quick Chips)** فوق/تحت مربع الإدخال:
  - «بسّط لي أكثر»
  - «أعطني مثالًا عمليًا»
  - «اختبرني بسؤال»
  - «المصطلحات بالإنجليزية»
- إن كانت للمتعلم أسئلة أخطأ فيها في آخر محاولة: شريط صغير **«أخطأتَ في سؤالين — اسأل قلم عنهما»**.
- عرض اقتراحات المتابعة (`followUps`) كأزرار قابلة للضغط.

---

## 4. خارج النطاق (Non-goals)

- بناء محادثة عامة خارج سياق الدرس (قلم مرتبط بمادة الدرس دائمًا).
- تخزين سجل المحادثة في جدول SQL جديد الآن (يبقى في حالة العميل/`sessionStorage` مع تسجيل أحداث `lesson_question_asked` فقط؛ ويمكن لاحقًا حفظه لو احتجنا استمراريته بين الأجهزة).

---

## 5. قرار يُؤكَّد قبل التنفيذ

- خصوصية أسئلة المتعلمين (`SPEC.md` §9 ينص على الحد الأدنى من البيانات): هل نسجّل في `lesson_question_asked` البيانات الوصفية فقط (`lessonId, grounded, quickIntent`) أم نص السؤال أيضًا لتمكين المالك من تحسين الدروس؟ *(الموصى به: البيانات الوصفية فقط افتراضيًا).*

---

## 6. الملفات المتأثرة

- `packages/domain/src/value-objects/learning-event.ts`
- `packages/application/src/use-cases/ask-lesson.usecase.ts` (+ تحديث `ask-lesson.usecase.test.ts`)
- `apps/web/src/composition/container.ts` (تمرير `events` / `questions` إلى `AskLessonUseCase`)
- `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/ask-action.ts`
- `apps/web/src/components/ask-qalam.tsx`
- `docs/IMPLEMENTATION_LOG.md`

---

## 7. معايير القبول (Acceptance Criteria)

- [ ] دعم محادثة متعددة الأدوار (آخر 6 رسائل تُمرّر للنموذج مع حد أقصى لطول الإدخال).
- [ ] عمل الأزرار السريعة الـ 4 (`بسّط لي`، `مثال`، `اختبرني`، `المصطلحات بالإنجليزية`) وزر «محادثة جديدة».
- [ ] بقاء قاعدة `grounded` ومنع الهلوسة مطبقة بصرامة في كل دور من المحادثة.
- [ ] تسجيل حدث `lesson_question_asked` لكل استعلام ناجح دون تعطيل الإجابة إذا تعذّر التسجيل.
- [ ] عند وجود أخطاء في آخر اختبار للدرس (بعد `PRD-07`)، يستطيع المتعلم الضغط لسؤال قلم عنها مباشرة مع تمرير سياق الخطأ.
- [ ] نجاح `npx tsc --build` و`npm run lint` و`npm test` وتحديث `docs/IMPLEMENTATION_LOG.md`.

---

## 8. خطة التحقق

```bash
npx tsc --build
npm run lint
npm test
```
اختبار يدوي مع مزوّد LLM فعلي: اسأل سؤالًا، اطلب مثالًا متابعًا («أعطني مثالًا أبسط»)، ثم اطرح سؤالًا خارج الدرس وتأكد من إرجاع `grounded: false` بصدق.
