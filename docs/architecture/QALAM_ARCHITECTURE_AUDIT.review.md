# التقرير المعماري الشامل لمنصة قلم (Qalam) — مراجعة تدقيق مستقلة

> [!IMPORTANT]
> **تنبيه بشأن ملف التقرير:** تم العثور على تقرير سابق في المسار `docs/architecture/QALAM_ARCHITECTURE_AUDIT.md` (بحجم `100,695` بايت، غير مُتتبَّع في git). التزامًا بقواعد مهارة `qalam-architecture-auditor` (عدم الكتابة فوق تقرير سابق بصمت)، تم **الحفاظ على التقرير السابق دون أي تعديل** وإنشاء هذه النسخة المستقلة في:
> `docs/architecture/QALAM_ARCHITECTURE_AUDIT.review.md`
>
> تم إعداد هذا التقرير **بقراءة مباشرة ومستقلة للكود الفعلي فقط** دون الاعتماد على التقرير السابق أو على أسماء الملفات.

**تاريخ التدقيق:** 2026-12-28  
**نوع العملية:** تدقيق معماري للقراءة فقط (Read-Only Evidence-Based Architecture Audit)  
**الفرع المرصود:** `main` (آخر التزام: `56fed52 Fix learning path deletion FK violation on quiz_questions`)  
**مفاتيح درجات الثقة المستخدمة في التقرير:**
- **Verified (متحقَّق):** مدعوم مباشرةً بكود أو مخطط SQL أو ملف إعداد تم فتحه وفحصه.
- **Strong inference (استنتاج قوي):** مدعوم بعدة مسارات كود مترابطة، لكنه غير مصاغ صراحةً في موضع واحد.
- **Recommendation (توصية):** مقترح مستقبلي وليس سلوكًا حاليًا في النظام.
- **Unknown (غير معروف / غير متحقَّق):** لا توجد أدلة كافية في المستودع لإثباته.

---

## 1. Executive Summary — الملخص التنفيذي

منصة **قلم (Qalam)** هي Monorepo بـ `npm workspaces` تتبع مبادئ **Clean Architecture** الصارمة (المفروضة برمجيًا عبر `eslint.config.mjs`)، مبنية على **Next.js 15 (`^15.5.28`) + React 19 (`^19.3.1`) + Tailwind CSS v4 (`^4.3.3`) + TypeScript (`^5.6.0`) + Supabase/PostgreSQL (`@supabase/supabase-js ^2.118.0`)**، مع خدمة تقييم كود مستقلة بـ C++ قيد التجهيز في `services/evaluator`.

**النتائج المحورية لتوليد الملخصات والمحتوى التعليمي:**
1. **الملخص التفصيلي (`studyGuide`) لا يُولَّد مباشرة من الفيديو ولا من النص المفرّغ (`video_transcripts`)**؛ بل يمرّ حتمًا بسلسلة ثنائية المرحلة (**Verified**):
   - المرحلة 1: `DraftLessonNotesUseCase` يبني `lesson.notes` («ملاحظات المصدر») من **النص المفرّغ أولًا** (`transcriptForLesson`) إن وُجد، وإلا يتراجع صمتًا إلى **Gemini `describeVideo`** (بقراءة الفيديو مباشرةً بمعدل `0.5 fps` ودقة `MEDIA_RESOLUTION_LOW`).
   - المرحلة 2: `generateStudyGuideText` (مشترك بين `GenerateStudyGuideUseCase` للإدارة و`SummarizeLessonUseCase` للطالب) يبني `studyGuide` من `lesson.notes` **فقط**، ويحوّله إلى نص بسيط بصيغة `## عنوان` / `- نقطة` / فقرة.
2. **لا يوجد زر في لوحة التحكم لتوليد `studyGuide` منفردًا لدرس واحد** رغم وجود `generateStudyGuideAction` و`GenerateStudyGuideUseCase` (**Verified**): في `AdminLessonPage` لا يوجد سوى حقل نصي يدوي للحفظ (`saveStudyGuideAction`). التوليد التلقائي يحدث في موضعين فقط:
   - جماعيًا في الخلفية عبر `EnrichPathUseCase` (بعد استيراد قائمة YouTube أو زر «أكمل الملاحظات والملخصات والأسئلة» في صفحة الكورس).
   - فرديًا عند طلب الطالب عبر زر «لخّص لي الدرس بالذكاء الاصطناعي» (`summarizeLessonAction` → `SummarizeLessonUseCase`) إذا وُجدت `lesson.notes` وغاب `lesson.studyGuide`.
3. **سلسلة مزوّدي الذكاء الاصطناعي** (`apps/web/src/composition/llm.ts`) تدعم **4 مزوّدين** فعليًا:
   - **Groq** (`OpenAiCompatibleLlmClient` — `llama-3.3-70b-versatile`) — الأول للسرعة (توليد JSON نصي فقط).
   - **Google AI Studio / Gemini** (`GeminiLlmClient` — `gemini-3.8-flash` ← `gemini-3.6-flash` ← `gemini-3.1-flash-lite`، وفي الوضع السريع `gemini-3.1-flash-lite` ← `gemini-3.8-flash`) — الاحتياطي الثاني، **والمزوّد الوحيد الذي يدعم قراءة الفيديو (`describeVideo`)**.
   - **OpenRouter** (`OpenAiCompatibleLlmClient` — الافتراضي `openrouter/free` عند `https://openrouter.ai/api/v1`) — الاحتياطي المجاني الثالث والأخير (JSON نصي فقط).
   - **Anthropic Claude** (`AnthropicLlmClient` — `claude-opus-5-5`) — يُستعمل **فقط** إذا لم يوجد أي مفتاح مجاني أو إذا ضُبط `LLM_PROVIDER=anthropic` صراحةً (لا يدخل سلسلة الـ fallback المجانية).
4. **لا توجد استراتيجية chunking أو map-reduce للمحتوى الطويل** (**Verified**): النصوص المفرّغة تُقصّ قسريًا عند `MAX_TRANSCRIPT_CHARS = 80_000` حرف (`packages/domain/src/value-objects/transcript.ts:14`)، والملخص يُقصّ قسريًا عند `MAX_GUIDE_CHARS = 8000` حرف (`admin-study-guide.usecases.ts:16,84,151`).
5. **نموذج عرض الملخصات مسطّح وبسيط** (`parseStudyGuide` يدعم 3 عناصر فقط: عنوان `## `، فقرة، وقائمة `- `)، ولا توجد أي مكتبات **Markdown أو Sanitization أو LaTeX/KaTeX أو Mermaid أو Charts** مثبتة. في المقابل، توجد **5 مخططات SVG نقية تفاعلية جاهزة** في `apps/web/src/components/achievements/` ومكوّنات بصرية قابلة لإعادة الاستخدام.
6. **أخطر خلل برمجي متحقَّق خارج نطاق التعديل:** في `YouTubePlayer` (`apps/web/src/components/youtube-player.tsx:183`) يوضع كائن السياق الكامل `controller` (الذي يتجدّد مرجعه كل ثانية مع تغيّر `currentSeconds` في `LessonPlayerProvider`) ضمن اعتماديات `useEffect`، ما يتسبب بتدمير وإعادة إنشاء مشغّل YouTube IFrame كل ثانية أثناء التشغيل (**Verified**).

---

## 2. Audit Scope and Method — نطاق التدقيق ومنهجيته

شمل التدقيق القراءة المباشرة للطبقات التالية (دون تعديل أي ملف مصدر أو إعداد أو قاعدة بيانات):
- إعدادات الجذر والـ Monorepo: `package.json`، `tsconfig.base.json`، `eslint.config.mjs`، `vitest.config.ts`، `.env.example`، `.github/workflows/ci.yml`، `apps/web/package.json`، `apps/web/next.config.mjs`، `apps/web/vercel.json`، ومواصفات الحزم `packages/*/package.json`.
- طبقة التركيب (Composition Root): `apps/web/src/composition/{admin,auth,container,llm,service-client}.ts` و`apps/web/src/middleware.ts`.
- طبقة النطاق (`packages/domain/src/`): كيانات `LearningPath` و`Course` و`Module` و`Lesson` و`Concept` و`QuizQuestion` و`Exercise`، كائنات القيمة `transcript.ts` و`youtube.ts` و`video-segment.ts` و`learning-event.ts`، وخدمات `study-guide.ts` و`study-plan.ts` و`learning-agent-rules.ts` و`path-progress.ts` و`diagnostic.ts` و`quiz-grading.ts` و`concept-graph.ts` و`today-agenda.ts` و`adaptation-rules.ts` و`student-achievements.ts`.
- طبقة التطبيق (`packages/application/src/`): المنافذ (`llm-client.port.ts`، `transcript.port.ts`)، الوكيل (`learning-agent.ts`، `decision-explanation.ts`)، وحالات استخدام الإدارة والمتعلم (الاستيراد، التفريغ النصي، ملاحظات المصدر، الملخص، الأسئلة، الترجمة، الإثراء، المهام الخلفية، `AskLessonUseCase`، والخطط الشخصية).
- طبقة البنية التحتية (`packages/infrastructure/src/`): محوّلات LLM الأربعة، محوّلا YouTube (`YouTubePlaylistCatalog` و`YoutubeTranscriptSource`)، **جميع الهجرات الـ 13** (`001` إلى `013`)، مستودعات Supabase والذاكرة ولقطة الملف المحلي (`local-snapshot.ts`)، ومحوّلات المصادقة والإشعارات والوسائط ومحرّك التقييم.
- طبقة العرض (`apps/web/src/`): صفحات وإجراءات لوحة التحكم، صفحة الدرس، صفحة الملخص/PDF، صفحات المسار والكورس والخطة والمفاهيم ولوحة اليوم والمراجعة والأثر، مكوّنات المشغّل والتبويبات والنصوص المؤقّتة والرسوم البيانية.
- السكربتات المساعدة: `scripts/draft-content.mjs`، `scripts/fetch-transcripts.mjs`، `scripts/seed-supabase.mjs`.

**أوامر القراءة المستخدمة:** `git status --short`، `git branch --show-current`، `git log -n 10 --oneline`، `Get-ChildItem`، `Select-String`، `Get-Content` (كلها قراءة فقط).  
**ما لم يُفحص أو لم يُنفَّذ:**
- لم يتم فتح `apps/web/.env.local` حفاظًا على الأسرار (تجنب كشف المفاتيح).
- لم يتم تشغيل `npm test` أو `npm run build` أو `npm run lint` (التزامًا بقاعدة عدم الإبلاغ عن اختبارات لم تُنفَّذ).
- لم يتم الاتصال بقاعدة بيانات Supabase حقيقية أو فحص `apps/web/.data/local-store.json`.
- لم يتم فحص محتوى ملفات C++ الداخلية في `services/evaluator/src/` بالتفصيل (تم التحقق من وجودها وعقد الاتصال HTTP من جهة TypeScript فقط).

---

## 3. Repository Overview — نظرة عامة على المستودع

| الخاصية | القيمة المتحقَّق منها | الحالة |
|---|---|---|
| جذر المستودع | `d:\my-projects\Qalam` | **Verified** |
| مدير الحزم | `npm` مع `npm workspaces` (`packages/*`, `apps/*`) + `package-lock.json` | **Verified** (`package.json:6-9`) |
| إصدار Node.js المطلوب / المرصود | المطلوب `>=22`، المرصود محليًا `v22.20.0` | **Verified** (`package.json:20`) |
| الفرع الحالي | `main` (`56fed52`) | **Verified** |
| حالة شجرة العمل | غير نظيفة (تعديلات غير مُلتزَمة وملفات جديدة سابقة لهذا التدقيق مرتبطة بـ PRD-12..16 ومهارات `.agents/` و`docs/architecture/`) | **Verified** (`git status --short`) |
| عدد ملفات الاختبار (`*.test.ts`) | `74` ملفًا داخل `apps/web/src` و`packages/*/src` | **Verified** |
| عدد هجرات SQL | `13` هجرة (`001` حتى `013`) | **Verified** |
| خط CI | `.github/workflows/ci.yml`: `npm ci` ← `npm run lint` ← `npm run build` ← `npm run test` على Node 22 | **Verified** |
| سكربتات الجذر | `build` (`tsc --build`), `test` (`vitest run`), `lint` (`eslint .`), `type-check`, `clean`, `draft-content`, `seed-supabase`, `fetch-transcripts` | **Verified** (`package.json:10-19`) |

---

## 4. Technology Stack — المكدس التقني

### التبعيات المباشرة (Direct Dependencies) — **Verified**

| الطبقة / الحزمة | المكتبة | الإصدار المصرّح به | الوظيفة الفعلية |
|---|---|---|---|
| `apps/web` | `next` | `^15.5.28` | إطار الويب (App Router، Server Components، Server Actions، Route Handlers، `after`) |
| `apps/web` | `react` / `react-dom` | `^19.3.1` | واجهة المستخدم و`useActionState` و`useFormStatus` |
| `apps/web` | `@supabase/ssr` | `^0.12.7` | عميل Supabase المرتبط بـ cookies في Server Components و`middleware.ts` |
| `apps/web` | `html2canvas-pro` | `^2.5.0` | التقاط عنصر `#summary-sheet` كصورة Canvas لتصدير PDF (تحميل ديناميكي) |
| `apps/web` | `jspdf` | `^4.2.1` | إنشاء ملف PDF A4 وتقسيم الصورة على صفحات (تحميل ديناميكي) |
| `apps/web` (dev) | `tailwindcss` / `@tailwindcss/postcss` | `^4.3.3` | التنسيق بنظام `@theme` ورموز التصميم RTL |
| `packages/infrastructure` | `@anthropic-ai/sdk` | `^1.3.0` | عميل Claude API (`AnthropicLlmClient`) |
| `packages/infrastructure` | `@supabase/supabase-js` | `^2.118.0` | عميل Supabase للبيانات ومفتاح الخدمة |
| `packages/infrastructure` | `youtube-transcript-plus` | `^2.0.3` | جلب النصوص المفرّغة غير الرسمية من YouTube |
| `packages/domain` | **لا توجد تبعيات** | — | Domain نقي تمامًا (`dependencies: {}`) |
| `packages/application` | `@qalam/domain` فقط | `*` | حالات الاستخدام والمنافذ والوكيل |
| الجذر (dev) | `typescript` / `vitest` / `eslint` / `prettier` | `^5.6.0` / `^3.0.0` / `^9.0.0` / `^3.3.0` | البناء والاختبار وفحص العمارة والتنسيق |

**مكتبات غير موجودة في التبعيات المباشرة (Verified):**
- لا توجد مكتبات تحليل Markdown (`react-markdown`, `marked`, `remark`, `rehype`).
- لا توجد مكتبات تعقيم HTML (`DOMPurify`, `sanitize-html`).
- لا توجد مكتبات معادلات رياضية (`katex`, `mathjax`).
- لا توجد مكتبات مخططات أو رسوم بيانية (`mermaid`, `recharts`, `chart.js`, `d3`, `echarts`).
- لا توجد مكتبات تحقق خارجية (`zod`, `ajv`) — التحقق من مخرجات LLM يتم يدويًا داخل دوال TypeScript في طبقة `application`.

**الخطوط والأدوات الخارجية:**
- `next/font/local`: خط `KOMission-Black.otf` (`apps/web/src/fonts/KOMission-Black.otf`).
- `next/font/google`: `IBM_Plex_Sans_Arabic` و`Tajawal` و`Inter`.
- استدعاءات `fetch` مباشرة (بلا SDK إضافي) إلى: **Groq API**، **Google AI Studio / Gemini REST API**، **OpenRouter API**، **YouTube Data API v3**، **Cloudinary Signed Upload**، **Resend Email API**، وخدمة **Evaluator** (`services/evaluator`).

---

## 5. Project Structure — هيكل المشروع

```
Qalam/
├── apps/web/
│   ├── src/app/                    # مسارات Next.js App Router (المتعلم + /admin + /api)
│   ├── src/components/             # مكوّنات العرض + charts في achievements/
│   ├── src/composition/            # Composition Roots: container.ts, admin.ts, llm.ts, auth.ts, service-client.ts
│   ├── src/fonts/KOMission-Black.otf
│   ├── src/middleware.ts           # تجديد جلسة Supabase
│   └── vercel.json                 # أمر البناء + Cron يومي للتذكيرات (0 7 * * *)
├── packages/
│   ├── domain/src/                 # entities, value-objects, services (نقية بلا I/O)
│   ├── application/src/            # agent, ports, use-cases (admin + learner), errors
│   └── infrastructure/src/         # auth, evaluator-client, events, llm, media, notifications, persistence (migrations 001-013), youtube
├── scripts/
│   ├── draft-content.mjs           # توليد مسودات ملاحظات وأسئلة محليًا عبر Gemini فقط
│   ├── fetch-transcripts.mjs       # جلب النصوص المفرّغة من جهاز المالك إلى Supabase
│   └── seed-supabase.mjs           # ترحيل اللقطة المحلية أو البذرة إلى Supabase
├── services/
│   ├── evaluator/                  # تنفيذ C++ MVP موجود (CMake, Dockerfile, src/, tests/)
│   ├── graph-engine/               # README.md فقط (لم يُنفَّذ بعد)
│   ├── spaced-repetition/          # README.md فقط (لم يُنفَّذ بعد)
│   └── adaptation-engine/          # README.md فقط (لم يُنفَّذ بعد)
├── docs/                           # SPEC, BRAND, design-system, IMPLEMENTATION_LOG, evaluator-contract, prds/01..16, architecture/
└── tests/.gitkeep                  # مجلد e2e فارغ حاليًا
```

**قاعدة التحميل التركيبي (Verified):** `apps/web` تستهلك الحزم الداخلية من مخرجات `dist` عبر `tsc --build ../..` (`apps/web/package.json:7,9` و`apps/web/next.config.mjs:2`)، و`eslint.config.mjs:39-105` يمنع استيراد `infrastructure` أو `next` أو `@supabase/*` أو `@anthropic-ai/*` أو `googleapis` في `domain` و`application`.

---

## 6. Frontend Architecture — معمارية الواجهة الأمامية

### خريطة المسارات الرئيسية (**Verified**)

| المسار | الملف | الدور | `maxDuration` / `dynamic` |
|---|---|---|---|
| `/` | `apps/web/src/app/page.tsx` | الصفحة الرئيسية | (غير مُعاد قراءته تفصيلًا) |
| `/dashboard` | `apps/web/src/app/dashboard/page.tsx` | مركز «اليوم» (خطة اليوم + متابعة الدرس + تنبيهات الوكيل + المسارات) | `force-dynamic` |
| `/paths` | `apps/web/src/app/paths/page.tsx` | قائمة المسارات المنشورة | — |
| `/paths/[pathId]` | `apps/web/src/app/paths/[pathId]/page.tsx` | المسار ← المفاهيم ← الكورسات + اقتراح الوكيل + زر التشخيصي | `force-dynamic` |
| `/paths/[pathId]/courses/[courseId]` | `apps/web/src/app/paths/[pathId]/courses/[courseId]/page.tsx` | وحدات ودروس الكورس بخط زمني `.stroke-list` | `force-dynamic` |
| `/paths/[pathId]/lessons/[lessonId]` | `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/page.tsx` | مساحة العمل المنقسمة (60% مشغّل / 40% تبويبات: الملخص، اسأل قلم، اختبر فهمك) | `force-dynamic`, `maxDuration = 300` |
| `/paths/[pathId]/lessons/[lessonId]/summary` | `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/summary/page.tsx` | عرض الملخص التفصيلي القابل للطباعة والتنزيل كـ PDF | `force-dynamic` |
| `/paths/[pathId]/lessons/[lessonId]/quiz` | `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/quiz/page.tsx` | نتيجة محاولة الاختبار (`?attempt=`) + قرار الوكيل + سجل المحاولات | `force-dynamic` |
| `/paths/[pathId]/diagnostic` | `apps/web/src/app/paths/[pathId]/diagnostic/page.tsx` | الاختبار التشخيصي | — |
| `/start` | `apps/web/src/app/start/page.tsx` | التعارف واختيار المسار | `maxDuration = 60` |
| `/plan` | `apps/web/src/app/plan/page.tsx` | الخطة الشخصية (اليوم، الأسابيع، الساعات، التعديل بالمحادثة/يدويًا، السجل) | `force-dynamic`, `maxDuration = 60` |
| `/concepts` و`/concepts/[conceptId]` | `apps/web/src/app/concepts/page.tsx` | خريطة المفاهيم بالمستويات | `force-dynamic` |
| `/review` | `apps/web/src/app/review/page.tsx` | المراجعة المتباعدة واقتراحات الوكيل | `force-dynamic` |
| `/achievements` | `apps/web/src/app/achievements/page.tsx` | لوحة الإنجازات والرسوم البيانية الـ 5 | — |
| `/practice` و`/practice/[exerciseId]` | `apps/web/src/app/practice/...` | التمارين العملية البرمجية (Python / C++) | — |
| `/admin` | `apps/web/src/app/admin/layout.tsx` | هيكل لوحة التحكم مع `AdminNav` و`BackgroundJobs` و`BackgroundUploads` | `force-dynamic` |
| `/admin/paths/[pathId]` | `apps/web/src/app/admin/paths/[pathId]/page.tsx` | محرر المسار واستيراد القوائم والفيديوهات المستقلة والمفاهيم والكورسات | `maxDuration = 300` |
| `/admin/paths/[pathId]/courses/[courseId]` | `apps/web/src/app/admin/paths/[pathId]/courses/[courseId]/page.tsx` | محرر الكورس + جلب النصوص + إكمال المحتوى بالذكاء الاصطناعي + ترجمة العناوين + إكمال القائمة | `maxDuration = 300` |
| `/admin/paths/[pathId]/lessons/[lessonId]` | `apps/web/src/app/admin/paths/[pathId]/lessons/[lessonId]/page.tsx` | محرر الدرس + ملاحظات المصدر + محرر الملخص اليدوي + أسئلة الاختبار | **لا يصدر `maxDuration`!** |
| `/admin/impact` و`/admin/exercises` و`/admin/concepts` | `apps/web/src/app/admin/...` | قياس الأثر، التمارين، المفاهيم | — |

**إعدادات الجذر (`apps/web/src/app/layout.tsx`):** `<html lang="ar" dir="rtl">`، تحميل 4 متغيرات خطوط، سمة `THEME_INIT_SCRIPT` (فاتح/داكن)، `<SiteHeader />`، `<main id="content">`، `<SiteFooter />`، `<GlobalLoader />`، `<NavigationProgress />`.

---

## 7. Backend Architecture — معمارية الخلفية

### نقاط التركيب (Composition Roots) — **Verified**

1. **`apps/web/src/composition/container.ts`** (`getContainer`, `getReminderRunner`, `getLocalStore`):
   - يغلّف `PathRepositoryPort` بمزخرف `PublishedPathRepository` للقراءة فقط، لضمان حجب المسودات والحاويات الفارغة عن كل حالات استخدام المتعلم.
   - في وضع Supabase: يستخدم عميل الجلسة (`createSupabaseServerClient`) للمسارات والمفاهيم والأحداث وتفضيلات التذكيرات، و**مفتاح الخدمة (`getServiceClient()`)** لجدول الأسئلة (`SupabaseQuestionRepository`) والنصوص المفرّغة (`SupabaseTranscriptStore`) والتمارين (`SupabaseExerciseRepository`) لمنع تسرب الإجابات الصحيحة وحالات الاختبار المخفية والنصوص المفرّغة.
   - في وضع التطوير المحلي (بلا مفاتيح Supabase): يستخدم `getLocalStore()` المدعوم بلقطة ملف `FileSnapshotStore` (`QALAM_LOCAL_STORE` أو `.data/local-store.json`). **ملاحظة:** `InMemoryTranscriptStore()` يُنشأ جديدًا في كل طلب (`container.ts:322`)، ما يفصله عن `localTranscripts` في `admin.ts:112`!
2. **`apps/web/src/composition/admin.ts`** (`getAdminContainer`, `getLessonSummarizer`, `isAdminUser`):
   - يعتمد على `getServiceClient()` في وضع Supabase وعلى `getLocalStore()` + `localTranscripts` + `localJobs` في وضع التطوير.
   - كل `use case` إداري يستدعي `requireAdmin(policy, actor)` داخليًا قبل أي عمل (`admin-deps.ts:26-29`).
   - `getLessonSummarizer()` (`admin.ts:161-163`) يبني `SummarizeLessonUseCase` مع `{ onlyPublished: true }` بصلاحية الخدمة لكتابة `study_guide` نيابةً عن المتعلم.
3. **`apps/web/src/composition/llm.ts`** (`getLlmClient`, `getAgentLlmClient`, `getPlanLlmClient`).

### إجراءات الخادم ومسارات API (**Verified**)

| النوع | المسار / الملف | الوظيفة |
|---|---|---|
| API | `GET /api/admin/jobs` (`apps/web/src/app/api/admin/jobs/route.ts`) | قراءة حالة المهام الخلفية للمدير فقط |
| API | `POST /api/admin/upload-ticket` (`apps/web/src/app/api/admin/upload-ticket/route.ts`) | توقيع رفع Cloudinary (`image`/`video`) للمدير فقط |
| API | `GET /api/admin/impact-export` (`apps/web/src/app/api/admin/impact-export/route.ts`) | تصدير CSV مجهّل الهوية للمدير فقط |
| API | `POST /api/lesson-position` (`apps/web/src/app/api/lesson-position/route.ts`) | حفظ موضع مشاهدة الدرس عبر `lesson_position_saved` للمستخدم المصادق |
| API (Cron) | `GET/POST /api/cron/reminders` (`apps/web/src/app/api/cron/reminders/route.ts`) | إرسال تذكيرات البريد والملخص الأسبوعي (محمي بـ `timingSafeEqual` على `Bearer <CRON_SECRET>`) |
| Server Actions | `apps/web/src/app/admin/actions.ts` | جميع إجراءات الإدارة والمهام الخلفية (`after()` + `Promise.race` بحد `JOB_LIMIT_MS = 270_000`) |
| Server Actions | `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/actions.ts` | `submitQuizAction`, `completeLessonAction`, `watchLessonAction`, `summarizeLessonAction` |
| Server Actions | `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/ask-action.ts` | `askLessonAction` («اسأل قلم» الحواري) |
| Server Actions | `apps/web/src/app/start/actions.ts` | `startOnboardingAction`, `rebuildPlanAction`, `revisePlanAction`, `editPlanAction`, `changePlanPathAction` |

---

## 8. Authentication and Authorization — المصادقة والصلاحيات

- **الإنتاج / وضع Supabase (`SupabaseAuth` في `packages/infrastructure/src/auth/supabase-auth.ts`):** (**Verified**)
  - تسجيل الدخول بعاملين: كلمة مرور (`signInWithPassword`) تُغلق جلستها فورًا (`signOut({ scope: 'local' })`) ثم رمز OTP من 6 أرقام عبر البريد (`signInWithOtp` / `verifyOtp` بنوع `email` أو `signup` أو `recovery`).
  - يتطلب تفعيل Confirm email وإظهار `{{ .Token }}` في قوالب البريد في Supabase.
  - `apps/web/src/middleware.ts` يجدد جلسة Supabase عند كل طلب (باستثناء `_next/static`, `_next/image`, `favicon.ico`).
- **وضع التطوير (`DevCookieAuth` في `packages/infrastructure/src/auth/dev-cookie-auth.ts`):** (**Verified**)
  - يعمل فقط عند غياب `NEXT_PUBLIC_SUPABASE_URL` أو `NEXT_PUBLIC_SUPABASE_ANON_KEY` **وخارج** `NODE_ENV === 'production'`.
  - يضع ملف ارتباط `qalam_dev_user` (`httpOnly`, `sameSite: 'lax'`, `maxAge: 30 يومًا`) بلا كلمة مرور وبمعرّف `dev-<email>`.
  - في الإنتاج بلا مفاتيح Supabase: تُعامل كل الطلبات كغير مسجّلة وتفشل محاولات الدخول (`auth.ts:76-92`).
- **صلاحيات المدير:** `AdminPolicy.fromList(process.env.ADMIN_EMAILS)` (`apps/web/src/composition/admin.ts:100-102`)؛ تُفحص في `AdminLayout` **وداخل كل `use case` إداري** عبر `requireAdmin`.
- **حماية صفحات المتعلم:** صفحات الدرس، الملخص/PDF، الخطة، ونتائج الاختبار تعيد التوجيه إلى `/login?next=...` إن لم يوجد مستخدم.
- **حماية التوجيه:** `safeRedirectPath` يمنع Open Redirect في إجراءات الإدارة.
- **حماية Cron:** مقارنة ثابتة الزمن (`timingSafeEqual`) بين رأس `Authorization: Bearer ...` و`CRON_SECRET`.

---

## 9. Database Architecture and Data Models — بنية قاعدة البيانات ونماذج البيانات

المخطط موثّق عبر 13 هجرة SQL في `packages/infrastructure/src/persistence/migrations/`. (لم يتم الاتصال بقاعدة بيانات حية.)

| الجدول | الهجرة | الأعمدة الأساسية | العلاقات والقيود | سياسة RLS |
|---|---|---|---|---|
| `learners` | `001` | `id UUID PK`, `user_id UUID`, `name`, `email UNIQUE`, `learning_goal`, `weekly_available_hours`, `current_level`, `active_path_id` | FK → `auth.users(id) ON DELETE CASCADE` | `auth.uid() = user_id` |
| `learning_paths` | `001`, `007`, `009` | `id VARCHAR(100) PK`, `title`, `description`, `target_goal`, `subject`, `cover_url TEXT`, `is_published BOOL DEFAULT false`, `created_at`, `updated_at` | الجذر الهرمي | `SELECT USING (true)` |
| `concepts` | `001`, `005` | `id VARCHAR(100) PK`, `path_id VARCHAR(100) NOT NULL`, `name`, `description`, `level INT >= 1`, `created_at` | FK `path_id` → `learning_paths(id) ON DELETE CASCADE`؛ فهرس `concepts_path_idx` | `SELECT USING (true)` |
| `concept_prerequisites` | `001` | `concept_id`, `prerequisite_concept_id`, `created_at` | PK مركّب، `CHECK (concept_id <> prerequisite_concept_id)` | `SELECT USING (true)` |
| `courses` | `005`, `007`, `009`, `010` | `id PK`, `path_id NOT NULL`, `concept_id NOT NULL`, `title`, `description`, `order_index >= 1`, `cover_url`, `is_published BOOL DEFAULT false` | FK `path_id` CASCADE؛ FK `concept_id` `NO ACTION DEFERRABLE INITIALLY DEFERRED` (هجرة 010) | `SELECT USING (true)` |
| `modules` | `001`, `005`, `009` | `id PK`, `path_id` (قابل لـ NULL بعد 005), `course_id NOT NULL`, `title`, `description`, `order_index >= 1`, `is_published BOOL DEFAULT false` | FK `course_id` → `courses(id) ON DELETE CASCADE` | `SELECT USING (true)` |
| `lessons` | `001`–`005`, `009` | `id PK`, `module_id NOT NULL`, `title`, `video_id`, `start_seconds >= 0`, `end_seconds > start_seconds`, `source_url`, `channel_name`, `language`, `summary TEXT`, `reviewed_by_human BOOL`, `order_index >= 1`, `notes TEXT`, `media_url TEXT`, `study_guide TEXT`, `is_published BOOL DEFAULT false` | FK `module_id` → `modules(id) ON DELETE CASCADE` (أُسقط عمود `concept_id` في هجرة 005) | `SELECT USING (true)` |
| `learner_concept_states` | `001` | `id UUID PK`, `learner_id`, `concept_id`, `level`, `confidence_score`, `last_reviewed_at`, `next_review_due` | `UNIQUE(learner_id, concept_id)` | عبر `learners.user_id = auth.uid()` |
| `learning_events` | `002` | `id UUID PK`, `user_id UUID NOT NULL`, `type VARCHAR(50)`, `payload JSONB`, `occurred_at TIMESTAMPTZ` | فهارس `(user_id, occurred_at)` و`(type)` | `FOR ALL USING/WITH CHECK (auth.uid() = user_id)` |
| `quiz_questions` | `003`, `005`, `010` | `id PK`, `lesson_id`, `concept_id`, `prompt TEXT`, `choices JSONB`, `correct_index INT >= 0`, `explanation TEXT`, `status ('draft'\|'approved')`, `origin ('ai'\|'manual')` | FK `lesson_id` CASCADE؛ FK `concept_id` `NO ACTION DEFERRABLE INITIALLY DEFERRED` | **`SELECT USING (false)`** (خادم فقط بـ `service_role`) |
| `background_jobs` | `006` | `id PK`, `job_key VARCHAR(300)`, `label TEXT`, `status ('running'\|'done'\|'failed')`, `message TEXT`, `started_at`, `finished_at` | فهرس `started_at DESC` | RLS مفعّل بلا سياسات (`service_role` فقط) |
| `video_transcripts` | `008` | `video_id VARCHAR(20) PK`, `segments JSONB NOT NULL`, `fetched_at TIMESTAMPTZ` | — | RLS مفعّل بلا سياسات (`service_role` فقط) |
| `reminder_preferences` | `011` | `user_id UUID PK`, `email`, `reminders_enabled`, `weekly_digest_enabled`, `last_reminder_sent_at`, `last_digest_sent_at`, `updated_at` | FK → `auth.users(id) ON DELETE CASCADE`؛ فهرس جزئي | `auth.uid() = user_id` |
| `study_participants` | `012` | `user_id UUID PK`, `cohort ('qalam'\|'control'\|'organic')`, `pre_test_score`, `post_test_score`, `satisfaction_rating (1..5)`, `notes`, `updated_at` | FK → `auth.users(id) ON DELETE CASCADE` | RLS مفعّل بلا سياسات (`service_role` فقط) |
| `exercises` | `013` | `id PK`, `path_id`, `lesson_id`, `concept_id`, `title`, `prompt`, `language ('python'\|'cpp')`, `starter_code`, `test_cases JSONB`, `status ('draft'\|'approved')` | FKs CASCADE لـ `learning_paths`, `lessons`, `concepts` | **`SELECT USING (false)`** (خادم فقط بـ `service_role`) |

**أنواع الأحداث المسجّلة في `learning_events.type` (`packages/domain/src/value-objects/learning-event.ts:7-24`):**
`lesson_opened`, `lesson_watched`, `lesson_completed`, `attempt_submitted`, `diagnostic_completed`, `plan_decision`, `goal_set`, `plan_created`, `plan_deleted`, `lesson_position_saved`, `lesson_question_asked`.

**ملاحظة أمنية حول RLS (Strong inference):** جداول `learning_paths`, `courses`, `modules`, `lessons` تملك `SELECT USING (true)`، ما يعني أن إخفاء المسودات وحجب `lessons.notes` (ملاحظات المالك الداخلية) يُفرضان **في طبقة التطبيق (`PublishedPathRepository` و`apps/web`) فقط** وليس في RLS على Postgres! إذا استعلم مستخدم خارجي مباشرة عبر `NEXT_PUBLIC_SUPABASE_ANON_KEY` فقد يرى صفوف المسودات وعمود `notes`! (هذا ملاحظة **Strong inference** مبنية مباشرةً على SQL الهجرات `001`–`009` و`container.ts:294`، لكن لم يُتحقق من إعدادات Supabase الحية.)

**تخزين وضع التطوير المحلي (`local-snapshot.ts`):** `LocalSnapshot` (النسخة `2`) يحفظ فقط `paths`, `concepts`, `questions`, `events`. لا يحفظ `video_transcripts` ولا `background_jobs` ولا `reminder_preferences` ولا `exercises`.

---

## 10. Course and YouTube Ingestion Pipeline — مسار استيراد الكورسات وYouTube

### أ) استيراد قائمة تشغيل كاملة (Playlist → Course) — **Verified**
1. **واجهة الإدارة:** `ImportSourceCard` (`apps/web/src/components/import-source-card.tsx:107-125`) يرسل النموذج إلى `importPlaylistAction` (`apps/web/src/app/admin/actions.ts:349-364`).
2. **التشغيل في الخلفية:** `runInBackground` يسجّل وظيفة `background_jobs` بالمفتاح `import:<pathId>:<courseId|'new'>` ثم يستدعي `after(...)` بحد أقصى `JOB_LIMIT_MS = 270_000 ms`.
3. **التحقق من الرابط:** `parseYouTubePlaylistId` (`packages/domain/src/value-objects/youtube.ts:37-51`) يستخرج `list=` من نطاقات `youtube.com` أو يقبل المعرّف مباشرة ببادئة `(PL|UU|OL|FL|RD)`.
4. **جلب بيانات YouTube:** `YouTubePlaylistCatalog.listVideos` (`packages/infrastructure/src/youtube/youtube-playlist-catalog.ts:41-79`):
   - يستدعي `GET https://www.googleapis.com/youtube/v3/playlistItems` بـ `part=contentDetails`, `maxResults=50` حتى `MAX_ITEMS = 2000` (مع `pageToken`).
   - يستدعي `GET /videos` على دفعات بحجم `50` معرّفًا (`part=snippet,contentDetails`).
   - يحوّل مدة ISO 8601 (`parseIsoDuration`)، ويُسقط الفيديوهات الخاصة/المحذوفة، ويحتفظ بترتيب القائمة.
   - البيانات المستخرجة: `videoId`, `title`, `channelName`, `description`, `durationSeconds`.
5. **تصفية المكرر وتعريب العناوين:** `ImportPlaylistUseCase.execute` (`admin-playlist-import.usecases.ts:249-325`):
   - يتخطى أي `videoId` موجود في المسار أو ذي `durationSeconds <= 0`.
   - يستدعي `translateTitles` (دفعات من `BATCH = 40` عنوانًا) لترجمة العناوين غير العربية مع إبقاء المصطلحات التقنية اللاتينية، مع الاحتفاظ بـ `originalTitles` لاستنتاج لغة الفيديو (`ar` / `en`).
6. **تحديد المفهوم وتقسيم الوحدات:**
   - إذا مُرّر `courseId`: يُنفَّذ `completeCourse` (يضيف الفيديوهات الناقصة في وحدة «تكملة القائمة» بلا LLM).
   - إذا لم يُمرّر `courseId` وعدد الفيديوهات `<= 50` (`DETAILED_DRAFT_MAX_VIDEOS`): يستخدم `PLAYLIST_STRUCTURE_SCHEMA` مع أول `240` حرفًا من الوصف (`DESCRIPTION_EXCERPT`).
   - إذا كان العدد `> 50`: ينتقل إلى `draftLargeStructure` بـ `LARGE_PLAYLIST_SCHEMA` (العناوين فقط، نطاقات `firstIndex..lastIndex`).
   - يُعيد المحاولة مرة واحدة إذا فشل تحليل JSON أو البنية.
   - يحل المفهوم (`resolveConcept`): يطابق `existingId` أو الاسم الموحَّد من مفاهيم المسار، وإلا ينشئ `Concept` جديدًا بمتطلباته (من مفاهيم المسار نفسه فقط).
   - أي فيديو لم يُسنده النموذج يوضع في وحدة `«دروس إضافية»` فلا يضيع.
   - كل درس يُنشأ بـ `segment: [0, durationSeconds]`، `reviewedByHuman: false`، و`isPublished: false` (افتراضيًا).
7. **الإثراء التلقائي المباشر بعد الاستيراد:** يستدعي `importPlaylistAction` دالة `enrichAndSummarize` (`admin/actions.ts:328-342`) بالميزانية المتبقية من `JOB_LIMIT_MS - IN_FLIGHT_MARGIN_MS - elapsed` (= `160_000 ms` مطروحًا منها زمن الاستيراد!).

### ب) استيراد فيديوهات مستقلة (روابط YouTube أو رفع Cloudinary) — **Verified**
- `ImportSourceCard` (الوضع `'videos'`) → `importVideosAction` → `ImportVideosUseCase` (`admin-videos-import.usecases.ts`).
- يجلب بيانات روابط YouTube عبر `YouTubePlaylistCatalog.getVideos` (دفعات من 50).
- يرفع ملفات الجهاز مباشرةً من المتصفح إلى Cloudinary عبر توقيع SHA-1 من `POST /api/admin/upload-ticket` (`cloudinary-upload-signer.ts:24-39`)؛ الحد المذكور في الواجهة 100 ميجابايت، ويُحفظ الرابط نصًا فقط في `media_url` و`source_url`.
- **ملاحظة:** الفيديوهات المرفوعة (`mediaUrl`) لا تدخل التوليد التلقائي (`DraftLessonNotesUseCase` و`EnrichPathUseCase` يستثنيانها)، وتوضع كل الدروس في وحدة واحدة بعنوان «الدروس» بلا تقسيم بالذكاء الاصطناعي.

---

## 11. Transcript Extraction and Processing — استخراج النصوص المفرّغة ومعالجتها

| العنصر | التفصيل المتحقَّق منه | المرجع |
|---|---|---|
| **مكتبة الاستخراج** | `youtube-transcript-plus` (`^2.0.3`) — واجهة YouTube غير الرسمية (لا YouTube Captions API رسمي ولا Whisper/Speech-to-Text) | `packages/infrastructure/src/youtube/youtube-transcript-source.ts:11` |
| **معامل اللغة** | يمرّر `{ lang: language }` إن مُرّرت لغة الدرس، وإلا يستدعي `fetchTranscript(videoId)` بلا config | `youtube-transcript-source.ts:41` |
| **المهلة** | `FETCH_TIMEOUT_MS = 25_000` ms عبر `Promise.race` (لأن المكتبة بلا مهلة) | `youtube-transcript-source.ts:29,40-44` |
| **معالجة الأخطاء** | أخطاء غياب الترجمة (`YoutubeTranscriptDisabledError`, `NotAvailable`, `NotAvailableLanguage`, `VideoUnavailable`) تُعيد `null`. `YoutubeTranscriptTooManyRequestError` يرمي رسالة عربية عن الحظر/كثرة الطلبات. **لا وكلاء ولا تدوير IP** | `youtube-transcript-source.ts:20-25,49-56` |
| **الشكل المخزَّن** | مصفوفة `TranscriptSegment[]` = `{ startSeconds: s.offset, text: s.text }[]` (بعد حذف الفراغات) في عمود `video_transcripts.segments JSONB` بمفتاح `video_id` | `youtube-transcript-source.ts:45-48`, `008_video_transcripts.sql` |
| **الجلب الجماعي من لوحة التحكم** | `fetchTranscriptsAction` → `FetchCourseTranscriptsUseCase` → `FetchTranscriptsUseCase` (في الخلفية عبر `after`) | `admin-transcripts.usecases.ts`, `fetch-transcripts.usecases.ts` |
| **الجلب المحلي (بديل عند حظر Vercel)** | `npm run fetch-transcripts [-- <pathId>]` → `scripts/fetch-transcripts.mjs` (يستخدم نفس `FetchTranscriptsUseCase` بمفتاح الخدمة) | `scripts/fetch-transcripts.mjs` |
| **سياسة التباطؤ والحماية** | فيديو واحد كل مرة بتأخير `DEFAULT_DELAY_MS = 2500 ms`، يتجاوز ما هو محفوظ مسبقًا (`store.existing`)، ويتوقف مبكرًا بعد `MAX_CONSECUTIVE_FAILURES = 3` إخفاقات متتالية | `fetch-transcripts.usecases.ts:12-13,51-77` |
| **تجميع النص لمقطع درس** | `transcriptTextForRange(segments, startSeconds, endSeconds)`: يرشّح المقاطع التي **يبدأ** `startSeconds` الخاص بها داخل `[start, end)`، يرتّب تصاعديًا بالزمن، يدمج المسافات البيضاء المتعددة، ويلصق المقاطع بمسافة واحدة `' '`. **لا يحفظ الطوابع الزمنية داخل النص المُجمَّع!** | `packages/domain/src/value-objects/transcript.ts:20-32` |
| **القصّ (Truncation)** | حدّ أمان صلب `MAX_TRANSCRIPT_CHARS = 80_000` حرف (`text.slice(0, MAX_TRANSCRIPT_CHARS)`) | `transcript.ts:14,31` |
| **الجلب الكسول (Cache-First)** | `transcriptForLesson`: يقرأ من `transcriptStore.find(videoId)` أولًا، وإلا يجلب من `transcriptSource.fetch(videoId, lesson.language)` ويخزّنه؛ أي خطأ يُلتقط بـ `.catch(() => null)` | `admin-quiz.usecases.ts:129-142` |
| **الاستخدام في «اسأل قلم»** | `AskLessonUseCase` يقرأ من `transcriptStore.find(youtubeVideoId)` (بلا جلب من YouTube!) فقط عند تمرير `atSeconds`، ويستخرج نافذة `[atSeconds - 60, atSeconds + 60]` مقصوصة إلى `3000` حرف | `ask-lesson.usecase.ts:149-158` |
| **دمج عدة فيديوهات؟** | **غير موجود (Verified):** لا يوجد أي كود يدمج نصوص عدة فيديوهات في ملخص واحد. كل درس وكل طلب `AskLesson` يخصّ `youtubeVideoId` واحدًا فقط | — |
| **عند غياب أو فشل النص** | في `DraftLessonNotesUseCase`: يعود صمتًا إلى `fromVideo(lesson)` (Gemini `describeVideo`). في `AskLessonUseCase`: يكتفي بـ `[lesson.summary, lesson.notes, lesson.studyGuide]` | `admin-quiz.usecases.ts:164,174-199`, `ask-lesson.usecase.ts:141,160` |

**ملاحظة دقيقة حول الفلترة الزمنية:** `transcriptTextForRange` تفحص `s.startSeconds >= startSeconds && s.startSeconds < endSeconds` (`transcript.ts:26`)؛ أي جملة بدأت قبل `startSeconds` وامتدت داخله لا تدخل المقطع (ولا يتم استخدام مدة كل مقطع لأن `duration` من المكتبة لا يُخزَّن أصلًا).

---

## 12. AI Integration and Provider Configuration — تكامل الذكاء الاصطناعي والمزوّدين

**نقطة التركيب المركزية:** `apps/web/src/composition/llm.ts` (`getLlmClient`, `getAgentLlmClient`, `getPlanLlmClient`).

### ترتيب سلسلة الاختيار (Fallback Chain) — **Verified**

عند استدعاء `getLlmClient(options)`:
```
provider = process.env.LLM_PROVIDER || (groq || gemini || openrouter ? 'free' : anthropic ? 'anthropic' : '')
```
1. إذا كان `provider` هو `'free'` أو `'groq'` ووجد `GROQ_API_KEY` ← يضاف **Groq** أولًا.
2. إذا كان `provider` هو `'free'` أو `'gemini'` ووجد `GEMINI_API_KEY` ← يضاف **Gemini** ثانيًا.
3. إذا كان `provider` هو `'free'` أو `'openrouter'` ووجد `OPENROUTER_API_KEY` ← يضاف **OpenRouter** ثالثًا.
4. إن احتوت السلسلة على أكثر من مزوّد ← تُغلَّف بـ `FallbackLlmClient(chain)`.
5. فقط إن كانت السلسلة فارغة وكان `provider === 'anthropic'` ووجد `ANTHROPIC_API_KEY` ← يُعاد **Anthropic Claude**.
6. غير ذلك ← `unconfiguredLlmClient` (يرمي رسالة خطأ عربية عند الاستدعاء).

> **تنبيه متحقَّق:** إذا ضُبط `ANTHROPIC_API_KEY` بالتوازي مع أي مفتاح مجاني (`GROQ` أو `GEMINI` أو `OPENROUTER`) ولم يُضبط `LLM_PROVIDER=anthropic`، **لا تُستعمل Anthropic إطلاقًا ولا تدخل سلسلة الاحتياط** (`llm.ts:29,57`).

### جدول مقارنة المزوّدين الأربعة (**Verified**)

| المزوّد / المحوّل | متغيرات البيئة (الأسماء فقط) | النماذج الافتراضية | العنوان الأساسي (Endpoint) | المخرجات المنظمة (JSON) | المهل (Timeouts) | قراءة الفيديو `describeVideo` |
|---|---|---|---|---|---|---|
| **Groq** (`OpenAiCompatibleLlmClient`) | `GROQ_API_KEY`, `GROQ_MODEL` | `llama-3.3-70b-versatile` | `https://api.groq.com/openai/v1/chat/completions` | `response_format: { type: 'json_object' }` + حقن المخطط داخل `system`، `temperature: 0.3` | `20_000 ms` | لا يدعم |
| **Google AI Studio / Gemini** (`GeminiLlmClient`) | `GEMINI_API_KEY`, `GEMINI_MODEL` (قائمة مفصولة بفواصل) | عادي: `gemini-3.8-flash` ← `gemini-3.6-flash` ← `gemini-3.1-flash-lite`<br>سريع (`options.fast`): `gemini-3.1-flash-lite` ← `gemini-3.8-flash` | `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` (المفتاح في ترويسة `x-goog-api-key`) | `responseMimeType: 'application/json'` + حقن المخطط في `system` + `thinkingConfig: { thinkingBudget: 0 }` (لا يستخدم `responseSchema`) | عادي: `45_000 ms` لكل نموذج<br>سريع: `15_000 ms` لكل نموذج<br>فيديو: `120_000 ms` لكل نموذج | **نعم (الوحيد!)** عبر `file_data.file_uri`، `VIDEO_FPS = 0.5`، `mediaResolution: 'MEDIA_RESOLUTION_LOW'` |
| **OpenRouter** (`OpenAiCompatibleLlmClient`) | `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | `openrouter/free` (موجّه يختار نموذجًا مجانيًا متاحًا لكل طلب) | `https://openrouter.ai/api/v1/chat/completions` | نفس Groq: `response_format: { type: 'json_object' }` + المخطط في `system`، `temperature: 0.3` | `30_000 ms` | لا يدعم |
| **Anthropic Claude** (`AnthropicLlmClient`) | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | `claude-opus-5-5` | عبر `@anthropic-ai/sdk` (`beta.messages.create`) | Structured Output أصلي: `output_config: { effort: 'medium', format: { type: 'json_schema', schema } }` + `betas: ['server-side-fallback-2026-07-01']` + `fallbacks: 'default'` + `max_tokens: 16000` | الافتراضي في SDK | لا يدعم |

**سلوك التحوّل وإعادة المحاولة (Retry / Fallback):**
- **`GeminiLlmClient`:** ينتقل للنموذج التالي عند `429` / `404` / `>=500` / انقطاع أو مهلة؛ عند `400` يحذف معاملات التسريع المرفوضة (`thinkingConfig`, `mediaResolution`, `fps`) ويعيد المحاولة على النموذج نفسه؛ عند `SyntaxError` في `JSON.parse` يعيد المحاولة **مرة واحدة**؛ يتوقف فورًا عند خطأ المفتاح أو الحجب الأمني (`blockReason`, `SAFETY`, `PROHIBITED_CONTENT`) أو `MAX_TOKENS`.
- **`OpenAiCompatibleLlmClient` (Groq وOpenRouter):** يرمي `TryNextProvider` (ينتقل للمزوّد التالي) عند انقطاع/مهلة، `403` (غالبًا حجب شبكة/منطقة)، `429`، `404`، أو `>=500`؛ يتوقف فورًا عند `401`، `finish_reason === 'length'`، أو JSON غير صالح (**لا يعيد محاولة JSON الفاسد!**).
- **`FallbackLlmClient`:** يتجاوز فقط عند `TryNextProvider` أو إذا احتوت رسالة خطأ Gemini على `'ضغط مؤقت على الخدمة'` (`fallback-llm-client.ts:46-48`). بالنسبة لـ `describeVideo`، يذهب مباشرةً إلى أول مزوّد يملكه (`GeminiLlmClient`).

**أين يُستدعى كل عميل ومهلته (`apps/web/src/composition/llm.ts` & `container.ts` & `admin.ts`):**
- **لوحة التحكم + `getLessonSummarizer`:** `getLlmClient()` (الوضع العادي، بلا `Promise.race` إضافي؛ مهلة كل مزوّد كما في الجدول أعلاه).
- **«اسأل قلم» (`askLesson`):** `getPlanLlmClient(120_000, { fast: true })` (نماذج Gemini الأخف أولًا بمهلة `15s` لكل نموذج، ومهلة كلية `120s`).
- **اختيار المسار (`startOnboarding`):** `getPlanLlmClient(40_000)` (مهلة كلية `40s`).
- **تسميات أسابيع الخطة (`buildPersonalPlan`):** `getPlanLlmClient(100_000)` (تعمل في الخلفية `after()`، مهلة `100s`).
- **تعديل الخطة بالمحادثة (`revisePersonalPlan`):** `getPlanLlmClient(50_000)` (تحت `maxDuration = 60` لصفحة الخطة).
- **شرح قرار وكيل التعلّم (`learningAgent`):** `getAgentLlmClient()` (مهلة `8_000 ms`؛ لا يُستدعى في قرار `proceed`).
- **السكربت `scripts/draft-content.mjs`:** يتجاوز `llm.ts` كليًا وينشئ `GeminiLlmClient` مباشرًا (مع `withRetry` حتى 4 محاولات وتأخير `15s * i`).

**توثيق غير متطابق في `LLM_PROVIDER`:** تعليق `llm.ts:4` و`.env.example:31` يذكران `(groq | gemini | anthropic)` فقط ولا يذكران `openrouter` رغم أن الكود يدعمه صراحةً (`llm.ts:42`).

---

## 13. Prompt Engineering Analysis — تحليل التعليمات (Prompts)

لا توجد ملفات قوالب خارجية؛ **جميع الـ Prompts مكتوبة مضمّنة (inline)** داخل ملفات `packages/application/src/`. (لا تُنسخ النصوص الكاملة هنا؛ يلخّص الجدول الغرض والمدخلات والمخرجات والقيود.)

| الوظيفة | الملف والرمز | المدخلات (`user`) | مخطط المخرج (`schema`) والتحقق | أبرز القيود |
|---|---|---|---|---|
| **ملاحظات المصدر من النص المفرّغ** | `admin-quiz.usecases.ts` (`TRANSCRIPT_NOTES_SYSTEM_PROMPT`) | عنوان الدرس + القناة + النص المفرّغ (مقصوص عند `80_000` حرف) | `{ points: string[] }` (تحقق يدوي لنوع المصفوفة، ثم ترقيم `1. ...`) | النص المفرّغ فقط؛ تجاهل الكلمات المشوّهة؛ قائمة فارغة إن غاب المحتوى؛ نص عادي بلا LaTeX/Markdown |
| **ملاحظات المصدر من الفيديو** | `admin-quiz.usecases.ts` (`NOTES_INSTRUCTIONS`) | رابط YouTube + `startSeconds`..`endSeconds` (`VIDEO_FPS = 0.5`) | **نص حر غير مهيكل** (لا schema!) | ما قيل في المقطع فقط؛ نقاط مرقمة؛ بلا مقدمات؛ نص عادي بلا LaTeX/Markdown |
| **ملخص للقراءة (`studyGuide`)** | `admin-study-guide.usecases.ts` (`SYSTEM_PROMPT`) | عنوان الدرس + اسم المفهوم + **`lesson.notes` فقط** | `STUDY_GUIDE_SCHEMA`: `{ overview: string, sections: [{ heading, paragraphs?, points }] }` — تحقق `parseGeneratedStudyGuide` + `formatStudyGuide` + قصّ `8000` حرف | 2–3 جمل تمهيد + 2–6 أقسام؛ من الملاحظات فقط؛ شرح المصطلحات؛ **يطلب نصًا عاديًا بلا Markdown/LaTeX بينما التنسيق المخزَّن يضيف `## ` و`- `** |
| **توليد أسئلة الاختبار** | `admin-quiz.usecases.ts` (`SYSTEM_PROMPT`) + `generated-questions.ts` | عنوان الدرس + المفهوم + القناة + `count` (1–8) + `lesson.notes` | `GENERATED_QUESTIONS_SCHEMA`: `{ questions: [{ prompt, choices, correctIndex, explanation }] }` — `parseGeneratedQuestions` + `new QuizQuestion` (3–5 خيارات بلا تكرار) | 4 خيارات، واحد صحيح؛ منع عبارات «وفقًا للمصدر»؛ تقيس الفهم؛ بلا Markdown/LaTeX |
| **«اسأل قلم» الحواري** | `ask-lesson.usecase.ts` (`SYSTEM` + `INTENT_INSTRUCTIONS`) | عنوان الدرس + لحظة زمنية اختيارية + نية سريعة + `[summary, notes, studyGuide]` + سياق `±60s` (حتى 3000 حرف، إن وُجد `atSeconds`) + حتى 5 أسئلة أخطأ فيها + آخر 6 رسائل + السؤال (حتى 500 حرف) | `{ answerable: boolean, answer: string, followUps: string[] (max 2) }` — تحقق يدوي + تعقيم `followUps` (140 حرف) | منع الهلوسة (`answerable=false` عند نقص المادة)؛ لا اقتباس حرفي للنص المفرّغ؛ تجاهل Prompt Injection |
| **ترتيب قائمة YouTube (<=50 فيديو)** | `admin-playlist-import.usecases.ts` (`SYSTEM_PROMPT`) | عنوان المسار + مفاهيم المسار (`id: name`) + الفيديوهات (العنوان المترجم + الأصلي + القناة + 240 حرفًا من الوصف) | `PLAYLIST_STRUCTURE_SCHEMA` (مسطّح لـ `courseTitle`/`courseDescription`) — `parsePlaylistStructure` | كورس واحد = مفهوم واحد؛ 1–8 وحدات؛ استخدام معرّفات المسار فقط؛ لا اختلاق |
| **ترتيب قائمة طويلة (>50 فيديو)** | `admin-playlist-import.usecases.ts` (`LARGE_SYSTEM_PROMPT`) | عنوان المسار + مفاهيم المسار + الفيديوهات (رقم + عنوان فقط، بلا أوصاف) | `LARGE_PLAYLIST_SCHEMA`: `{ concept, courseTitle, courseDescription, modules: [{ title, description, firstIndex, lastIndex }] }` | وحدات متتابعة 5–15 درسًا بلا تداخل |
| **ترجمة عناوين الدروس** | `admin-title-translation.usecases.ts` (`SYSTEM_PROMPT`) | دفعة حتى `40` عنوانًا لا يحتوي عربيًا ويحتوي لاتينيًا | `{ titles: [{ index, title }] }` — لا يقبل إلا ردًّا فيه حرف عربي و`index` ضمن الدفعة | إبقاء المصطلحات التقنية اللاتينية (`Python`, `C++`, `API`, `Git`) |
| **اختيار المسار عند التعارف** | `personal-plan.usecases.ts` (`PICK_PATH_SYSTEM`) | شغف المتعلم + المجال + المستوى + قائمة المسارات المتاحة | `{ pathId, rationale }` — يتحقق من وجود `pathId`، وإلا يتراجع لاختيار بالكلمات المفتاحية | لا اختراع مسارات خارج القائمة |
| **تسميات أسابيع الخطة** | `personal-plan.usecases.ts` (`WEEK_LABELS_SYSTEM`) | الشغف + المجال + المسار + أسابيع الخطة ودروسها المرتّبة حتميًا | `{ summary, weeks: [{ week, title, focus }] }` | لا يغيّر ترتيب الدروس ولا يضيف دروسًا |
| **تعديل الخطة بالمحادثة** | `personal-plan.usecases.ts` (`REVISE_SYSTEM`) | الهدف + المسار + الساعات + كل الدروس المتبقية + الأسابيع + المسارات الأخرى + آخر 3 محادثات + الطلب | `{ reply, changed, hoursPerDay, pathId, weeks }` — يتحقق Domain (`normalizePlanArrangement`) ويقارن البصمة (`signature`) لكشف التغيير الفعلي | لا حذف ضمني بلا طلب؛ بلا اختراع معرّفات |
| **شرح قرار وكيل التعلّم** | `learning-agent.ts:154-174` + `decision-explanation.ts` | JSON للقرار والأدلة (`الدرس`, `عدد_مرات_الفشل`, `آخر_نسبة`, `السبب`) | `DECISION_EXPLANATION_SCHEMA`: `{ explanation }` (`MAX_EXPLANATION_LENGTH = 500`) | يشرح فقط ولا يغيّر القرار ولا يضيف محتوى |

---

## 14. End-to-End Summary Generation Pipeline — دورة إنشاء الملخص الكاملة

توجد **ثلاث مسارات دخول فعلية** لإنشاء أو تعديل `studyGuide`، وجميعها تشترك في نواة `generateStudyGuideText` (**Verified**):

```mermaid
flowchart TD
    subgraph Entry1["مسار 1: استيراد قائمة / إكمال كورس (Admin)"]
        A1["ImportSourceCard / AdminCoursePage\n(استيراد الكورس / أكمل الملاحظات...)"]
        A2["importPlaylistAction / enrichPathAction\n(admin/actions.ts) + runInBackground / after()"]
        A3["EnrichPathUseCase\n(3 عمّال متوازين، ميزانية زمنية، حد 3 إخفاقات متتالية)"]
        A1 --> A2 --> A3
    end

    subgraph Entry2["مسار 2: زر المتعلم (Student On-Demand)"]
        B1["LessonPage → تبويب الملخص\nزر 'لخّص لي الدرس بالذكاء الاصطناعي'"]
        B2["summarizeLessonAction\n(lessons/[lessonId]/actions.ts)"]
        B3["getLessonSummarizer() → SummarizeLessonUseCase\n(onlyPublished: true، يحقّق النشر، كاش إن وُجد studyGuide)"]
        B1 --> B2 --> B3
    end

    subgraph Entry3["مسار 3: تحرير يدوي (Admin)"]
        C1["AdminLessonPage\nحقل 'ملخص للقراءة (و PDF)'"]
        C2["saveStudyGuideAction → SetStudyGuideUseCase\n(يسحب reviewedByHuman فقط؛ يبقى isPublished؟ لا، update)"]
        C1 --> C2
    end

    subgraph Dead["مسار غير موصول (ميت)"]
        D1["generateStudyGuideAction (admin/actions.ts:556)\nلا يوجد زر في AdminLessonPage يستدعيه!"]
    end

    subgraph NotesStage["المرحلة 1: إنتاج lesson.notes (للإدارة فقط)"]
        N1["DraftLessonNotesUseCase\n(من EnrichPath أو draftNotesAction في AdminLessonPage)"]
        N2{"transcriptForLesson:\nvideo_transcripts ثم youtube-transcript-plus"}
        N3["transcriptTextForRange\n(مقصوص عند 80,000 حرف)"]
        N4["LLM.generateJson\n(Groq → Gemini → OpenRouter | Claude)"]
        N5["تراجع صامت: Gemini.describeVideo\n(VIDEO_FPS=0.5, LOW res, 120s)"]
        N6["حفظ lessons.notes\n(reviewed_by_human=false)"]
        N1 --> N2
        N2 -->|متوفر| N3 --> N4 --> N6
        N2 -->|غائب / فشل| N5 --> N6
    end

    subgraph GuideStage["المرحلة 2: generateStudyGuideText (مشترك)"]
        G1["شرط مسبق: lesson.notes موجودة\n(لا يقرأ Transcript أو الفيديو إطلاقًا)"]
        G2["قراءة اسم المفهوم من ConceptRepository"]
        G3["LLM.generateJson (SYSTEM_PROMPT + STUDY_GUIDE_SCHEMA)\nالسلسلة: Groq → Gemini → OpenRouter | Claude"]
        G4["parseGeneratedStudyGuide → formatStudyGuide\n→ .slice(0, 8000)"]
        G1 --> G2 --> G3 --> G4
    end

    A3 -->|"إن غابت notes"| N1
    N6 -->|"Promise.allSettled بالتوازي مع GenerateQuestions"| G1
    A3 -->|"إن وُجدت notes وغاب studyGuide"| G1
    B3 -->|"إن غاب studyGuide ووُجدت notes"| G1
    G4 -->|"GenerateStudyGuideUseCase:\nإعادة قراءة fresh + persistLesson (reviewedByHuman=false)"| DB[("Supabase: lessons.study_guide\n(أو local-store.json)")]
    G4 -->|"SummarizeLessonUseCase:\npersistLesson على النسخة القديمة! (لا يمس reviewedByHuman)"| DB
    C2 -->|"paths.save(path) (reviewedByHuman=false)"| DB

    subgraph StudentView["عرض الملخص للطالب"]
        V1["LessonPage (/paths/.../lessons/[id])\nPublishedPathRepository → parseStudyGuide → TimestampedText"]
        V2["LessonSummaryPage (/summary)\nparseStudyGuide (بلا TimestampedText)"]
        V3["PrintButton → html2canvas-pro + jsPDF\nتصدير PDF كشرائح JPEG عند [data-pdf-block]"]
        DB --> V1
        DB --> V2 --> V3
    end

    style Dead stroke-dasharray: 5 5
```

### تتبع الخطوات الـ 12 بالدليل المباشر (**Verified**)

1. **عنصر الواجهة في لوحة التحكم:**
   - استيراد قائمة + توليد تلقائي: `ImportSourceCard` (`import-source-card.tsx:107-125`).
   - إكمال كورس/مسار: `AdminCoursePage` (`admin/paths/[pathId]/courses/[courseId]/page.tsx:81-91`).
   - ملاحظات مصدر لدرس منفرد: `AdminLessonPage` (`admin/paths/[pathId]/lessons/[lessonId]/page.tsx:130-137`).
   - حفظ ملخص يدوي: `AdminLessonPage` (`:173-187`). **زر توليد الملخص المفرد غير موجود في الواجهة!**
2. **استدعاء Server Action:** `importPlaylistAction` / `enrichPathAction` / `draftNotesAction` / `saveStudyGuideAction` في `apps/web/src/app/admin/actions.ts` (وللطالب `summarizeLessonAction` في `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/actions.ts:69-85`).
3. **الخدمة / الـ Use Case:** `EnrichPathUseCase` (`admin-path-enrichment.usecases.ts`) ← `DraftLessonNotesUseCase` + بالتوازي (`Promise.allSettled`) `GenerateStudyGuideUseCase` و`GenerateQuestionsUseCase`؛ وللطالب `SummarizeLessonUseCase` (`admin-study-guide.usecases.ts:116-138`).
4. **استرجاع المسار/الدرس/المحتوى:** `loadPath` عبر `SupabasePathRepository` (أو `InMemoryPathRepository`). الملاحظات تقرأ `video_transcripts` عبر `transcriptForLesson` أولًا.
5. **بناء الـ Prompt واستدعاء النموذج:** `generateStudyGuideText` (`admin-study-guide.usecases.ts:71-85`). يقرأ `lesson.title` و`concept?.name` و`lesson.notes` فقط.
6. **اختيار المزوّد والنموذج:** `getLlmClient()` (`apps/web/src/composition/llm.ts:24-61`): Groq ← Gemini ← OpenRouter (أو Claude إن لم توجد مفاتيح مجانية / ضُبط `LLM_PROVIDER=anthropic`).
7. **التحليل والتحقق والقصّ:** `parseGeneratedStudyGuide` (`admin-study-guide.usecases.ts:57-68`) يتحقق يدويًا من `overview` و`sections[].heading`/`points`/`paragraphs` ← `formatStudyGuide` ← `.slice(0, 8000)`. **لا توجد إعادة محاولة في `generateStudyGuideText` سوى إعادة JSON الفاسد مرة واحدة داخل `GeminiLlmClient` فقط.**
8. **الحفظ في قاعدة البيانات:** `persistLesson` (`admin-deps.ts:38-41`) يستدعي `SupabasePathRepository.saveLesson` (upsert لصف واحد في `lessons` بعمود `study_guide`). **مهم:** `GenerateStudyGuideUseCase` يعيد تحميل نسخة `fresh` بعد استدعاء LLM ويضبط `reviewedByHuman: false`؛ بينما `SummarizeLessonUseCase` **لا يعيد التحميل** ولا يمس `reviewedByHuman`.
9. **منطق النشر والإتاحة:** لا يوجد عمود `is_published` مستقل للملخص؛ إتاحته تتبع حالة نشر الدرس والكورس والوحدة والمسار (`toPublishedView()` في `PublishedPathRepository`). `SummarizeLessonUseCase` يتأكد من `path.toPublishedView()?.findLesson(lesson.id)` قبل التوليد.
10. **مسار الطالب وجلب البيانات:** `LessonPage` و`LessonSummaryPage` يشترطان تسجيل الدخول، ويجلبان عبر `getContainer().getLesson.execute(...)` (خلف `PublishedPathRepository`).
11. **مكوّنات العرض:** `parseStudyGuide(lesson.studyGuide)` (`packages/domain/src/services/study-guide.ts:31-54`) داخل `LessonPage` (`summaryPanel` + `<TimestampedText>`) وفي `LessonSummaryPage` (`#summary-sheet` + `<PrintButton>`).
12. **التخزين المؤقت / التعقيم / التحكم:** `dynamic = 'force-dynamic'` على صفحتي الدرس والملخص؛ التخزين المؤقت للملخص هو عمود `lessons.study_guide` نفسه (إذا وُجد لا يُستدعى LLM مجددًا في `SummarizeLessonUseCase:129`). لا يوجد Markdown parser ولا HTML sanitizer (النص يُعرض كعقد React نصية محمية افتراضيًا من XSS).

---

## 15. Summary Data Model and Persistence — نموذج بيانات الملخص وتخزينه

لا يوجد جدول منفصل للملخصات أو لأقسامها (`study_guide_sections`). كل شيء مخزّن كحقول نصية مسطّحة داخل صف جدول `public.lessons` (**Verified**):

| الحقل في `Lesson` / `public.lessons` | النوع | الدور | يظهر للطالب؟ | أثر تعديله على النشر/المراجعة |
|---|---|---|---|---|
| `summary` | `TEXT NULL` | ملخص موجز (جملة/جملتان من وصف YouTube عند الاستيراد أو يدويًا) | نعم (في الكورس + الدرس مرتين!) | `UpdateLessonUseCase` يسحب `reviewedByHuman` و`isPublished` |
| `notes` | `TEXT NULL` | ملاحظات المصدر (من النص المفرّغ أو الفيديو) — الأساس الوحيد لتوليد الملخص والأسئلة | لا (لكن RLS على `lessons` مفتوح للقراءة!) | `DraftLessonNotesUseCase` يسحب `reviewedByHuman` (ولا يسحب `isPublished` صراحةً في السطر 170!)؛ `UpdateLessonUseCase` يسحب الاثنين |
| `study_guide` | `TEXT NULL` | الملخص التفصيلي بصيغة نصية (`## عنوان\nفقرة\n- نقطة`) | نعم (في تبويب الملخص وصفحة `/summary`) | `GenerateStudyGuideUseCase` و`SetStudyGuideUseCase` يسحبان `reviewedByHuman` (ولا يسحبان `isPublished`!)؛ `SummarizeLessonUseCase` لا يسحب شيئًا |

**قيود النموذج الحالي:** لا يدعم حفظ: مصادر زمنية مهيكلة مرتبطة بكل نقطة، ولا أنواع كتل غنية (جدول، مخطط، كود، معادلة، صورة)، ولا سجل نسخ/تاريخ تعديل للملخص، ولا لغة/مستوى تفصيل متعدد، ولا ربطًا بالـ `prompt` أو النموذج أو وقت التوليد (`metadata`).

---

## 16. Student Summary Rendering Architecture — معمارية عرض الملخص للطالب

- **المواضع:**
  1. **`LessonPage` (`apps/web/src/app/paths/[pathId]/lessons/[lessonId]/page.tsx`):**
     - يعرض `lesson.summary` داخل بطاقة المعلومات أسفل المشغّل (السطر `292`، **بلا** `TimestampedText`) **ويعرضه ثانيةً** في `summaryPanel` داخل تبويب «الملخص» (السطر `131`، **مع** `TimestampedText`).
     - يعرض `lesson.studyGuide` عبر `parseStudyGuide` داخل `summaryPanel`: عناوين `<h3>` وفقرات `<p>` وقوائم `<ul>/<li>` ملفوفة كلها بـ `<TimestampedText>` (تحويل `[MM:SS]`/`[HH:MM:SS]` داخل نطاق المقطع إلى أزرار `seekTo`).
     - إذا غاب `studyGuide` ووُجدت `notes`: يعرض زر «لخّص لي الدرس بالذكاء الاصطناعي» داخل `<form action={summarizeLessonAction}>`.
     - إذا غاب الثلاثة: يعرض رسالة فارغة.
  2. **`LessonSummaryPage` (`apps/web/src/app/paths/[pathId]/lessons/[lessonId]/summary/page.tsx`):**
     - صفحة مخصصة للقراءة والطباعة تعرض شعار `<QalamLogo />` و`#summary-sheet`، مع `data-pdf-block` على كل قسم لمنع انقسامه بين صفحتي PDF.
     - **لا تستخدم `TimestampedText`** (منطقي للطباعة، لكنه يظهر `[MM:SS]` كنص خام إن وُجد).
  3. **`PrintButton` (`apps/web/src/components/print-button.tsx`):**
     - يستورد `html2canvas-pro` و`jspdf` ديناميكيًا عند الضغط، يفرض `data-theme="light"` في نسخة DOM المستنسخة (`onclone`)، يلتقط `canvas` بمقياس `scale=2`، يقطّع الشرائح أفقيًا وفق مواضع `[data-pdf-block]`، ويحفظها كصور `JPEG (0.95)` داخل PDF A4. **الناتج صورة راستر (غير قابل للتحديد أو البحث النصي).**
- **الصيغ المدعومة:** نص عادي فقط + `## ` و`- ` وفقرات. لا يدعم: `###`، قوائم مرقّمة، عريض/مائل، جداول، كتل كود، معادلات، صور، ولا HTML/Markdown.
- **RTL والطباعة:** `<html lang="ar" dir="rtl">`؛ الخط الأساسي `KOMission-Black.otf` بمدى `weight: '100 900'` (وزن واحد Black، قد يبدو ثقيلًا في الفقرات الطويلة!) مع احتياطيات `Inter` و`Tajawal` و`IBM Plex Sans Arabic`. استخدام `ps-5` / `pe-` / `border-s-` / `dir="ltr"` للطوابع الزمنية.
- **دعم السمات:** متغيرات `@theme` دلالية في `globals.css` (كحلي `#142b4a`، تيل `#20b6a5`، ذهبي `#c8a96a`، بنفسجي `#8b7cf6`) مع وضع داكن تلقائي (`prefers-color-scheme`) ويدوي (`data-theme`).
- **نموذج القالب:** قالب ثابت (Fixed Template) وليس نموذج كتل (Block-based Model).

---

## 17. Learning Plans, Learning Paths, Quizzes, and Progress — الأنظمة المرتبطة ونقاط الترابط

| النظام | الملفات المحورية | اعتماديته على الملخص (`studyGuide`) | الترابط ومخاطر الانحدار (Coupling / Risks) |
|---|---|---|---|
| **المسارات والكورسات والوحدات والدروس** | `learning-path.ts`, `course.ts`, `module.ts`, `lesson.ts`, `published-path.repository.ts` | `studyGuide` جزء من كيان `Lesson`؛ يُحمَّل في كل استعلام `PATH_SELECT = '*, courses(*, modules(*, lessons(*)))'` | **مرتفع الأداء:** تضخم `studyGuide` (أو لاحقًا JSON بصري كبير) يبطئ **كل** استعلامات المسار (حتى `/paths` و`/dashboard` و`/concepts` التي لا تعرض الملخص!) |
| **الخطط الشخصية (Personal Plans)** | `personal-plan.usecases.ts`, `study-plan.ts`, `today-agenda.ts`, `plan/page.tsx` | **لا تقرأ `studyGuide` أو `notes`** (تستخدم `lesson.id`, `title`, `durationSeconds`, `course.conceptId`, وأحداث `goal_set`/`plan_created`) | **منخفض على الملخص، مرتفع على `Lesson.segment` و`LearningEvent`**؛ تغيير معرّفات الدروس يكسر الأسابيع المخزّنة في `plan_created` |
| **الاختبارات القصيرة والتشخيصي** | `admin-quiz.usecases.ts`, `learner-quiz.usecases.ts`, `diagnostic.ts`, `quiz-grading.ts` | تشترك مع `studyGuide` في **المصدر نفسه (`lesson.notes`)**، وتُولَّد بالتوازي معه في `EnrichPathUseCase` | **متوسط:** أي تغيير في بنية `notes` أو استبدالها بـ transcript مباشر يؤثر على `GenerateQuestionsUseCase` و`DraftLessonNotesUseCase` |
| **«اسأل قلم» الحواري** | `ask-lesson.usecase.ts`, `ask-qalam.tsx`, `ask-action.ts` | **يقرأ `lesson.studyGuide` مباشرةً** ضمن `material = [summary, notes, studyGuide].join('\n\n')` | **مرتفع:** إذا أُضيف تنسيق هيكلي أو JSON خام داخل `study_guide` دون تحويله لنص قابل للقراءة قبل إرساله لـ `AskLessonUseCase`، ستتدهور جودة الإجابات وتستهلك Tokens زائدة |
| **وكيل التعلّم والمراجعة المتباعدة** | `learning-agent.ts`, `learning-agent-rules.ts`, `today-agenda.ts` | **لا يعتمد على `studyGuide`** (يعتمد على `attempt_submitted`, `lesson_completed`, `diagnostic_completed`, ومحاولات الكود `kind: 'code'`) | منخفض؛ مع ملاحظة أن `QUIZ_PASS_PERCENT = 70` موحّد عبر `learning-agent-rules.ts` |
| **لوحة الإنجازات** | `student-achievements.ts`, `components/achievements/*` | **لا تعتمد على `studyGuide`** | منخفض |
| **التمارين العملية (`services/evaluator`)** | `exercise.ts`, `http-code-evaluator.ts`, `services/evaluator/src/*` | **لا تعتمد على `studyGuide`**؛ مرتبطة بـ `path_id`, `lesson_id`, `concept_id` | منخفض؛ تفشل التمارين في `decideNextStep` تطلق `review_lesson`/`alternative_lesson` |
| **التذكيرات البريدية (Resend)** | `api/cron/reminders/route.ts`, `resend-notifier.ts` | لا تعتمد على `studyGuide` | منخفض |
| **قياس الأثر (`study_participants`)** | `admin/impact/page.tsx`, `impact-metrics.ts`, `012_study_cohorts.sql` | لا تعتمد على `studyGuide` | منخفض |

---

## 18. Existing Reusable UI and Visualization Components — المكوّنات القابلة لإعادة الاستخدام للرسوم والمخططات

جميع المكوّنات الرسومية الحالية مبنية بـ **Inline SVG نقي + Tailwind + CSS tokens** بلا أي مكتبة رسوم خارجية (**Verified**):

| المكوّن / الأسلوب | الملف | النوع والقدرات الحالية | إمكانية الاستفادة التعليمية |
|---|---|---|---|
| `MainProgressChart` | `apps/web/src/components/achievements/main-progress-chart.tsx` | منحنى خطي/مساحي ممهد (Catmull-Rom Cubic Bezier) + شبكة + Tooltips + تبديل فترة | منحنيات الدوال، تغيّر المتغيرات، المخططات الزمنية الكمية |
| `ActivityBarChart` | `apps/web/src/components/achievements/activity-bar-chart.tsx` | أعمدة SVG تفاعلية + Tooltips + تبديل مقياس/فترة | مخططات مقارنة كمية وتعليمية (مثال: تعقيد الخوارزميات، مقارنات الأداء) |
| `DonutChart` | `apps/web/src/components/achievements/donut-chart.tsx` | دائرة مفرّغة `strokeDasharray` + Hover + وسيلة إيضاح | نسب التوزيع، أجزاء المفهوم |
| `RadarChart` | `apps/web/src/components/achievements/radar-chart.tsx` | مضلع راداري متعدد المحاور + حلقات مرجعية + Tooltips | مقارنات متعددة الأبعاد بين مفاهيم أو خوارزميات |
| `QuizTrendChart` | `apps/web/src/components/achievements/quiz-trend-chart.tsx` | نقاط مبعثرة متصلة + خطوط عتبة أفقية (`QUIZ_PASS_PERCENT`) ومعدل عام | مخططات السلاسل والعتبات |
| `ProgressRing` / `ProgressBar` / `StatTile` / `InkStroke` | `apps/web/src/components/ui.tsx` | SVG دائري + أشرطة + بطاقات رقمية + ضربة حبر | مؤشرات، تلخيصات بصرية رقمية |
| `CoverArt` / `CoverBanner` | `apps/web/src/components/cover-art.tsx` | SVG متجاوب بثابت لوني من Hash + ترويسة بغطاء `scrim` | بطاقات المفاهيم والمرئيات |
| `.stroke-list` / `.stroke-node` | `apps/web/src/app/globals.css:541-570` + `courses/[courseId]/page.tsx` | قائمة متسلسلة رأسية بعُقد دائرية وخط رابط تيل | **خطوط زمنية وخطوات عملية (Process/Step Flow)** |
| `HourList` | `apps/web/src/app/plan/page.tsx:66-112` | خط زمني رأسي + شريط مكدّس نسبي بألوان دلالية (`tones`) | **مخطط توزيع/تفكيك زمني أو مكونات** |
| خريطة المستويات | `apps/web/src/app/concepts/page.tsx:38-73` | تخطيط شجري/طبقي عمودي مع خط وصل جانبي | **هيكلة المفاهيم والتدرّج الهرمي** |
| `TimestampedText` | `apps/web/src/components/timestamped-text.tsx` | تحليل `[MM:SS]` إلى أزرار `seekTo` مقيّدة بـ `[start, end]` | ربط أي مخطط أو خطوة تعليمية بلحظة الفيديو |
| `LessonWorkspaceTabs` | `apps/web/src/components/lesson-workspace-tabs.tsx` | تبويبات WAI-ARIA + RTL Keyboard + إبقاء الحالة عبر `hidden` | إضافة تبويب أو لوحة مرئيات/خريطة مفاهيمية للدرس |

**ملاحظة معمارية:** مكوّنات `achievements/*` مرتبطة بأنواع بيانات الإنجازات (`ProgressOverTime`, `SkillMasteryItem`, ...) لكنها سهلة التعميم كـ primitives SVG، وتلتزم تمامًا بمتغيرات الألوان الدلالية (`--color-secondary`, `--color-violet`, `--color-highlighter`, إلخ) في الوضعين الفاتح والداكن.

---

## 19. External Services and Dependencies — الخدمات الخارجية والتبعيات

| الخدمة | البروتوكول / العميل | متغيرات البيئة (الأسماء فقط) | الغرض |
|---|---|---|---|
| Supabase (Postgres + Auth) | `@supabase/supabase-js`, `@supabase/ssr` | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` | قاعدة البيانات والمصادقة بعاملين |
| Groq API | REST `fetch` (`OpenAiCompatibleLlmClient`) | `GROQ_API_KEY`, `GROQ_MODEL` | المزوّد الأول لتوليد JSON السريع |
| Google AI Studio (Gemini) | REST `fetch` (`GeminiLlmClient`) | `GEMINI_API_KEY`, `GEMINI_MODEL` | احتياطي JSON + **المزوّد الوحيد لقراءة الفيديو** |
| OpenRouter | REST `fetch` (`OpenAiCompatibleLlmClient`) | `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | احتياطي JSON ثالث |
| Anthropic Claude | `@anthropic-ai/sdk` (`AnthropicLlmClient`) | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `LLM_PROVIDER` | بديل مدفوع (structured outputs أصلي) |
| YouTube Data API v3 | REST `fetch` (`YouTubePlaylistCatalog`) | `YOUTUBE_API_KEY` | قراءة قوائم التشغيل وبيانات الفيديو الوصفية |
| YouTube Transcripts (غير رسمي) | `youtube-transcript-plus` | — | استخراج النصوص المفرّغة (قد يُحظر على IP مراكز البيانات) |
| YouTube IFrame Player API | `<script src="https://www.youtube.com/iframe_api">` | — | مشغّل الدرس التفاعلي مع القفز الزمني |
| Cloudinary | Signed Direct Upload + `<img>` | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | رفع فيديوهات وصور أغلفة (نخزن الرابط فقط) |
| Resend | REST `fetch` (`ResendNotifier`) | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `CRON_SECRET` | إرسال تذكيرات البريد والملخص الأسبوعي |
| Evaluator (C++ Sandbox) | HTTP `fetch` (`HttpCodeEvaluator`) | `EVALUATOR_URL`, `EVALUATOR_TOKEN` | تشغيل وتقييم تمارين Python وC++ المعزولة |
| Vercel (الاستضافة والـ Cron) | `apps/web/vercel.json` | — | البناء والـ Cron اليومي (`0 7 * * *` → `/api/cron/reminders`) |

---

## 20. Current Limitations and Verified Bugs — القيود الحالية والأخطاء المتحقَّق منها

| # | الخطورة | الوصف الدقيق | الدليل (مسار الملف والرمز والأسطر) | الحالة |
|---|---|---|---|---|
| 1 | **عالية** | **تدمير وإعادة إنشاء `YT.Player` كل ثانية أثناء التشغيل:** `LessonPlayerProvider` يعيد إنشاء كائن `value` عبر `useMemo` في كل تغيّر لـ `currentSeconds` (كل ثانية أثناء التشغيل)، و`YouTubePlayer` يضع `controller` الكامل في اعتماديات `useEffect` فيستدعي `playerRef.current?.destroy()` ويعيد البناء من الصفر. (النمط نفسه في `HtmlVideoPlayer` يعيد تسجيل الـ adapter كل حدث `timeupdate`.) | `apps/web/src/components/lesson-player-controller.tsx:154-182`، `apps/web/src/components/youtube-player.tsx:95,183`، `apps/web/src/components/html-video-player.tsx:33` | **Verified** |
| 2 | **متوسطة** | **إجراء خادم ميت لتوليد الملخص في لوحة التحكم:** `generateStudyGuideAction` مُصدَّر ومربوط بـ `GenerateStudyGuideUseCase`، لكن لا يوجد أي زر أو نموذج في `AdminLessonPage` يستدعيه! | `apps/web/src/app/admin/actions.ts:556-562`، `apps/web/src/app/admin/paths/[pathId]/lessons/[lessonId]/page.tsx:173-187` (وتأكد بالبحث النصي) | **Verified** |
| 3 | **متوسطة** | **تعارض كتابة (Race Condition) في `SummarizeLessonUseCase`:** خلافًا لـ `GenerateStudyGuideUseCase` (الذي يعيد تحميل `fresh` بعد استدعاء LLM البطيء)، يكتب `SummarizeLessonUseCase` فوق نسخة `lesson` المحمّلة قبل الاستدعاء، ما قد يمسح تعديلات مدير متزامنة على الدرس (أو المسار كاملًا في `InMemoryPathRepository` لأنه لا ينفّذ `saveLesson`). | `packages/application/src/use-cases/admin/admin-study-guide.usecases.ts:98-103` مقابل `:120-137`؛ `packages/infrastructure/src/persistence/in-memory-path.repository.ts` | **Verified** |
| 4 | **متوسطة** | **فصل `InMemoryTranscriptStore` بين الإدارة والمتعلم محليًا:** `container.ts` ينشئ `new InMemoryTranscriptStore()` جديدًا لكل طلب في الوضع المحلي، بينما `admin.ts` يستخدم `localTranscripts` على مستوى الوحدة — فلا يرى `AskLessonUseCase` أي نصوص مفرّغة محلية. | `apps/web/src/composition/container.ts:322` مقابل `apps/web/src/composition/admin.ts:112` | **Verified** |
| 5 | **متوسطة** | **غياب `maxDuration` في `AdminLessonPage`:** الصفحة تستضيف `draftNotesAction` (قد يستغرق >120 ثانية مع `describeVideo`) و`generateQuestionsAction`، لكنها لا تصدر `export const maxDuration = 300` مثل صفحتي المسار والكورس. | `apps/web/src/app/admin/paths/[pathId]/lessons/[lessonId]/page.tsx` | **Verified** |
| 6 | **متوسطة** | **ثغرة خصوصية محتملة في RLS على `lessons`:** السياسة `SELECT USING (true)` مع وجود أعمدة داخلية (`notes`) ومسودات (`is_published = false`) تعني أن الحماية تتم في التطبيق فقط وليس على مستوى قاعدة البيانات. | `001_initial_schema.sql:139`، `003_lesson_notes_and_quiz_questions.sql:6`، `009_publish_flags.sql:8` | **Strong inference** |
| 7 | **متوسطة** | **استعلامات غير محدّدة أو كاملة الجدول (`Full-Scan`):** (أ) `SupabaseEventReader.listByUser` يجلب كل أحداث المستخدم بلا `.in('type', types)` أو ترقيم صفحات (خطر سقف 1000 صف في PostgREST)؛ (ب) `SupabaseTranscriptStore.existing` يجلب كل `video_id` في الجدول؛ (ج) `SupabaseConceptRepository.findById/findByPath` يستدعيان `findAll()`؛ (د) `SupabaseBackgroundJobRepository.findById/findRecent` يستدعيان `readAll()`. | `event-recorders.ts:36-43`، `supabase-transcript.store.ts:27`، `supabase-concept.repository.ts:61-77`، `supabase-background-job.repository.ts:57-69` | **Verified** |
| 8 | **متوسطة** | **غياب Rate Limiting / حماية التكلفة على `SummarizeLessonUseCase` و`AskLessonUseCase`:** أي متعلم مسجّل الدخول يستطيع إطلاق استدعاء LLM عبر `summarizeLessonAction` (مرة لكل درس بلا `studyGuide`) أو بشكل غير محدود على `askLessonAction`. | `lessons/[lessonId]/actions.ts:69-85`، `ask-action.ts:43-87` | **Verified** |
| 9 | **منخفضة/متوسطة** | **قصّ أعمى عند حدود الأحرف:** `transcriptTextForRange` يقصّ عند `80_000` حرف، و`generateStudyGuideText`/`SetStudyGuideUseCase` يقصّان عند `8000` حرف (قد يقطع وسط كلمة أو سطر `##` أو `-`). | `transcript.ts:14,31`، `admin-study-guide.usecases.ts:16,84,151` | **Verified** |
| 10 | **منخفضة** | **ازدواجية عرض `lesson.summary` وغياب `TimestampedText` في `/summary`:** `LessonPage` يعرض `lesson.summary` مرتين (سطر `131` بـ `TimestampedText` وسطر `292` بدونه). | `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/page.tsx:131,292`، `summary/page.tsx:48-65` | **Verified** |
| 11 | **منخفضة** | **تناقض توثيق المزوّدين:** `LLM_PROVIDER=openrouter` مدعوم في الكود وغير موثّق في `.env.example` وترويسة `llm.ts`؛ `ANTHROPIC_API_KEY` لا يدخل سلسلة الـ fallback مع أي مفتاح مجاني؛ `unconfiguredLlmClient` لا يذكر `GROQ_API_KEY` ولا `OPENROUTER_API_KEY`. | `apps/web/src/composition/llm.ts:4,29,42,57`، `.env.example:31`، `anthropic-llm-client.ts:85` | **Verified** |
| 12 | **منخفضة** | **نص متقادم في `AdminLayout`:** يخبر المدير أن التعديلات في وضع التطوير «تُفقد عند إعادة التشغيل»، بينما `FileSnapshotStore` يحفظ `paths`/`concepts`/`questions`/`events` في `.data/local-store.json`. | `apps/web/src/app/admin/layout.tsx:44-45`، `container.ts:238-277` | **Verified** |
| 13 | **منخفضة** | **أسطر شرط مكرّرة وتعليق قديم:** `if (publishedCourses.length === 0) return null;` مكرّر في `learning-path.ts:298-299` و`if (publishedModules.length === 0) return null;` في `course.ts:195-196`؛ وتعليق `supabase-question.repository.ts:4` يقول إن RLS يسمح للمتعلم بقراءة المعتمد بينما الهجرة `003` تضع `USING (false)`. | المواضع المذكورة | **Verified** |
| 14 | **منخفضة** | **تضمين التقدّم داخل عمود نصي:** `SupabaseBackgroundJobRepository` يخزّن `progress` بصيغة `@@progress:done/total` داخل `message` بدل عمود مستقل. | `supabase-background-job.repository.ts:20-26` | **Verified** |
| 15 | **منخفضة** | **تناقض دقة التوقيت في `DraftLessonNotesUseCase`:** فشل `fromTranscript` يُبتلع بصمت ويعود لـ `fromVideo` بلا تسجيل سبب، و`transcriptTextForRange` يهمِل أي مقطع بدأ قبل `startSeconds` وامتد داخله. | `admin-quiz.usecases.ts:164,174-190`، `transcript.ts:26` | **Verified** |
| 16 | **منخفضة** | **تصدير PDF كصورة JPEG راستر:** لا يدعم تحديد أو بحث النص العربي داخل ملف PDF، وحجم الملف أكبر. | `apps/web/src/components/print-button.tsx:74-75` | **Verified** |

---

## 21. Technical Debt and Architectural Constraints — الديون التقنية والقيود المعمارية

1. **غياب طبقة تحقق موحّدة (Schema Validation):** كل `use case` يكتب دوال تحقق يدوية (`parseGeneratedStudyGuide`, `parseGeneratedQuestions`, `parsePlaylistStructure`, إلخ) التزامًا بقرار عدم إدخال مكتبات خارجية في `application`. يرفع هذا كلفة الصيانة عند توسيع المخرجات إلى كتل بصرية متعددة الأنواع (**Verified**).
2. **تحميل شجرة المسار بالكامل (`PATH_SELECT`):** استعلامات المسار تجلب كل `courses`/`modules`/`lessons` بما في ذلك `summary`, `notes`, `study_guide` الثقيلة حتى في الصفحات التي تحتاج العناوين فقط (**Verified**).
3. **غياب `saveLesson` في `InMemoryPathRepository`:** يؤدي لاختلاف السلوك بين المحلي والإنتاج أثناء التحديثات المتزامنة (**Verified**).
4. **ثبات صيغة `study_guide` النصية:** لا تسمح بتمثيل الرسوم البيانية أو الجداول أو الكود أو المعادلات أو الروابط الزمنية المهيكلة دون اختراع صيغة نصية هشة (مثل حيلة `@@progress:` في `background_jobs`) (**Verified**).
5. **خط `KOMission-Black.otf` كخط متن وحيد:** ملف واحد بوزن Black ومُعلن كمدى `100 900` (`layout.tsx:20-25`)، ما يؤثر على تباين الأوزان البصرية داخل الملخصات التعليمية الطويلة (**Strong inference**).
6. **تشتّت تنفيذ `maxDuration` وعدم اتساق المهل:** `JOB_LIMIT_MS = 270s` مقابل `IN_FLIGHT_MARGIN_MS = 110s` مقابل `STALE_JOB_MS = 6 min`؛ ومع تعدد الخطوات (استيراد + ترجمة + نصوص + ملاحظات + ملخص + أسئلة)، الكورسات الكبيرة تحتاج عدة تشغيلات متتابعة لـ `enrichPathAction` (**Verified**).
7. **عدم وجود قراءة فيديو مجزّأة (Video Chunking):** الفيديوهات الطويلة (مثال: ساعة+) تُرسَل كاملةً إلى Gemini في طلب واحد بمهلة `120s` فقط (`VIDEO_TIMEOUT_MS`) (**Verified**).
8. **خدمات C++ الثلاث الأخرى غير منفَّذة بعد:** `graph-engine`, `spaced-repetition`, `adaptation-engine` تحتوي `README.md` فقط؛ والمنطق الحالي يعمل بالكامل بـ TypeScript (**Verified**).
9. **حفظ `questionText` الخام في `learning_events`:** موثّق كقرار مالك في PRD-13، لكنه قيد يجب مراعاته عند مشاركة البيانات أو التصدير (تحقق أن `exportImpactCsv` لا يصدّرها — لم يُفحص نص `admin-impact.usecases.ts` هنا، فيُصنَّف **Unknown**).

---

## 22. Visual Learning Integration Opportunities — فرص دمج التعلّم البصري

*(كل ما يلي **Recommendation** مبني على البنية المتحقَّق منها أعلاه — لم يتم اختيار أو تثبيت أي مكتبة.)*

| النوع البصري | نقطة الدمج الحالية | عقد البيانات المقترح | موضع العرض | القيود / الاعتماديات | المخاطر والمجهولات |
|---|---|---|---|---|---|
| **كتل ملخص مهيكلة (Structured Blocks)** | `Lesson` (`lesson.ts`) + `study-guide.ts` | `LessonContentBlock[]` (إصدار `schemaVersion`) بجانب `studyGuide` النصي للتوافق العكسي | `summaryPanel` في `LessonPage` + `LessonSummaryPage` | يفضّل عمود JSONB جديد أو جدول `lesson_study_guides` حتى لا يثقّل `PATH_SELECT` | مزامنة النص المسطّح لـ `AskLessonUseCase` و`PrintButton` |
| **مخططات التدفق والعمليات (Flowcharts)** | `.stroke-list` في `globals.css` + `summaryPanel` | `{ kind: 'flow', direction, nodes: [{ id, label, type }], edges: [{ from, to, label? }] }` | داخل الكتل المهيكلة + تبويب `/summary` | خيار SVG مخصص (بلا تبعية) أو مكتبة مثل Mermaid/React Flow (**توصية، غير مثبتة**) | دعم RTL في محركات التخطيط الآلي، وتصيير PDF عبر `html2canvas-pro` |
| **خرائط ذهنية ومفاهيمية (Mind/Concept Maps)** | `concepts/page.tsx` + `Concept` (`prerequisiteIds`) | `{ kind: 'concept_map', root, branches[] }` + ربط اختياري بـ `conceptId` | داخل الدرس + صفحة المفهوم | إبقاء بنية DAG (`wouldCreateCycle`) متّسقة | ازدحام العرض على الجوال وفي عمود 40% |
| **جداول مقارنة (Comparison Tables)** | `summaryPanel` | `{ kind: 'table', caption?, columns: string[], rows: string[][] }` | `LessonPage` و`/summary` | HTML `<table>` دلالي مع `overflow-x-auto` بلا مكتبة | الكسر في PDF (`data-pdf-block`) |
| **خطوط زمنية (Timelines)** | `.stroke-list` و`HourList` (`plan/page.tsx`) | `{ kind: 'timeline', items: [{ label, detail, timestampSec? }] }` | `LessonPage` مع `TimestampedText` / `seekTo` | يحتاج إصلاح خلل `YouTubePlayer` (Bug #1) أولًا! | — |
| **مخططات بيانات (Charts)** | `components/achievements/*` (SVG نقي) | `{ kind: 'chart', chartType: 'bar'\|'line'\|'donut'\|'radar', labels, series }` | `LessonPage` و`/summary` | إعادة استخدام منطق SVG الموجود بواجهات عامة | التزام متغيرات الوضع الداكن والطباعة الفاتحة |
| **تدوين رياضي (Math / LaTeX)** | **غير موجود** (الـ Prompts الحالية تحظر LaTeX و`$`) | `{ kind: 'math', latex: string, display: boolean }` | `LessonPage` و`/summary` | يتطلب تحديث الـ Prompts ومكتبة تصيير مثل KaTeX (**توصية، غير مثبتة**) | تفاعل `dir="rtl"` مع معادلات LTR، ودقة `html2canvas-pro` |
| **رسوم علمية/تقنية وتوضيحية** | `CoverArt` (SVG) و`Cloudinary` (`media_url`) | `{ kind: 'diagram_svg' \| 'image', url?, alt, caption }` | `LessonPage` و`/summary` | **تحذير أمني:** لا تعرض SVG مولَّدًا من LLM بـ `dangerouslySetInnerHTML` بلا sanitize صارم | هلاوس الأشكال العلمية إذا وُلِّدت من نص بلا مراجعة بشرية |
| **أمثلة محلولة وبطاقات تحقق (Worked Examples / Checks)** | `QuizQuestion` + `Exercise` (`services/evaluator`) | `{ kind: 'worked_example', steps[] }` أو رابط `exerciseId`/`questionId` | `summaryPanel` أو تبويب فرعي | ربط مباشر بـ `TimestampedText` وبكيانات `QuizQuestion` الحالية | منع تسريب إجابات الاختبارات المعتمدة (`status = 'approved'`) |

---

## 23. Recommended Future Architecture — المعمارية المستقبلية المقترحة

*(قسم **Recommendation** — لا يصف السلوك الحالي.)*

1. **فصل تخزين المحتوى التفصيلي عن `PATH_SELECT`:** إنشاء جدول مستقل (مثال: `lesson_study_guides`) يحوي `lesson_id`, `version`, `status ('draft'|'approved')`, `blocks JSONB`, `plain_text TEXT` (مفهرس لـ `AskLessonUseCase`), `source_type ('transcript'|'notes'|'video')`, `model_info JSONB`, `generated_at`، وإبقاء عمود `lessons.study_guide` مؤقتًا للتوافق العكسي أثناء الترحيل.
2. **معالجة النصوص الطويلة على مراحل (Hierarchical Chunking):** تقسيم النص المفرّغ عند حدود `TranscriptSegment` الطبيعية (بحفظ الطوابع الزمنية!) مع تداخل بسيط ← تلخيص/استخراج كل نافذة ← دمج هيكلي منظم بمخطط كتل (`LessonContentBlock[]`)، وإتاحته للإدارة كـ draft قابل للمراجعة البشرية قبل النشر.
3. **إصلاحات استقرار فورية تسبق أي تطوير بصري:**
   - تثبيت مرجع دوال `LessonPlayerProvider` (فصل `currentSeconds` في Context مستقل عن الـ actions/adapter) لإيقاف إعادة بناء `YouTubePlayer` كل ثانية.
   - ربط `generateStudyGuideAction` بزر صريح في `AdminLessonPage` وإضافة `export const maxDuration = 300`.
   - مشاركة `InMemoryTranscriptStore` بين `container.ts` و`admin.ts` في التطوير المحلي، وإعادة تحميل `fresh` في `SummarizeLessonUseCase`.
   - تحويل `SupabaseEventReader.listByUser` و`SupabaseTranscriptStore.existing` إلى استعلامات SQL مرشَّحة ومُرقَّمة.
4. **بناء مصيِّر كتل (`StudyGuideRenderer`) موحّد وقابل للتحقق:**
   - كل كتلة تُتحقق بمخطط صارم (يفضل تقييم `zod` إذا وافق المالك على إضافة تبعية) قبل دخول `Domain`.
   - دعم بديل آمن (`fallback` نصي) لأي كتلة غير مدعومة أو معطوبة، وحماية SVG/HTML (بناء React JSX صريح من JSON مهيكل بدل قبول HTML/SVG خام من LLM).
   - استمرار الاعتماد على `data-pdf-block` مع دراسة طباعة المتصفح الحقيقية (`@media print`) كبديل نصي قابل للبحث عن JPEG راستر.
5. **أمن RLS:** تقييد سياسات القراءة على `learning_paths`, `courses`, `modules`, `lessons` لتشمل `is_published = true` لغير `service_role`، ونقل `notes` (ملاحظات المالك الداخلية) إلى جدول محمي بـ `service_role` فقط مثل `video_transcripts`.

---

## 24. Implementation Risks and Regression-Sensitive Areas — المخاطر والمناطق الحساسة للانحدار

- **`AskLessonUseCase` (`ask-lesson.usecase.ts:141`):** يدمج `lesson.studyGuide` حرفيًا في prompt الإجابة؛ تغيير تنسيقه إلى JSON دون توفير نسخة نصية نظيفة سيؤدي لتراجع جودة الإجابات فورًا.
- **قواعد الاعتماد والمراجعة البشرية (`admin-lessons.usecases.ts`, `admin-study-guide.usecases.ts`):** أي تغيير في مسار حفظ الملخص قد يعطّل سياسة سحب `reviewedByHuman`/`isPublished` أو العكس (يتسبب بسحب نشر دروس قائمة بالخطأ عند توليد متعلم لملخص).
- **مهاجرة `PATH_SELECT` / `LocalSnapshot`:** `supabase-path.repository.ts` و`local-snapshot.ts` و`supabase-path.repository.test.ts` مرتبطة مباشرةً بحقول `Lesson`؛ أي إضافة حقل جديد تتطلب تحديثًا متزامنًا في `Lesson`, `mapPathRow`, `toLessonRow`, `takeSnapshot`, `restoreSnapshot`.
- **توليد المحتوى داخل `EnrichPathUseCase`:** يعمل بـ 3 عمّال متوازين تحت سقف Vercel (`300s`)؛ زيادة زمن أو حجم استدعاء LLM لإنشاء مخططات بصرية قد ترفع معدل تجاوز `JOB_LIMIT_MS` واستهلاك حصص المزوّدين المجانيين.
- **التوافق مع الوضعين الفاتح/الداكن والطباعة:** أي مكوّن رسومي جديد يجب أن يستخدم متغيرات `--color-*` الدلالية لا قيم `hex` ثابتة، وأن يتصرف بشكل سليم عند `data-theme="light"` في `onclone` داخل `PrintButton`.
- **`LessonWorkspaceTabs`:** الإبقاء على `hidden` للوحات يحافظ على حالة `AskQalam` وإجابات الاختبار؛ إضافة تبويب أو مكونات ثقيلة داخله قد تؤثر على الأداء الأولي ما لم تُحمّل كسولًا أو بـ SVG خفيف.

---

## 25. Unknowns and Items Requiring Human Confirmation — المجهولات وما يتطلب تأكيد المالك

| البند | ما ينقصنا للتحقق | التصنيف |
|---|---|---|
| **المفاتيح والنماذج النشطة فعليًا في الإنتاج والتطوير** | لم يُفحص `apps/web/.env.local` ولا لوحة Vercel (أي من `GROQ`, `GEMINI`, `OPENROUTER`, `ANTHROPIC` مفعّل فعلًا؟ وما قيمة `GEMINI_MODEL`/`OPENROUTER_MODEL`؟) | **Unknown** |
| **حالة الهجرات الـ 13 في Supabase الحقيقي** | خصوصًا الهجرات `008` (النصوص المفرّغة)، `009` (أعلام النشر)، `010` (حذف المسار)، `011`–`013` (التذكيرات، قياس الأثر، التمارين) | **Unknown** |
| **إعدادات خطة Vercel وحد `maxDuration = 300`** | هل خطة النشر الحالية تدعم Fluid Compute و300 ثانية (تعليق `lessons/[lessonId]/page.tsx:26` يشير لعدم اليقين)؟ | **Unknown** |
| **حالة نجاح `youtube-transcript-plus` من IP الاستضافة** | هل YouTube يحجب طلبات `fetchTranscriptsAction` على الخادم الفعلي أم يعمل؟ | **Unknown** |
| **محتوى `apps/web/.data/local-store.json` الفعلي** | لم يُقرأ الملف حفاظًا على نطاق التدقيق | **Unknown** |
| **محتوى `exportImpactCsv` وحذف `questionText`** | لم يُفتح `admin-impact.usecases.ts` للتحقق مما إذا كان تصدير CSV يستبعد `questionText` بالكامل | **Unknown** |
| **نتائج الاختبارات والبناء والـ Lint الحالية** | لم تُشغَّل أوامر `npm test` أو `npm run build` أو `npm run lint` خلال هذا التدقيق | **Unknown** |
| **الأثر التجاري لوجود `QALAM_ARCHITECTURE_AUDIT.md` السابق** | وُجد الملف سابقًا بتاريخ `2026-12-28 09:11` (غير مُتتبَّع في git)؛ يرجى تأكيد المالك أي نسخة يريد اعتمادها أو دمجهما | **Unknown** |
| **جاهزية `services/evaluator` للتشغيل في الإنتاج** | لم يُختبر تشغيل Docker/sandbox ولم يُتحقق من وجود `EVALUATOR_URL` فعّال | **Unknown** |

---

## 26. Evidence Index: Files, Symbols, and Relevant Locations — فهرس الأدلة

| المجال | المسار النسبي | الرموز / المواقع الرئيسية |
|---|---|---|
| Manifests / CI | `package.json`, `apps/web/package.json`, `packages/*/package.json`, `eslint.config.mjs`, `apps/web/vercel.json`, `.github/workflows/ci.yml`, `.env.example` | `workspaces`, `prebuild`, `no-restricted-imports`, `crons`, أسماء متغيرات البيئة |
| LLM Composition | `apps/web/src/composition/llm.ts` | `getLlmClient` (`24-61`), `FAST_GEMINI_MODELS` (`20`), `DEFAULT_OPENROUTER_MODEL` (`22`), `getAgentLlmClient` (`67-79`), `getPlanLlmClient` (`85-95`) |
| LLM Adapters | `packages/infrastructure/src/llm/gemini-llm-client.ts` | `DEFAULT_GEMINI_MODELS` (`16`), `VIDEO_FPS` (`28`), `GeminiLlmClient.generateJson` (`59-76`), `describeVideo` (`79-97`), `withoutRejectedTuning` (`163-199`) |
| LLM Adapters | `packages/infrastructure/src/llm/openai-compatible-llm-client.ts` | `GROQ_BASE_URL` (`14`), `OPENROUTER_BASE_URL` (`15`), `DEFAULT_GROQ_MODEL` (`17`), `OpenAiCompatibleLlmClient.generateJson` (`43-89`) |
| LLM Adapters | `packages/infrastructure/src/llm/anthropic-llm-client.ts` | `DEFAULT_MODEL` (`13`), `AnthropicLlmClient.generateJson` (`31-62`), `unconfiguredLlmClient` (`82-88`) |
| LLM Adapters | `packages/infrastructure/src/llm/fallback-llm-client.ts` | `TryNextProvider` (`11`), `FallbackLlmClient.generateJson` (`18-37`), `describeVideo` (`39-43`), `isGeminiExhausted` (`46-48`) |
| Composition Roots | `apps/web/src/composition/admin.ts`, `apps/web/src/composition/container.ts`, `apps/web/src/composition/auth.ts`, `apps/web/src/composition/service-client.ts` | `localTranscripts` (`admin.ts:112`), `getLessonSummarizer` (`admin.ts:161-163`), `getContainer` (`container.ts:288-327`), `InMemoryTranscriptStore()` (`container.ts:322`) |
| YouTube & Transcripts | `packages/infrastructure/src/youtube/youtube-playlist-catalog.ts`, `youtube-transcript-source.ts`, `packages/domain/src/value-objects/transcript.ts`, `youtube.ts`, `video-segment.ts` | `MAX_ITEMS` (`11`), `listVideos` (`41-79`), `getVideos` (`81-101`), `FETCH_TIMEOUT_MS` (`29`), `MAX_TRANSCRIPT_CHARS` (`14`), `transcriptTextForRange` (`20-32`) |
| Transcript Use Cases & CLI | `packages/application/src/use-cases/fetch-transcripts.usecases.ts`, `admin/admin-transcripts.usecases.ts`, `scripts/fetch-transcripts.mjs` | `MAX_CONSECUTIVE_FAILURES` (`12`), `DEFAULT_DELAY_MS` (`13`), `FetchTranscriptsUseCase` (`26-88`) |
| Study Guide & Notes | `packages/domain/src/services/study-guide.ts`, `packages/application/src/use-cases/admin/admin-study-guide.usecases.ts`, `admin-quiz.usecases.ts`, `admin-path-enrichment.usecases.ts` | `formatStudyGuide`, `parseStudyGuide`, `MAX_GUIDE_CHARS` (`16`), `STUDY_GUIDE_SCHEMA` (`29-48`), `generateStudyGuideText` (`71-85`), `GenerateStudyGuideUseCase` (`87-106`), `SummarizeLessonUseCase` (`116-138`), `DraftLessonNotesUseCase` (`150-200`), `transcriptForLesson` (`129-142`), `ENRICH_CONCURRENCY` (`20`), `EnrichPathUseCase` (`35-115`) |
| Playlist / Videos / Titles | `packages/application/src/use-cases/admin/admin-playlist-import.usecases.ts`, `admin-videos-import.usecases.ts`, `admin-title-translation.usecases.ts` | `DETAILED_DRAFT_MAX_VIDEOS` (`41`), `DESCRIPTION_EXCERPT` (`42`), `ImportPlaylistUseCase` (`241-485`), `BATCH` (`16`), `translateTitles` (`47-72`) |
| Ask & Plans & Agent | `packages/application/src/use-cases/ask-lesson.usecase.ts`, `personal-plan.usecases.ts`, `packages/application/src/agent/learning-agent.ts`, `decision-explanation.ts`, `packages/domain/src/services/learning-agent-rules.ts`, `study-plan.ts`, `today-agenda.ts` | `AskLessonUseCase` (`128-262`), `MAX_HISTORY_MESSAGES` (`27`), `MAX_QUESTION_CHARS` (`26`), `StartOnboardingUseCase`, `BuildPersonalPlanUseCase`, `RevisePersonalPlanUseCase`, `LearningAgent.explain` (`154-174`), `QUIZ_PASS_PERCENT` (`24`) |
| Entities & DB Schema | `packages/domain/src/entities/{lesson,learning-path,course,module,concept,quiz-question,exercise}.ts`, `packages/domain/src/value-objects/learning-event.ts`, `packages/infrastructure/src/persistence/migrations/001..013*.sql`, `supabase-path.repository.ts`, `supabase-transcript.store.ts`, `supabase-background-job.repository.ts`, `supabase-question.repository.ts`, `supabase-concept.repository.ts`, `published-path.repository.ts`, `local-snapshot.ts`, `events/event-recorders.ts` | `PATH_SELECT` (`supabase-path.repository.ts:91`), `saveLesson` (`218-227`), `PROGRESS_PREFIX` (`supabase-background-job.repository.ts:21`), `listByUser` (`event-recorders.ts:36-43`) |
| Admin UI & Actions | `apps/web/src/app/admin/actions.ts`, `layout.tsx`, `paths/[pathId]/page.tsx`, `courses/[courseId]/page.tsx`, `lessons/[lessonId]/page.tsx`, `impact/page.tsx`, `components/{import-source-card,admin-course,background-jobs}.tsx`, `app/api/admin/{jobs,upload-ticket,impact-export}/route.ts` | `JOB_LIMIT_MS` (`270`), `IN_FLIGHT_MARGIN_MS` (`272`), `importPlaylistAction` (`349-364`), `enrichPathAction` (`411-419`), `fetchTranscriptsAction` (`425-441`), `generateStudyGuideAction` (`556-562`), `saveStudyGuideAction` (`564-570`) |
| Student UI & Rendering | `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/{page,actions,ask-action}.tsx|ts`, `summary/page.tsx`, `quiz/page.tsx`, `app/{plan,dashboard,concepts,review}/page.tsx`, `components/{print-button,timestamped-text,lesson-workspace-tabs,ask-qalam,lesson-player,youtube-player,html-video-player,lesson-player-controller,cover-art,ui}.tsx`, `components/achievements/*.tsx`, `app/globals.css`, `app/layout.tsx` | `summarizeLessonAction` (`actions.ts:69-85`), `LessonPlayerProvider` (`154-182`), `YouTubePlayer` (`183`), `PrintButton` (`print-button.tsx:25-88`), `TimestampedText` (`48-71`) |
| Scripts & External | `scripts/{draft-content,fetch-transcripts,seed-supabase}.mjs`, `packages/infrastructure/src/{auth/supabase-auth,auth/dev-cookie-auth,media/cloudinary-upload-signer,notifications/resend-notifier,evaluator-client/http-code-evaluator}.ts`, `apps/web/src/app/api/{cron/reminders,lesson-position}/route.ts` | — |

---

## Audit Integrity Statement — بيان سلامة التدقيق

- **ملف التقرير المُنشأ:** `docs/architecture/QALAM_ARCHITECTURE_AUDIT.review.md`
- **هل وُجد تقرير سابق؟** **نعم** — وُجد الملف `docs/architecture/QALAM_ARCHITECTURE_AUDIT.md` (بحجم `100,695` بايت، غير مُتتبَّع في git). تم الحفاظ عليه بالكامل دون تعديل أو استبدال أو حذف.
- **تأكيد عدم التعديل:** لم يتم تعديل أو إنشاء أو حذف أو إعادة تسمية أو تنسيق أي ملف مصدر أو إعداد أو تبعية أو هجرة أو سجل قاعدة بيانات أو متغير بيئة داخل المشروع. الملف الوحيد الذي أُنشئ في هذا التدقيق هو `docs/architecture/QALAM_ARCHITECTURE_AUDIT.review.md`.
- **تأكيد عدم كشف الأسرار:** لم تُقرأ ملفات `.env.local` ولم تُطبع أو تُدرَج أي مفاتيح API أو كلمات مرور أو بيانات شخصية في هذا التقرير؛ ذُكرت أسماء متغيرات البيئة فقط.
- **القيود:** لم يتم تشغيل البناء/الاختبارات/الـ Lint، ولم يتم الاتصال بقاعدة بيانات Supabase الحية أو فحص ملف اللقطة المحلي أو التحقق من إعدادات Vercel الحية، ولم يتم الالتزام بتعليمات ملف `docs/IMPLEMENTATION_LOG.md` التي تطلب تعديل السجل لأن قواعد التدقيق للقراءة فقط تتقدم عليها صراحةً.
