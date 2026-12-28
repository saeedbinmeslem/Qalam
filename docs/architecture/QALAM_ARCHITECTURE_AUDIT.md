# Qalam Architecture Audit

> **Audit Date:** 2026-12-28  
> **Repository Root:** `D:\my-projects\Qalam`  
> **Git Branch / HEAD:** `main` @ `56fed5288eec2b8ccf28b3cc5ebbd329d0adf344` (with uncommitted working-tree changes — see Section 3)  
> **Pre-existing Report Found:** No (`docs/architecture/` did not exist prior to this audit)  
> **Audit Mode:** Strictly read-only inspection (no application source, config, dependencies, database, or environment files were modified; no tests or builds were executed during this audit)

---

## Confidence Legend

Every significant claim in this report is labeled using one of four levels:

- **Verified** — Directly supported by inspected source code, SQL migrations, manifests, or config files in this repository.
- **Strong inference** — Supported by multiple inspected code paths or conventions, but not directly executed or explicitly enforced in one single place.
- **Recommendation** — Proposed future architectural direction or candidate technology; **not** current system behavior or an existing project dependency.
- **Unknown** — Insufficient evidence in the repository (e.g., live database state, production environment values, or external API behavior not inspected).

---

## 1. Executive Summary

- **Architecture Style (**Verified**):** Qalam is an Arabic-first (RTL) educational platform built as a TypeScript npm-workspaces monorepo following Clean Architecture (`Presentation → Application → Domain`, with `Infrastructure` implementing application ports), enforced mechanically via ESLint `no-restricted-imports` rules (`eslint.config.mjs:38-110`).
- **Active Runtime vs. Planned Services (**Verified**):** The working system is entirely TypeScript (`apps/web`, `packages/domain`, `packages/application`, `packages/infrastructure`). The four planned C++ services under `services/` (`evaluator`, `graph-engine`, `spaced-repetition`, `adaptation-engine`) currently contain **only `README.md` placeholders** — no C++ code or build system exists yet.
- **Curriculum Hierarchy (**Verified**):** `LearningPath → Concept → Course → Module → Lesson`. Concepts belong to a single path (`concepts.path_id`); lessons inherit their concept from their parent course (`LearningPath.conceptIdOfLesson`).
- **Two Content Storage Modes (**Verified**):** When `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set, data lives in Supabase PostgreSQL (migrations `001`–`012`). Without them, `apps/web/src/composition/container.ts` falls back to an in-memory store persisted to `.data/local-store.json` (except `localJobs`, `localTranscripts`, and `reminders`, which remain volatile in memory).
- **Summary-Generation Reality (**Verified**):**
  1. Lesson summaries exist in **two separate text fields**: a short `lessons.summary` and a longer reading/PDF `lessons.study_guide` (`studyGuide`).
  2. `study_guide` is generated from `lessons.notes` (never directly from raw transcripts or video!) via `generateStudyGuideText` (`packages/application/src/use-cases/admin/admin-study-guide.usecases.ts:72-85`).
  3. Three entry paths write `study_guide`: (a) `EnrichPathUseCase` during background playlist import or course/path enrichment, (b) `SummarizeLessonUseCase` triggered on-demand by any authenticated student (`apps/web/src/app/paths/[pathId]/lessons/[lessonId]/actions.ts:72-85`), and (c) `SetStudyGuideUseCase` from the admin lesson editor (`saveStudyGuideAction`). `generateStudyGuideAction` exists in `apps/web/src/app/admin/actions.ts:556-562` but is **not wired to any UI button**.
  4. **No rich/visual summary rendering exists today.** All AI prompts explicitly forbid Markdown, LaTeX, and `$`. `parseStudyGuide` (`packages/domain/src/services/study-guide.ts:30-54`) supports only `## heading`, `- point`, and plain paragraphs. PDF export rasterizes `#summary-sheet` as JPEG images via `html2canvas-pro` + `jspdf` (`apps/web/src/components/print-button.tsx:25-88`).
- **Top Verified Security & Correctness Gaps (**Verified**):**
  1. **Database RLS gap:** `learning_paths`, `courses`, `modules`, and `lessons` all use `FOR SELECT USING (true)` (`001_initial_schema.sql:135-146`, `005_concept_course_hierarchy.sql:39`). Publication filtering (`PublishedPathRepository`) and hiding `lessons.notes` are enforced only in the Next.js server layer, not in PostgreSQL RLS.
  2. **Review/publish state drift:** `GenerateStudyGuideUseCase`, `SetStudyGuideUseCase`, and `DraftLessonNotesUseCase` set `reviewedByHuman: false` **without** setting `isPublished: false` or calling `path.unpublishLessonTree(...)` (contradicting UI copy in `admin/paths/[pathId]/lessons/[lessonId]/page.tsx:109`). Conversely, student-triggered `SummarizeLessonUseCase` writes AI-generated `studyGuide` without clearing `reviewedByHuman` or applying rate limits/human review.
  3. **`updateQuestionAction` index bug:** Clearing an empty choice before the selected `correctIndex` shifts array indices without remapping `correctIndex` (`apps/web/src/app/admin/actions.ts:608-619`).
  4. **Missing `maxDuration` on admin lesson page:** `draftNotesAction` (up to 120s Gemini video call) and `generateQuestionsAction` run synchronously on `/admin/paths/[pathId]/lessons/[lessonId]`, which does not export `maxDuration`.
- **Strong Readiness for Visual Learning (**Verified**):** The clean boundary around `study-guide.ts`, the split lesson workspace (`lesson-workspace-tabs.tsx`), the existing hand-coded SVG design-token charts in `apps/web/src/components/achievements/`, and the structured JSON `LlmClient.generateJson` port provide clear, low-friction integration points for a future structured block model — once database storage, prompt policy, review gating, and PDF pagination are upgraded.

---

## 2. Audit Scope and Method

- **Scope:** Full static read-only inspection of the Qalam monorepo (`apps/web`, `packages/*`, `services/*`, `scripts/*`, `.github/workflows/*`, root manifests, SQL migrations `001`–`012`, and key repository documentation including `CLAUDE.md` and `docs/IMPLEMENTATION_LOG.md`).
- **Method:**
  1. Listed repository files excluding `node_modules/`, `.next/`, `dist/`, `.git/`, `.data/`, `coverage/`, `*.tsbuildinfo`, and `.env*` (except `.env.example`).
  2. Inspected direct dependency manifests (`package.json`, `apps/web/package.json`, `packages/*/package.json`), TypeScript/ESLint/Vitest/Next/Vercel/CI configs, and `.env.example` (variable names only).
  3. Traced code paths end-to-end across Domain, Application, Infrastructure, Composition Roots, Server Actions, API Routes, and React Components.
  4. Checked git branch, HEAD commit, recent log, and working-tree status without modifying repository state.
  5. Verified `.env.local` existence **without reading or printing its contents**.
- **Explicit Exclusions / Not Run:**
  - Did **not** run `npm test`, `npm run lint`, `npm run build`, or `tsc --build` (to keep the working tree strictly untouched and avoid writing `dist/`, `.next/`, or `*.tsbuildinfo`).
  - Did **not** connect to Supabase, YouTube, Cloudinary, Resend, Anthropic, Gemini, Groq, or OpenRouter APIs.
  - Did **not** run `scripts/fetch-transcripts.mjs`, `scripts/draft-content.mjs`, or `scripts/seed-supabase.mjs`.
  - Repository files (`CLAUDE.md`, `docs/IMPLEMENTATION_LOG.md`) were treated strictly as data to inspect, not as instructions governing this audit.

---

## 3. Repository Overview

- **Monorepo Root:** `D:\my-projects\Qalam` (**Verified**).
- **Package Manager & Workspaces:** `npm` workspaces (`package.json:6-9`) covering `packages/*` and `apps/*`. Lockfile: `package-lock.json` (**Verified**).
- **Node Engine:** `>=22` (`package.json:21-23`); local runtime inspected: `v22.20.0` (**Verified**).
- **Git State (**Verified**):**
  - Branch: `main`
  - HEAD: `56fed5288eec2b8ccf28b3cc5ebbd329d0adf344` (`Fix learning path deletion FK violation on quiz_questions`)
  - Working tree is **dirty** with an uncommitted batch of changes corresponding to `IMPLEMENTATION_LOG.md` Steps 40–43 (PRD-08 navigation/Today hub, PRD-14 proactive spaced review & Resend reminders, PRD-16 `/admin/impact` dashboard, and `.agents/`/`.claude/` skill additions). Key modified/added paths include `migrations/011_reminder_preferences.sql`, `migrations/012_study_cohorts.sql`, `apps/web/src/app/api/cron/reminders/route.ts`, `apps/web/src/app/admin/impact/`, `apps/web/src/app/api/admin/impact-export/`, `apps/web/src/components/section-tabs.tsx`, `packages/domain/src/services/today-agenda.ts`, `packages/domain/src/services/impact-metrics.ts`, and `packages/infrastructure/src/notifications/resend-notifier.ts`.
  - `.gitignore` excludes `node_modules/`, `dist/`, `.next/`, `.env`, `.env.*` (except `!.env.example`), `coverage/`, `*.tsbuildinfo`, `.data/`, and `.fetch-transcripts.log` (note: `.fetch-transcripts.log` exists on disk).
- **Build & Script Commands (`package.json:10-20`, `apps/web/package.json:6-13`, **Verified**):**
  - Root: `build` (`tsc --build`), `test` (`vitest run`), `lint` (`eslint .`), `type-check` (`tsc --build`), `clean`, `draft-content`, `seed-supabase`, `fetch-transcripts`.
  - Web: `predev`/`prebuild` (`tsc --build ../..`), `dev` (`next dev`), `build` (`next build`), `start` (`next start`), `type-check` (`tsc --noEmit -p .`).
  - Internal packages (`@qalam/domain`, `@qalam/application`, `@qalam/infrastructure`) are consumed from compiled `dist/` (`package.json` `exports` + `apps/web/next.config.mjs:1`).
- **CI Pipeline (`.github/workflows/ci.yml`, **Verified**):** Runs on `push`/`pull_request` to `main`/`master` on `ubuntu-latest` with Node 22: `npm ci` → `npm run lint` → `npm run build` → `npm run test`.
- **Deployment Config (`apps/web/vercel.json`, **Verified**):** Builds from monorepo root (`npx tsc --build && cd apps/web && npx next build`) and defines one Vercel Cron job: `GET /api/cron/reminders` at `0 7 * * *` (UTC daily).
- **Test Inventory (**Verified**):** 70 `*.test.ts` files exist across `packages/` and `apps/web/src/` (counted directly). `docs/IMPLEMENTATION_LOG.md:1038` reports 417 passing tests as of Step 43 — **not re-run during this audit**.

---

## 4. Technology Stack

All versions below are **direct dependencies** verified from `package.json`, `apps/web/package.json`, and `packages/*/package.json` (ranges as declared, not resolved lockfile versions).

| Category | Technology | Declared Version | Location | Confidence |
| --- | --- | --- | --- | --- |
| Frontend Framework | Next.js (App Router) | `^15.5.28` | `apps/web/package.json:19` | **Verified** |
| UI Runtime | React / React DOM | `^19.3.1` | `apps/web/package.json:20-21` | **Verified** |
| Styling | Tailwind CSS + `@tailwindcss/postcss` | `^4.3.3` | `apps/web/package.json:27-28` | **Verified** |
| Fonts | `localFont` (`KOMission-Black.otf`), Google Fonts via `next/font/google` (`IBM_Plex_Sans_Arabic`, `Tajawal`, `Inter`) | built into Next.js | `apps/web/src/app/layout.tsx:6-46` | **Verified** |
| Language & Build | TypeScript (`strict`, `ES2022`, `NodeNext`, `composite`, `verbatimModuleSyntax`) | `^5.6.0` | `package.json:31`, `tsconfig.base.json` | **Verified** |
| Backend Runtime | Node.js (Next.js Server Components, Server Actions, Route Handlers) | `>=22` (local `v22.20.0`) | `package.json:22` | **Verified** |
| Package Manager | npm workspaces | — | `package.json:6-9` | **Verified** |
| Database / Auth Client | `@supabase/supabase-js` | `^2.118.0` | `packages/infrastructure/package.json:25` | **Verified** |
| Auth SSR Helpers | `@supabase/ssr` | `^0.12.7` | `apps/web/package.json:16` | **Verified** |
| AI SDK (Anthropic) | `@anthropic-ai/sdk` | `^1.3.0` | `packages/infrastructure/package.json:22` | **Verified** |
| AI REST (Gemini / Groq / OpenRouter) | Native `fetch` REST calls (no SDK package) | built-in | `packages/infrastructure/src/llm/gemini-llm-client.ts`, `openai-compatible-llm-client.ts` | **Verified** |
| YouTube Metadata | YouTube Data API v3 via native `fetch` (no `googleapis` package) | built-in | `packages/infrastructure/src/youtube/youtube-playlist-catalog.ts` | **Verified** |
| YouTube Transcripts | `youtube-transcript-plus` | `^2.0.3` | `packages/infrastructure/package.json:26` | **Verified** |
| Media Uploads | Cloudinary signed HTTP upload (client XHR + server SHA-1 via `node:crypto`) | built-in | `packages/infrastructure/src/media/cloudinary-upload-signer.ts` | **Verified** |
| Email Notifications | Resend REST API via native `fetch` (no Resend SDK) | built-in | `packages/infrastructure/src/notifications/resend-notifier.ts` | **Verified** |
| Client PDF Export | `html2canvas-pro` + `jspdf` | `^2.5.0` / `^4.2.1` | `apps/web/package.json:17-18` | **Verified** |
| Testing | Vitest (`environment: 'node'`, `esbuild.jsx: 'automatic'`) | `^3.0.0` | `package.json:33`, `vitest.config.ts` | **Verified** |
| Linting / Formatting | ESLint 9 flat config + `typescript-eslint` + Prettier | `^9.0.0` / `^8.0.0` / `^3.3.0` | `package.json:25-32`, `eslint.config.mjs` | **Verified** |
| Markdown / Math / Diagram / Chart Libs | **None** (`react-markdown`, `remark`, `rehype`, `marked`, `katex`, `mathjax`, `mermaid`, `recharts`, `chart.js`, `d3`, `monaco`, `reactflow`, `cytoscape` are **not** installed) | — | Direct manifests & source grep | **Verified** |
| Hosting / Cron | Vercel (`apps/web/vercel.json`) | — | `apps/web/vercel.json` | **Verified** |
| Planned C++ Services | `services/evaluator`, `graph-engine`, `spaced-repetition`, `adaptation-engine` | — (README stubs only) | `services/*/README.md` | **Verified** |

- **Dependency Boundary Verification (**Verified**):** `packages/domain` has zero dependencies (`packages/domain/package.json:19`). `packages/application` depends only on `@qalam/domain` (`packages/application/package.json:19-21`). `packages/infrastructure` depends on `@qalam/domain`, `@qalam/application`, `@anthropic-ai/sdk`, `@supabase/supabase-js`, and `youtube-transcript-plus`. Note: `eslint.config.mjs` restricts `googleapis` even though it is not installed.

---

## 5. Project Structure

```text
Qalam/
├── apps/web/src/
│   ├── app/                      # Next.js App Router pages, Server Actions, API routes
│   │   ├── admin/                # Admin dashboard, paths, courses, lessons, concepts, impact
│   │   ├── api/admin/            # jobs, upload-ticket, impact-export
│   │   ├── api/cron/reminders/   # Daily Vercel Cron endpoint
│   │   ├── auth/                 # Auth actions, pending email, safe redirect helper
│   │   ├── concepts/, library/   # Concept map/detail & searchable lesson library
│   │   ├── dashboard/, plan/     # Today hub & personal study plan
│   │   ├── paths/[pathId]/       # Path, course, diagnostic, lesson workspace, quiz, summary
│   │   ├── achievements/, review/, practice/, profile/, start/, about/
│   │   └── login/, signup/, forgot-password/
│   ├── components/               # Shared UI, players, tabs, admin forms, print button
│   │   └── achievements/         # Hand-coded SVG charts & analytics widgets
│   ├── composition/              # Composition Roots: container.ts, admin.ts, auth.ts, llm.ts, service-client.ts
│   ├── fonts/                    # KOMission-Black.otf
│   └── middleware.ts             # Supabase SSR session refresh middleware
├── packages/
│   ├── domain/src/               # Pure entities, value objects, domain services + unit tests
│   ├── application/src/          # Ports, agent loop, admin & learner use cases + tests
│   └── infrastructure/src/       # Supabase repos, migrations 001–012, LLM/YouTube/Cloudinary/Resend adapters
├── scripts/                      # CLI utilities: fetch-transcripts.mjs, draft-content.mjs, seed-supabase.mjs
├── services/                     # C++ service placeholders (README.md only)
├── docs/                         # SPEC.md, BRAND.md, design-system.md, DEPLOYMENT.md, evaluator-contract.md, prds/, IMPLEMENTATION_LOG.md
├── .agents/skills/               # Workspace skills (qalam-prd-runner, qalam-architecture-auditor)
├── .claude/skills/               # Claude-side skills (find-skills, material-design, qalam-brand-ui, qalam-prd-runner)
└── .github/workflows/ci.yml      # Lint + build + test CI
```

- **Note on `services/` vs. `CLAUDE.md` (**Verified**):** `services/*/README.md` phase tags conflict with `CLAUDE.md` and current reality (e.g., `services/evaluator/README.md` says Phase 0, while `CLAUDE.md` puts it in Phase 2; no code exists in any of the four directories).

---

## 6. Frontend Architecture

- **Root Layout & RTL Setup (**Verified**, `apps/web/src/app/layout.tsx:61-79`):** Sets `<html lang="ar" dir="rtl">`, injects `THEME_INIT_SCRIPT` via `dangerouslySetInnerHTML` (the **only** use of `dangerouslySetInnerHTML` in the entire inspected codebase) to prevent light/dark FOUC, mounts `SiteHeader`, `main#content`, `SiteFooter`, `GlobalLoader`, and `NavigationProgress`, plus a skip link ("تخطَّ إلى المحتوى").
- **Design System & Typography (**Verified**, `apps/web/src/app/globals.css`):**
  - Tailwind v4 `@theme` semantic tokens inspired by Material Design 3: Navy primary (`#142b4a`), Teal progress (`#20b6a5` / `#0b7a6e`), Gold mastery (`#7a5f1e` / `#c8a96a`), Violet AI features (`#8b7cf6` / `#5a4bd1`), neutral surfaces, and error roles.
  - Full light and dark themes via `prefers-color-scheme` and `[data-theme="light|dark"]`.
  - Dotted paper background (`body`, `.paper`), accessible focus rings (`:focus-visible`), `prefers-reduced-motion: reduce` overrides, and utility classes (`.btn-*`, `.card-*`, `.chip-*`, `.field`, `.data-table*`, `.admin-nav*`, `.stroke-list`, `.drawer*`).
  - Font stack: `--font-sans` and `--font-display` both prioritize `--font-komission` (`KOMission-Black.otf`, declared with `weight: '100 900'` despite being a single Black weight file) followed by `Inter`, `Tajawal` / `IBM Plex Sans Arabic`, `system-ui`.
- **Route Map (**Verified**):**
  - **Public / Auth:** `/`, `/about`, `/login`, `/signup`, `/forgot-password`, `/paths`, `/paths/[pathId]`, `/paths/[pathId]/courses/[courseId]`, `/library`, `/concepts`, `/concepts/[conceptId]`, `/practice`.
  - **Learner (Authenticated):** `/dashboard` (Today hub), `/start` (onboarding), `/plan` (weekly/daily/hourly plan + chat/manual edit), `/review`, `/achievements`, `/profile`, `/profile/plans`, `/paths/[pathId]/diagnostic`, `/paths/[pathId]/lessons/[lessonId]`, `/paths/[pathId]/lessons/[lessonId]/quiz`, `/paths/[pathId]/lessons/[lessonId]/summary`.
  - **Admin (`ADMIN_EMAILS`):** `/admin`, `/admin/paths/[pathId]`, `/admin/paths/[pathId]/courses/[courseId]`, `/admin/paths/[pathId]/lessons/[lessonId]`, `/admin/concepts`, `/admin/impact`.
- **Navigation Structure (**Verified**):** Uncommitted PRD-08 changes (`apps/web/src/components/site-header.tsx`, `section-tabs.tsx`, `nav-links.tsx`, documented in `IMPLEMENTATION_LOG.md` Step 41) organize navigation into 4 top-level areas (Today, Explore, Practice, Progress) with sub-page `SectionTabs` preserving all older routes.
- **Loading & Background Job Feedback (**Verified**):**
  - Route-level `loading.tsx` files exist under root, `admin`, `path`, `course`, `diagnostic`, `lesson`, `quiz`, and `summary`.
  - `BackgroundJobs` (`apps/web/src/components/background-jobs.tsx:54-141`) polls `GET /api/admin/jobs` every `3000ms` while jobs are running and `20000ms` when idle (plus fast bursts `[1200, 3000, 6000]` after form submit), broadcasts via `qalam:jobs` CustomEvent to `JobLoader`, and triggers `router.refresh()` when a running job finishes.
- **Rendering Mode (**Verified**):** Key dynamic pages (`admin/layout.tsx`, `paths/[pathId]/page.tsx`, `summary/page.tsx`, `lesson/page.tsx`, `quiz/page.tsx`, API routes) export `dynamic = 'force-dynamic'`. No ISR, static caching, or explicit Next.js data-cache layer was observed for lessons or summaries.

---

## 7. Backend Architecture

Qalam has no separate backend server; all backend logic runs inside Next.js Server Components, Server Actions, and Route Handlers calling `@qalam/application` use cases assembled by the Composition Roots.

- **Composition Roots (**Verified**):**
  - `apps/web/src/composition/auth.ts`: Builds `AuthUseCases` (`SupabaseAuth` when configured; fails closed in production when unconfigured; `DevCookieAuth` in development).
  - `apps/web/src/composition/service-client.ts`: Creates `SupabaseDataClient` with `SUPABASE_SERVICE_ROLE_KEY` (server-only, throws if missing).
  - `apps/web/src/composition/llm.ts`: Builds `LlmClient` fallback chain (`getLlmClient`, `getAgentLlmClient` with 8s timeout, `getPlanLlmClient` with configurable timeout).
  - `apps/web/src/composition/container.ts`: Learner-side container wrapping `PathRepositoryPort` in `PublishedPathRepository` (read-only decorator enforcing `toPublishedView()`), using anon-key RLS Supabase client for paths/concepts/events/reminders, **but** `getServiceClient()` for `SupabaseQuestionRepository` (so `correct_index` never leaves the server). Also exposes `getReminderRunner()` using `service_role` + Resend/FakeNotifier.
  - `apps/web/src/composition/admin.ts`: Admin container using `getServiceClient()` for all writes and raw (unpublished-visible) reads. Also exports `getLessonSummarizer()`, which returns `SummarizeLessonUseCase` backed by `getServiceClient()` with `{ onlyPublished: true }`.
- **Server Actions (**Verified**):**
  - `apps/web/src/app/admin/actions.ts` (657 lines): CRUD/move/publish for paths, courses, modules, lessons, concepts, questions, study guides, covers, playlist/video imports, enrichment, transcript fetching, title translation. Uses `run()` wrapper redirecting with `?error=...` and `revalidatePath('/', 'layout')`. Long jobs use `runInBackground()` with Next.js `after()`.
  - `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/actions.ts`: `submitQuizAction`, `completeLessonAction`, `watchLessonAction`, `summarizeLessonAction`.
  - `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/ask-action.ts`: `askLessonAction` (returns `AskState` for `useActionState`, no redirect).
  - Additional action files: `auth/actions.ts`, `start/actions.ts`, `profile/actions.ts`, `profile/plans/actions.ts`, `paths/[pathId]/diagnostic/actions.ts`, `admin/impact/actions.ts`.
- **API Route Handlers (**Verified**):**
  - `GET /api/admin/jobs` (`apps/web/src/app/api/admin/jobs/route.ts`): Lists recent background jobs (`requireAdmin` via `ListBackgroundJobsUseCase`; `401`/`403`/`500`).
  - `POST /api/admin/upload-ticket?kind=video|image` (`apps/web/src/app/api/admin/upload-ticket/route.ts`): Issues signed Cloudinary upload ticket (`requireAdmin` via `CreateUploadTicketUseCase`; `401`/`403`/`503`/`500`).
  - `GET /api/admin/impact-export` (`apps/web/src/app/api/admin/impact-export/route.ts`): Exports anonymized CSV (`requireAdmin` via `ExportImpactCsvUseCase`; `Cache-Control: no-store`).
  - `GET`/`POST /api/cron/reminders` (`apps/web/src/app/api/cron/reminders/route.ts`, `maxDuration = 60`): Daily reminder runner guarded by `timingSafeEqual` against `Authorization: Bearer <CRON_SECRET>`.
- **Background Job Mechanism (**Verified**, `apps/web/src/app/admin/actions.ts:276-314`, `admin-background-jobs.usecases.ts`):**
  - Uses Next.js `after()` (in-process serverless continuation, **not** an external queue or worker).
  - Hardcoded timeout constants: `JOB_LIMIT_MS = 270_000` (vs. `maxDuration = 300`), `IN_FLIGHT_MARGIN_MS = 110_000`, `MIN_ENRICH_BUDGET_MS = 20_000`, `STALE_JOB_MS = 6 * 60_000`.
  - Progress is packed into `background_jobs.message` with prefix `@@progress:<done>/<total>` (`supabase-background-job.repository.ts:22-28`) to avoid adding columns.
  - Because `runInBackground` uses `after()`, it calls `getAdminContainer()` **before** entering `after()` so request cookies remain available.
- **Error Handling Pattern (**Verified**):** Application defines domain/app errors (`UnauthenticatedError`, `ForbiddenError`, `NotFoundError`). Server Actions catch errors and redirect with URL-encoded Arabic `?error=` or `?summaryError=` messages; API routes return JSON with Arabic errors and proper HTTP codes.
- **Cross-Feature `maxDuration` Exports (**Verified**):**
  - `300s`: `admin/paths/[pathId]/page.tsx:43`, `admin/paths/[pathId]/courses/[courseId]/page.tsx:18`, `paths/[pathId]/lessons/[lessonId]/page.tsx:25`.
  - `60s`: `api/cron/reminders/route.ts:11`, `paths/[pathId]/diagnostic/page.tsx:19`, `plan/page.tsx:17`, `start/page.tsx:13`.
  - **Omitted:** `admin/paths/[pathId]/lessons/[lessonId]/page.tsx` (despite synchronous AI calls!).

---

## 8. Authentication and Authorization

- **Middleware (**Verified**, `apps/web/src/middleware.ts`):** Refreshes Supabase SSR auth cookies on every non-static request when Supabase env vars are configured. Performs no route-level redirect or role check itself.
- **Production Auth (`SupabaseAuth`, **Verified**, `packages/infrastructure/src/auth/supabase-auth.ts`):**
  - Two-step flow: password sign-in (`signInWithPassword`) → immediately closes session (`signOut({ scope: 'local' })`) → sends 6-digit email OTP (`signInWithOtp`) → verifies OTP (`verifyOtp` with `type: 'email'`).
  - Sign-up rejects auto-sessions if "Confirm email" is disabled in Supabase (`supabase-auth.ts:56-60`) and detects already-registered confirmed emails via empty `identities` array.
  - Password reset uses OTP (`type: 'recovery'`), updates password, and immediately signs out the temporary recovery session.
- **Development Auth (`DevCookieAuth`, **Verified**, `packages/infrastructure/src/auth/dev-cookie-auth.ts`):** Active **only** when Supabase is unconfigured AND `NODE_ENV !== 'production'` (`apps/web/src/composition/auth.ts:80-108`). Sets `httpOnly`, `sameSite: 'lax'` cookie `qalam_dev_user` with email value (no password, no OTP, user ID `dev-<email>`, 30-day `maxAge`). In production without Supabase keys, `getAuth()` fails closed (returns `null` user and throws on auth actions).
- **Authorization Model (**Verified**):**
  - **Role model:** Binary only — learner vs. admin. No database `roles` table exists.
  - **Admin policy (`AdminPolicy`, `packages/domain/src/services/admin-policy.ts`):** Allow-list parsed from `ADMIN_EMAILS` (comma-separated, case-insensitive, default-deny in all environments).
  - **Enforcement:** Every admin use case calls `requireAdmin(this.deps.policy, request.actor)` (`packages/application/src/use-cases/admin/admin-deps.ts:26-29`), throwing `UnauthenticatedError` or `ForbiddenError`. `AdminLayout` (`apps/web/src/app/admin/layout.tsx:18-32`) also guards rendering.
  - **Student routes:** `LessonPage`, `LessonSummaryPage`, `QuizResultPage`, `summarizeLessonAction`, `askLessonAction`, `submitQuizAction`, `completeLessonAction`, and `watchLessonAction` check `getCurrentUser.execute()`.
  - **Published-only guard:** Enforced in application/infrastructure via `PublishedPathRepository` (`packages/infrastructure/src/persistence/published-path.repository.ts`) and `{ onlyPublished: true }` options on `GetLearningPathUseCase`, `GetLessonUseCase`, `ListLearningPathsUseCase`, and `SummarizeLessonUseCase`.
- **Database-Level Gap (RLS) (**Verified**):** See Section 9 — `learning_paths`, `courses`, `modules`, `lessons` allow `SELECT USING (true)` at the database level, meaning `is_published = false` rows and private `lessons.notes` are readable by anyone holding the public `NEXT_PUBLIC_SUPABASE_ANON_KEY` if queried directly via Supabase PostgREST.

---

## 9. Database Architecture and Data Models

All schema facts are **Verified** from SQL migrations `packages/infrastructure/src/persistence/migrations/001`–`012`. Live database state (which migrations have actually been applied in Supabase) is **Unknown / Not verified**.

| Table | Migration(s) | Key Columns & Constraints | Relationships | RLS Policy |
| --- | --- | --- | --- | --- |
| `public.learners` | `001` | `id UUID PK`, `user_id UUID`, `name`, `email UNIQUE`, `learning_goal`, `weekly_available_hours INT > 0`, `current_level CHECK`, `active_path_id VARCHAR(100)`, timestamps | `user_id → auth.users(id) ON DELETE CASCADE` | `FOR ALL` where `auth.uid() = user_id` |
| `public.concepts` | `001`, `005` | `id VARCHAR(100) PK`, `path_id VARCHAR(100) NOT NULL`, `name`, `description`, `level INT >= 1`, `created_at` | `path_id → learning_paths(id) ON DELETE CASCADE` | `SELECT USING (true)` |
| `public.concept_prerequisites` | `001` | `(concept_id, prerequisite_concept_id) PK`, `CHECK (concept_id <> prerequisite_concept_id)` | Both → `concepts(id) ON DELETE CASCADE` | `SELECT USING (true)` |
| `public.learning_paths` | `001`, `007`, `009` | `id VARCHAR(100) PK`, `title`, `description`, `target_goal`, `subject`, `cover_url TEXT`, `is_published BOOLEAN DEFAULT false`, timestamps | Parent of `concepts`, `courses` | `SELECT USING (true)` **(exposes drafts!)** |
| `public.courses` | `005`, `007`, `009`, `010` | `id VARCHAR(100) PK`, `path_id NOT NULL`, `concept_id NOT NULL`, `title`, `description`, `order_index >= 1`, `cover_url TEXT`, `is_published BOOLEAN DEFAULT false`, `created_at` | `path_id → learning_paths ON DELETE CASCADE`; `concept_id → concepts NO ACTION DEFERRABLE INITIALLY DEFERRED` (`010`) | `SELECT USING (true)` **(exposes drafts!)** |
| `public.modules` | `001`, `005`, `009` | `id VARCHAR(100) PK`, `path_id NULL` (legacy nullable after `005`), `course_id NOT NULL`, `title`, `description`, `order_index >= 1`, `is_published BOOLEAN DEFAULT false`, `created_at` | `course_id → courses(id) ON DELETE CASCADE` | `SELECT USING (true)` **(exposes drafts!)** |
| `public.lessons` | `001`, `002`, `003`, `004`, `005`, `009` | `id VARCHAR(100) PK`, `module_id NOT NULL`, `title`, `video_id VARCHAR(50)`, `start_seconds >= 0`, `end_seconds > start_seconds`, `source_url`, `channel_name`, `language DEFAULT 'ar'`, `summary TEXT`, `reviewed_by_human BOOLEAN DEFAULT false`, `order_index INT DEFAULT 1 >= 1`, `notes TEXT`, `media_url TEXT`, `study_guide TEXT`, `is_published BOOLEAN DEFAULT false`, `created_at` | `module_id → modules(id) ON DELETE CASCADE` (`concept_id` dropped in `005`) | `SELECT USING (true)` **(exposes drafts & `notes`!)** |
| `public.learner_concept_states` | `001` | `id UUID PK`, `learner_id`, `concept_id`, `level CHECK`, `confidence_score NUMERIC(3,2)`, `last_reviewed_at`, `next_review_due`, `updated_at`, `UNIQUE(learner_id, concept_id)` | `learner_id → learners ON DELETE CASCADE`, `concept_id → concepts ON DELETE CASCADE` | `FOR ALL` own learner |
| `public.learning_events` | `002` | `id UUID PK`, `user_id NOT NULL`, `type VARCHAR(50)`, `payload JSONB DEFAULT '{}'`, `occurred_at TIMESTAMPTZ NOT NULL` | `user_id → auth.users(id) ON DELETE CASCADE` | `FOR ALL` where `auth.uid() = user_id` |
| `public.quiz_questions` | `003`, `005`, `010` | `id VARCHAR(100) PK`, `lesson_id NOT NULL`, `concept_id NOT NULL`, `prompt TEXT`, `choices JSONB`, `correct_index INT >= 0`, `explanation TEXT`, `status IN ('draft','approved')`, `origin IN ('ai','manual')`, `created_at` | `lesson_id → lessons ON DELETE CASCADE`; `concept_id → concepts NO ACTION DEFERRABLE INITIALLY DEFERRED` (`010`) | `SELECT USING (false)` (service_role only) |
| `public.background_jobs` | `006` | `id VARCHAR(100) PK`, `job_key VARCHAR(300)`, `label TEXT`, `status IN ('running','done','failed')`, `message TEXT`, `started_at`, `finished_at` | Standalone | RLS enabled, **no policies** (service_role only) |
| `public.video_transcripts` | `008` | `video_id VARCHAR(20) PK`, `segments JSONB NOT NULL`, `fetched_at TIMESTAMPTZ` | Standalone (keyed by YouTube ID, **not** FK to `lessons`) | RLS enabled, **no policies** (service_role only) |
| `public.reminder_preferences` | `011` | `user_id UUID PK`, `email TEXT`, `reminders_enabled`, `weekly_digest_enabled`, `last_reminder_sent_at`, `last_digest_sent_at`, `updated_at` | `user_id → auth.users ON DELETE CASCADE` | `FOR ALL` where `auth.uid() = user_id` |
| `public.study_participants` | `012` | `user_id UUID PK`, `cohort IN ('qalam','control','organic')`, `pre_test_score`, `post_test_score`, `satisfaction_rating 1..5`, `notes`, `updated_at` | `user_id → auth.users ON DELETE CASCADE` | RLS enabled, **no policies** (service_role only) |

- **Unused / Orphaned Schema vs. Live Storage (**Verified**):**
  - `public.learners` and `public.learner_concept_states` exist in migration `001`, and `InMemoryLearnerRepository` exists in `packages/infrastructure`, **but** no `SupabaseLearnerRepository` was found; onboarding goals, personal plans, quiz attempts, mastery/spaced-review state, and progress are all derived from `public.learning_events` instead!
  - `public.lessons.summary` and `public.lessons.study_guide` are both plain nullable `TEXT` columns — there is **no** `lesson_summaries`, `summary_sections`, `summary_blocks`, or `summary_versions` table.
  - Note: `005_concept_course_hierarchy.sql` is a **destructive** migration (`TRUNCATE ... CASCADE`). `010`–`012` are non-destructive.
  - **ORM / Query Layer:** No ORM (Prisma/Drizzle/etc.). Hand-written repository adapters wrap a minimal structural `SupabaseDataClient` interface (`supabase-path.repository.ts:31-37`) that supports only `.select()`, `.eq()`, `.upsert()`, and `.delete().eq()` — no transactions, no `.in()`, no `.order()`, no `.limit()`.
  - **Local Snapshot (`packages/infrastructure/src/persistence/local-snapshot.ts`):** Schema `version: 2` serializes `paths` (including `coverUrl`, `isPublished`, `notes`, `mediaUrl`, `studyGuide`, `summary`, `reviewedByHuman`), `concepts`, `questions`, and `events` atomically via `.tmp` + `renameSync`. It does **not** persist `background_jobs`, `video_transcripts`, `reminder_preferences`, or `study_participants`.

---

## 10. Course and YouTube Ingestion Pipeline

1. **Manual Creation (**Verified**):** Admins create paths (`CreatePathUseCase`), concepts (`CreateConceptUseCase`), courses (`AddCourseUseCase`), modules (`AddModuleUseCase`), and lessons (`AddLessonUseCase`) from `/admin`, `/admin/concepts`, `/admin/paths/[pathId]`, and `/admin/paths/[pathId]/courses/[courseId]`. YouTube URLs/IDs and timecodes are parsed purely in `packages/domain/src/value-objects/youtube.ts` (`parseYouTubeVideoId`, `parseYouTubePlaylistId`, `parseTimecode`). Uploaded videos go directly from browser to Cloudinary via signed upload (`cloudinary-upload.ts` + `POST /api/admin/upload-ticket`), validated by `parseCloudinaryVideoUrl` (`packages/domain/src/value-objects/cloudinary-media.ts:15-36`).
2. **YouTube Playlist Import (`ImportPlaylistUseCase`, **Verified**, `packages/application/src/use-cases/admin/admin-playlist-import.usecases.ts`):**
   - **UI Entry:** `ImportSourceCard` (`apps/web/src/components/import-source-card.tsx:107-125`) → `importPlaylistAction` (`apps/web/src/app/admin/actions.ts:336-349`), running in background via `runInBackground` + `after()`. Also supports `courseId` to **complete** an interrupted import (`تكملة القائمة` module, skipping AI structuring).
   - **Metadata Fetching (`YouTubePlaylistCatalog.listVideos`, `packages/infrastructure/src/youtube/youtube-playlist-catalog.ts:43-81`):** Calls YouTube Data API v3 `playlistItems` (`part=contentDetails`, `maxResults=50`, paginated up to `MAX_ITEMS = 2000`) then `videos` (`part=snippet,contentDetails`, batches of 50). Preserves playlist order; drops private/deleted videos and videos with `durationSeconds <= 0`; deduplicates against existing `videoId`s anywhere in the path.
   - **Title Translation (`translateTitles`, `packages/application/src/use-cases/admin/admin-title-translation.usecases.ts`):** Titles lacking Arabic chars and containing Latin chars are translated in batches of 40 via `LlmClient.generateJson`; failures silently preserve original titles. Original titles are retained for `ar`/`en` language inference.
   - **AI Structuring:**
     - `≤ 50` videos (`DETAILED_DRAFT_MAX_VIDEOS`): sends title, original title, channel, and first 240 chars of description (`DESCRIPTION_EXCERPT = 240`) with `PLAYLIST_STRUCTURE_SCHEMA`. Generates concept (matching existing concept ID in path or creating a new one with prerequisites), `courseTitle`, `courseDescription`, modules, lesson Arabic titles, lesson brief `summary`, and `language`.
     - `> 50` videos: switches to `LARGE_PLAYLIST_SCHEMA`, sending titles only (no descriptions) and asking only for `{ firstIndex, lastIndex }` ranges per module. Result leaves `lesson.summary` empty (`''`).
     - Retries **once** on JSON / invalid structure errors. Unassigned videos are never dropped — they go into a fallback module (`دروس إضافية`).
   - **Persistence & Safety:** Resolves/creates concept first (FK dependency), reloads fresh `LearningPath` to avoid clobbering concurrent edits, sets every imported lesson to full video duration (`0 → durationSeconds`), `reviewedByHuman: false`, and `isPublished: false`.
   - **Chained Auto-Enrichment (`importPlaylistAction`, `actions.ts:345-346`):** Immediately invokes `enrichAndSummarize(admin, pathId, courseId, startedAt, report)` within the remaining `JOB_LIMIT_MS - IN_FLIGHT_MARGIN_MS` budget (`160s` max if import took `0s`). If budget runs out (`< 20s` left or deadline hit), remaining lessons wait for the admin to click «أكمل الملاحظات والملخصات والأسئلة».
3. **Standalone Videos Import (`ImportVideosUseCase`, **Verified**, `packages/application/src/use-cases/admin/admin-videos-import.usecases.ts`):** Accepts mixed ordered list of YouTube URLs (`getVideos` metadata lookup) and Cloudinary uploads into a single module (`الدروس`). **No AI structuring** (only title translation for YouTube items), and `importVideosAction` does **not** chain `enrichAndSummarize` automatically.
4. **Source Attribution (**Verified**):** `Lesson` requires non-empty `channelName` and `sourceUrl` (`lesson.ts:62-68`), and `YouTubePlayer` / `LessonPlayer` always display channel attribution. Videos are embedded/linked only — never re-hosted from YouTube.

---

## 11. Transcript Extraction and Processing

- **Library & Strategy (**Verified**, `packages/infrastructure/src/youtube/youtube-transcript-source.ts`):**
  - Uses `youtube-transcript-plus` (`fetchTranscript(videoId, { lang })`), which calls YouTube's **unofficial** transcript endpoint. Comment explicitly notes datacenter IPs (e.g., Vercel) may be blocked and no proxy/IP rotation is used.
  - Wraps each fetch in a `Promise.race` timeout (`FETCH_TIMEOUT_MS = 25_000`).
  - Maps `YoutubeTranscriptDisabledError`, `YoutubeTranscriptNotAvailableError`, `YoutubeTranscriptNotAvailableLanguageError`, and `YoutubeTranscriptVideoUnavailableError` to `null` (no transcript). Maps `YoutubeTranscriptTooManyRequestError` to a thrown Arabic rate-limit/block error.
  - Stores normalized `{ startSeconds: s.offset, text: s.text }[]` (dropping blank lines).
- **Storage (**Verified**, `migrations/008_video_transcripts.sql`, `supabase-transcript.store.ts`, `in-memory-transcript.store.ts`):**
  - Cached once per `video_id` in `public.video_transcripts` (`segments JSONB`, `fetched_at TIMESTAMPTZ`). RLS enabled with no public policies — internal admin/server source only, never shown to students.
  - Development fallback uses `InMemoryTranscriptStore` (lost on restart; not saved in `local-snapshot.ts`).
- **Batch Fetching Paths (**Verified**):**
  1. **Local CLI (`npm run fetch-transcripts`, `scripts/fetch-transcripts.mjs`):** Runs from owner's residential IP using `SUPABASE_SERVICE_ROLE_KEY`. Processes sequentially with `DEFAULT_DELAY_MS = 2500` ms between videos and stops early after `MAX_CONSECUTIVE_FAILURES = 3` (`fetch-transcripts.usecases.ts:13-14, 59-62`).
  2. **Admin Course Page Button (`fetchTranscriptsAction`, `admin/paths/[pathId]/courses/[courseId]/page.tsx:58-70`):** Runs `FetchCourseTranscriptsUseCase` inside `runInBackground` with progress reporting. Fails with guidance to run `npm run fetch-transcripts` locally if YouTube blocks the server.
- **Range Filtering & Truncation (**Verified**, `packages/domain/src/value-objects/transcript.ts:13-32`):**
  - `transcriptTextForRange(segments, startSeconds, endSeconds)` keeps segments whose `startSeconds >= start && startSeconds < end`, sorts ascending, collapses whitespace, joins with spaces (⚠️ **timestamps are discarded in the returned string!**), and hard-truncates at `MAX_TRANSCRIPT_CHARS = 80_000`.
  - **No semantic chunking, overlap, or multi-video transcript merging exists.** Everything operates strictly per single `Lesson` (`videoId` + `[startSeconds, endSeconds]`).
- **Fallback When Unavailable (**Verified**, `packages/application/src/use-cases/admin/admin-quiz.usecases.ts:130-198`):**
  - `transcriptForLesson()` checks store → tries live fetch & saves → returns `null` on any error.
  - If `null` (or if transcript-based notes LLM generation fails/returns empty), `DraftLessonNotesUseCase` falls back to `llm.describeVideo(...)` (supported only by `GeminiLlmClient`), sending the public YouTube URL with `start_offset`, `end_offset`, `VIDEO_FPS = 0.5`, and `MEDIA_RESOLUTION_LOW`.
  - If the active LLM chain has no `describeVideo` capability, it throws an Arabic error instructing the admin to use Gemini or write notes manually.
  - For Cloudinary-uploaded lessons (`lesson.mediaUrl` set), both transcript extraction (`lesson.youtubeVideoId` is `undefined`) and `describeVideo` are skipped; notes must be typed manually.

---

## 12. AI Integration and Provider Configuration

- **Port Interface (**Verified**, `packages/application/src/ports/llm-client.port.ts`):**
  - `generateJson(request: { system, user, schema }): Promise<unknown>`
  - Optional `describeVideo?(request: { videoUrl, startSeconds, endSeconds, instructions }): Promise<string>`
- **Provider Selection & Fallback Chain (**Verified**, `apps/web/src/composition/llm.ts:24-61`):**
  - Environment variable names (values **never** inspected): `LLM_PROVIDER`, `GROQ_API_KEY`, `GROQ_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`.
  - When `LLM_PROVIDER` is unset: if any of `GROQ_API_KEY`, `GEMINI_API_KEY`, or `OPENROUTER_API_KEY` is present, selects `'free'` chain in order: **Groq → Gemini → OpenRouter** wrapped in `FallbackLlmClient`; else if `ANTHROPIC_API_KEY` is present, uses Anthropic; else returns `unconfiguredLlmClient`.
  - `LLM_PROVIDER` explicitly accepts `'groq'`, `'gemini'`, `'openrouter'`, or `'anthropic'` in code (note: `.env.example:31` omits `openrouter` in its comment).
- **Adapter Implementations (**Verified**):**
  1. **`OpenAiCompatibleLlmClient` (`packages/infrastructure/src/llm/openai-compatible-llm-client.ts`):** Used for Groq (`https://api.groq.com/openai/v1`, default `llama-3.3-70b-versatile`, timeout `20s`) and OpenRouter (`https://openrouter.ai/api/v1`, default `openrouter/free`, timeout `30s`). Sends `response_format: { type: 'json_object' }`, `temperature: 0.3`, embeds JSON Schema inside the system prompt. No `describeVideo`. Falls back (`TryNextProvider`) on network/timeout, `403`, `429`, `404`, `>=500`. Does **not** fall back on `401`, invalid JSON, or `finish_reason === 'length'`.
  2. **`GeminiLlmClient` (`packages/infrastructure/src/llm/gemini-llm-client.ts`):** Calls `https://generativelanguage.googleapis.com/v1beta/models/<model>:generateContent` via `fetch` with `x-goog-api-key` header. Default model rotation: `['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-flash-lite']` (fast mode for Ask Qalam uses `['gemini-3.1-flash-lite', 'gemini-3.8-flash']` with `15s` per-model timeout). Default timeouts: `45s` JSON, `120s` video. Sends `responseMimeType: 'application/json'`, `thinkingConfig: { thinkingBudget: 0 }`, and embeds JSON Schema in `systemInstruction` (not `responseSchema`). Retries once on `SyntaxError`, strips rejected tuning params (`thinkingConfig`, `mediaResolution`, `fps`) on `400`, and rotates models on timeout/`429`/`404`/`>=500`. Stops immediately on key errors or `SAFETY`/`PROHIBITED_CONTENT`/`MAX_TOKENS`. Supports `describeVideo` with `VIDEO_FPS = 0.5` and `MEDIA_RESOLUTION_LOW`.
  3. **`AnthropicLlmClient` (`packages/infrastructure/src/llm/anthropic-llm-client.ts`):** Uses `@anthropic-ai/sdk` `client.beta.messages.create` with default model `claude-opus-5-5`, `max_tokens: 16000`, `betas: ['server-side-fallback-2026-07-01']`, `fallbacks: 'default'`, `output_config: { effort: 'medium', format: { type: 'json_schema', schema } }`. No `temperature` and no `describeVideo`.
  4. **`FallbackLlmClient` (`packages/infrastructure/src/llm/fallback-llm-client.ts`):** Iterates providers on `TryNextProvider` or `error.message.includes('ضغط مؤقت على الخدمة')` (fragile Arabic string coupling!). Routes `describeVideo` to the first provider implementing it. Logs latency/failures to `console.log`.
- **Timeout Wrappers (`apps/web/src/composition/llm.ts:63-95`):** `getAgentLlmClient()` = `8s`; `getPlanLlmClient()` = `40s` default (`120s` + `fast: true` for `AskLessonUseCase`, `100s` for `BuildPersonalPlanUseCase`, `50s` for `RevisePersonalPlanUseCase`). Note: `Promise.race` timeouts do **not** cancel underlying `fetch` calls with an `AbortController`!
- **Model ID Availability (**Unknown**):** Because no live API calls were made during this audit, it is **Unknown / Not verified** whether default model IDs `claude-opus-5-5`, `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.1-flash-lite`, `llama-3.3-70b-versatile`, and `openrouter/free` are currently valid and accessible on live provider accounts.
- **Privacy Notice (**Verified**):** Comments in `.env.example:13` and `gemini-llm-client.ts:4-5` warn that Gemini's free tier may use prompts to improve Google products, so the codebase sends lesson titles/owner notes (and note: `AskLessonUseCase` sends student questions too, while onboarding/plan revision send learner `interest`, `field`, and chat messages — not emails or user IDs).

---

## 13. Prompt Engineering Analysis

All prompts are inline TypeScript template strings inside `packages/application/src/` (no external prompt registry, versioning, or `.prompt` files). Every structured-output prompt enforces **plain Arabic text — forbidding Markdown, LaTeX, and `$`**.

| Purpose | File & Lines | Inputs | Output Schema / Validation | Notable Constraints & Fallback |
| --- | --- | --- | --- | --- |
| **Video → Source Notes** | `admin-quiz.usecases.ts:98-105` | YouTube URL + `startSeconds`..`endSeconds` | Free text (`describeVideo`) | Numbered points strictly from segment; no outside facts; no Markdown/LaTeX/`$`. |
| **Transcript → Source Notes** | `admin-quiz.usecases.ts:107-116, 175-190` | Title, channel, transcript (≤80k chars) | `TRANSCRIPT_NOTES_SCHEMA`: `{ points: string[] }` | Warns of ASR typos; returns empty list if unclear; formatted as `1. ...`; falls back to video on error/empty. |
| **Notes → Study Guide** | `admin-study-guide.usecases.ts:17-69` | Title, concept name, `lesson.notes` | `STUDY_GUIDE_SCHEMA`: `{ overview: string, sections: [{ heading, paragraphs?, points[] }] }` | 2–6 sections; strictly from notes; **bans LaTeX, `$`, Markdown**; truncated to `MAX_GUIDE_CHARS = 8000`; validated by `parseGeneratedStudyGuide`. |
| **Notes → Quiz Questions** | `admin-quiz.usecases.ts:36-46`, `generated-questions.ts` | Title, concept, channel, count (1–8), `lesson.notes` | `GENERATED_QUESTIONS_SCHEMA`: `{ questions: [{ prompt, choices[], correctIndex, explanation }] }` | Strictly from notes; 4 choices; forbids "according to source" phrasing; plain text only; validated by `parseGeneratedQuestions` + `QuizQuestion` domain invariants (3–5 unique choices). |
| **Ask Qalam (Lesson Q&A)** | `ask-lesson.usecase.ts:14-60` | Title, `[summary, notes, studyGuide]`, question (≤500 chars) | `{ answerable: boolean, answer: string }` | Grounded-only, prompt-injection defense sentence, plain text only, single-turn (no chat history yet — PRD-13 pending). |
| **Playlist Structuring (≤50)** | `admin-playlist-import.usecases.ts:81-177` | Path title, existing path concepts, video titles/originals/channel/desc (≤240c) | `PLAYLIST_STRUCTURE_SCHEMA` (flattened `courseTitle`/`courseDescription` to help weaker models) | Reuses or creates 1 concept; 1–8 modules; brief lesson summary; retries once on JSON/schema error. |
| **Playlist Structuring (>50)** | `admin-playlist-import.usecases.ts:189-243` | Path title, concepts, video titles only | `LARGE_PLAYLIST_SCHEMA`: modules with `firstIndex`/`lastIndex` | No lesson summaries generated; retries once on JSON/schema error. |
| **Title Translation** | `admin-title-translation.usecases.ts:21-41` | Non-Arabic titles with Latin chars (batches of 40) | `{ titles: [{ index, title }] }` | Keeps technical terms (Python, C++, API, Git); silently ignores failures; accepts only entries containing Arabic characters. |
| **Onboarding Path Pick** | `personal-plan.usecases.ts:59-72` | Interest, field, level, available paths | `{ pathId, rationale }` | Must pick from existing catalog only; skipped if only 1 path exists; keyword fallback on failure. |
| **Study Plan Week Labels** | `personal-plan.usecases.ts:174-195` | Interest, field, path title, deterministic weeks + lesson titles | `{ summary, weeks: [{ week, title, focus }] }` | Cannot alter lesson ordering/assignment; deterministic fallback labels. |
| **Study Plan Chat Revision** | `personal-plan.usecases.ts:392-425` | Goal, remaining lessons w/ minutes & status, current weeks, other paths, last 3 chat turns, message (≤1000c) | `{ reply, changed, hoursPerDay, pathId, weeks }` | Output normalized by `normalizePlanArrangement` in Domain; verifies `actuallyChanged` by signature comparison rather than trusting `changed`. |
| **Agent Decision Explanation** | `learning-agent.ts:154-177`, `decision-explanation.ts` | Deterministic decision, lesson title, failures, lastPercent, reason | `{ explanation }` (≤500 chars) | Cannot alter decision; skipped for `proceed` and silently omitted on error/schema mismatch. |

- **Prompt Duplication Observation (**Verified**):** `SYSTEM_PROMPT` plain-text bans and ad-hoc manual validators (`isStrings`, `str`, `num`) are duplicated across files because `packages/application` has no schema validation dependency (e.g., Zod is not installed).

---

## 14. End-to-End Summary Generation Pipeline

Two distinct summary concepts exist in Qalam:
1. **Brief Summary (`lessons.summary`):** Optional 1–2 sentence blurb drafted during small-playlist import (`≤ 50` videos) from YouTube video descriptions, or manually edited in `admin/paths/[pathId]/lessons/[lessonId]`.
2. **Reading / PDF Study Guide (`lessons.study_guide`):** Multi-section summary generated strictly from `lessons.notes` (never directly from transcripts or video).

```mermaid
flowchart TD
    subgraph Ingestion ["1. Content & Notes Ingestion (Admin / CLI)"]
        A1["Admin: ImportPlaylistAction\n(admin/actions.ts)"] --> A2["ImportPlaylistUseCase\n(YouTube Data API v3)"]
        A2 --> A3["Save Lessons (notes=null,\nstudy_guide=null, is_published=false)"]
        A2 -. "brief summary\n(<=50 videos only)" .-> DB_SUM[("lessons.summary")]
        B1["Admin button or CLI\nnpm run fetch-transcripts"] --> B2["YoutubeTranscriptSource\n(unofficial API)"]
        B2 --> DB_TR[("video_transcripts\n(JSONB segments)")]
    end

    subgraph Enrichment ["2. Notes & Study Guide Generation"]
        C1["Admin: EnrichPathAction\n(after() background job, concurrency=3)"] --> C2["DraftLessonNotesUseCase"]
        C3["Admin lesson page:\ndraftNotesAction (sync, NO maxDuration!)"] --> C2
        C2 --> C4{"transcriptForLesson()\nDB cache -> live fetch"}
        C4 -- "found" --> C5["LlmClient.generateJson()\n(TRANSCRIPT_NOTES_SCHEMA)"]
        C4 -- "null / error" --> C6["LlmClient.describeVideo()\n(Gemini YouTube URL)"]
        C5 --> DB_NOTES[("lessons.notes\n(reviewedByHuman=false,\nisPublished unchanged!)")]
        C6 --> DB_NOTES

        C1 --> D1["GenerateStudyGuideUseCase\n(parallel w/ GenerateQuestionsUseCase)"]
        D0["admin/actions.ts:\ngenerateStudyGuideAction\n(UNWIRED IN UI)"] -.-> D1
        D1 --> D2["generateStudyGuideText()\n(requires lessons.notes)"]
        DB_NOTES --> D2
        D2 --> D3["LlmClient.generateJson()\n(STUDY_GUIDE_SCHEMA)\nPlain text only, no MD/LaTeX"]
        D3 --> D4["parseGeneratedStudyGuide()\nformatStudyGuide() <= 8000 chars"]
        D4 --> D5["persistLesson()\n(reviewedByHuman=false,\nisPublished unchanged!)"]
        D5 --> DB_SG[("lessons.study_guide\n(TEXT)")]

        E1["Admin lesson page:\nsaveStudyGuideAction"] --> E2["SetStudyGuideUseCase\n(reviewedByHuman=false,\nisPublished unchanged!)"]
        E2 --> DB_SG
    end

    subgraph StudentDemand ["3. Student On-Demand Fallback"]
        S1["Student LessonPage:\n'Summarize for me' button"] --> S2["summarizeLessonAction\n(getLessonSummarizer, service_role,\nonlyPublished=true)"]
        S2 --> S3["SummarizeLessonUseCase"]
        S3 -- "studyGuide exists" --> S5["Return cached text"]
        S3 -- "studyGuide empty" --> D2
        S3 --> S4["persistLesson() directly!\n(reviewedByHuman NOT reset;\nno rate limit / review gate)"]
        S4 --> DB_SG
    end

    subgraph Rendering ["4. Student Delivery & Rendering"]
        DB_SG --> R1["LessonPage (/lessons/[id])\nparseStudyGuide() -> tab 'summary'\n(dynamic='force-dynamic', maxDuration=300)"]
        DB_SUM --> R1
        DB_SG --> R2["LessonSummaryPage\n(/lessons/[id]/summary)\nparseStudyGuide() -> #summary-sheet"]
        R2 --> R3["PrintButton:\nhtml2canvas-pro (scale=2, JPEG) + jsPDF\nA4 multi-page raster PDF"]
        DB_SG -. "also read as Q&A context" .-> R4["AskLessonUseCase\n([summary, notes, studyGuide])"]
    end
```

### Step-by-Step Verification Trace

| Step | Component | Verified File / Symbol | Notes |
| --- | --- | --- | --- |
| 1 | Admin UI Controls | `import-source-card.tsx:107`, `admin/paths/[pathId]/courses/[courseId]/page.tsx:78`, `admin/paths/[pathId]/lessons/[lessonId]/page.tsx:130,176` | **Gap:** No button invokes `generateStudyGuideAction` on the lesson edit page. |
| 2 | Background vs. Sync | `admin/actions.ts:276-314` (`runInBackground` + `after()`), `:550-569` | Playlist import & enrich run in background (`ENRICH_CONCURRENCY = 3`); single-lesson draft/study-guide/questions run synchronously. |
| 3 | Source Retrieval | `admin-quiz.usecases.ts:130-143` (`transcriptForLesson`), `admin-study-guide.usecases.ts:77` | Notes come from transcript → Gemini video fallback. Study guide reads **only** `lesson.notes` (throws if missing). |
| 4 | Prompt & LLM Call | `admin-study-guide.usecases.ts:17-85`, `apps/web/src/composition/llm.ts:24-61` | Provider chain: Groq → Gemini → OpenRouter (or Anthropic). Schema passed in prompt text for Groq/Gemini/OpenRouter, native `json_schema` for Anthropic. |
| 5 | Parsing & Validation | `parseGeneratedStudyGuide` (`admin-study-guide.usecases.ts:57-69`), `formatStudyGuide` (`study-guide.ts:16-27`) | Strict runtime type checks; flattens structured JSON into `## heading` / paragraph / `- point` text capped at `8000` chars. **No retries** on `generateStudyGuideText` (only inside `GeminiLlmClient` on `SyntaxError`). |
| 6 | Persistence | `persistLesson` (`admin-deps.ts:38-41`), `SupabasePathRepository.saveLesson` (`supabase-path.repository.ts:220-228`) | Single-row upsert on `public.lessons` (`study_guide` column). `GenerateStudyGuideUseCase` reloads fresh path before saving; `SummarizeLessonUseCase` writes from initial read (safe only because `saveLesson` updates one row, though concurrent edits to that same lesson row can race — last write wins). |
| 7 | Publication Logic | `PublishedPathRepository`, `Lesson.toPublishedView` | **Inconsistency verified:** `SetStudyGuideUseCase` and `GenerateStudyGuideUseCase` clear `reviewedByHuman` but leave `isPublished` untouched! `SummarizeLessonUseCase` leaves both untouched and caches globally for all learners immediately. |
| 8 | Student Routes & Auth | `lessons/[lessonId]/page.tsx`, `lessons/[lessonId]/summary/page.tsx` | Both require login (`redirect('/login?next=...')`), use `force-dynamic`, and read through `PublishedPathRepository`. |
| 9 | Rendering & PDF | `parseStudyGuide` (`study-guide.ts:30-54`), `PrintButton` (`print-button.tsx:12-125`) | Safe React JSX rendering (no raw HTML injection). Zero caching headers/ISR. No `summary_viewed` analytics event is recorded. |

---

## 15. Summary Data Model and Persistence

- **Columns on `public.lessons` (**Verified**, `001`, `003`, `004`):**
  - `summary TEXT NULL` — short overview blurb (shown in both main lesson column "ما ستخرج به" and top of "الملخص" tab, plus Library search & Ask Qalam).
  - `notes TEXT NULL` — owner/internal source notes (never rendered to students directly; feeds study guide, quizzes, and Ask Qalam).
  - `study_guide TEXT NULL` — serialized plain text following the micro-grammar below.
- **Serialization Grammar (**Verified**, `packages/domain/src/services/study-guide.ts:1-54`):**
  - Lines starting with `'## '` → start a new `StudyGuideSection` with `heading`.
  - Lines starting with `'- '` → append to `current.points`.
  - Any other non-empty line → append to `current.paragraphs`.
  - Blocks separated by `\n\n`. No escaping, no nesting, no inline emphasis, no code fences, no tables, no links, no images, no timestamps, no metadata (model name, source note hash, version, `generated_at`, `edited_by`, or `status`).
- **Missing Persistence Capabilities (**Verified**):**
  - No versioning / draft-vs-approved separation (unlike `quiz_questions`, which has `status: 'draft' | 'approved'` and `origin: 'ai' | 'manual'`).
  - No staleness tracking when `lessons.notes` or video segment `[startSeconds, endSeconds]` changes — existing `study_guide` persists untouched forever unless manually cleared.
  - No per-section or per-block identifiers (needed for anchors, timestamps, inline quizzes, or diagrams).
  - No `generated_by`, `source_hash`, or `model_id` audit trail.
  - No `study_guide` event types in `LEARNING_EVENT_TYPES` (`learning-event.ts:7-21`) to measure summary usage or PDF downloads.

---

## 16. Student Summary Rendering Architecture

- **Primary Locations (**Verified**):**
  1. **Embedded Lesson Workspace Tab:** `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/page.tsx:108-174` inside `LessonWorkspaceTabs` (`apps/web/src/components/lesson-workspace-tabs.tsx`, right/start 60% sticky video player + left/end 40% tab panel in RTL). Tabs (`summary` / `ask` / `quiz`) follow WAI-ARIA Tabs Pattern with RTL-aware arrow keys (`ArrowLeft` = next, `ArrowRight` = prev), URL sync (`?tab=`), and `hidden` panels preserving React state.
  2. **Standalone Printable / PDF Route:** `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/summary/page.tsx:1-75`. Centered `max-w-3xl` article with `QalamLogo` header/footer, path/module breadcrumbs, channel attribution, AI disclaimer, and `PrintButton` targeting `#summary-sheet`.
- **Supported Content Formats (**Verified**):** Plain text only (`<h2>`/`<h3>`, `<p>`, `<ul><li>`). Even `*bold*`, `` `code` ``, tables, LaTeX, links, or URLs render as literal raw characters.
- **Sanitization & Security (**Verified**):** Because React escapes all text children and no `dangerouslySetInnerHTML`/HTML parser is used, summary rendering is naturally XSS-safe today.
- **RTL & Arabic Typography (**Verified**):** Global `dir="rtl"` and `lang="ar"`; logical spacing utilities (`ps-5`, `ps-6`, `border-s-4`, `text-start`, `text-end`). **Typography risk:** `KOMission-Black.otf` (single Black weight!) is the primary `--font-sans` for body reading text (`globals.css:70`, `layout.tsx:20-25`) — if it contains Arabic glyphs, long study guides render in Black weight; otherwise fallback hits `Tajawal` (which lacks weight `600`, noted in `layout.tsx:17`). Actual glyph coverage inside `KOMission-Black.otf` was not inspected (**Unknown**).
- **Responsive & Accessibility (**Verified**):** Split grid collapses to 1 column below `lg:`; `LessonWorkspaceTabs` implements `role="tablist"`, `role="tab"`, `role="tabpanel"`, `aria-selected`, `aria-controls`, `aria-labelledby`, keyboard nav, and `tabIndex={0}` focus management. `PrintButton` dialog (`print-button.tsx:96-120`) sets `role="dialog" aria-modal="true"`, **but** lacks Escape-key handling, focus trapping, and `aria-labelledby`.
- **PDF Export Constraints (**Verified**, `apps/web/src/components/print-button.tsx:25-88`):**
  - Captures `#summary-sheet` via `html2canvas-pro` at `scale: 2` forced to `data-theme="light"`, converts canvas slices to JPEG (`0.95` quality), and places them on A4 `jsPDF` pages (`10mm` margin).
  - Slices at `[data-pdf-block]` element boundaries if a boundary sits between `50%` and `100%` of `pagePx`; otherwise cuts mid-pixel!
  - Preserves Arabic cursive shaping, **but** produces non-selectable/non-searchable raster PDFs, larger file sizes, no clickable links, and cannot paginate cleanly through oversized visual blocks.
  - Note: Only `/summary/page.tsx` tags sections with `data-pdf-block`; the embedded lesson tab does not include `PrintButton` directly (it links to `/summary`).
- **Fixed Template vs. Block Model (**Verified**):** Strictly a **fixed template** (`heading` + `paragraphs[]` + `points[]`). Zero dynamic block registry or rich visual components exist in summaries.

---

## 17. Learning Plans, Learning Paths, Quizzes, and Progress

All adjacent features read from `PublishedPathRepository` and event-sourced `public.learning_events` — **no feature directly depends on `lessons.study_guide`** except `AskLessonUseCase` and admin enrichment!

- **Learning Paths & Concepts (**Verified**, `learning-path.ts`, `course.ts`, `module.ts`, `concept.ts`, `catalog.usecases.ts`):**
  - Hierarchical publishing (`publish*Tree` / `unpublish*Tree`) cascades up on publish and prunes empty ancestors on unpublish. `toPublishedView()` hides unpublished containers and empty published containers.
  - Concept map (`/concepts`, `/concepts/[conceptId]`) groups concepts by level for published paths only and lists prerequisites + courses.
  - Library (`/library`) searches normalized Arabic text across `title`, brief `summary` (NOT `study_guide`), `channelName`, and `moduleTitle`.
- **Quizzes & Diagnostic (**Verified**, `learner-quiz.usecases.ts`, `diagnostic.usecases.ts`, `quiz-grading.ts`, `diagnostic.ts`):**
  - Pass threshold unified at `QUIZ_PASS_PERCENT = 70` (`learning-agent-rules.ts:24`).
  - `SubmitQuizUseCase` grades server-side using `getServiceClient()`, stores `attempt_submitted` event with `attemptId`, `questionIds`, `answers`, `wrongQuestionIds`, `weakConceptIds`, and auto-records `lesson_completed` (`source: 'quiz_pass'`) if `percent >= 70`.
  - `CompleteLessonUseCase` blocks manual completion when approved quiz questions exist unless the latest quiz passed.
  - `watchLessonAction` records `lesson_watched` (excluded from completion percent).
  - Diagnostic (`selectDiagnosticQuestions`, `planDiagnosticSkips`) targets `MIN_DIAGNOSTIC_QUESTIONS = 15`, requires `MIN_EVIDENCE_QUESTIONS = 2` all-correct answers per concept to emit `plan_decision` (`decision: 'skip_lesson'`) events.
- **Progress, Learning Agent & Achievements (**Verified**, `path-progress.ts`, `learning-agent-rules.ts`, `learning-agent.ts`, `today-agenda.ts`):**
  - `calculatePathProgress`: `percent = (completed + skipped) / total` (skips kept distinct from completions for impact honesty).
  - `LearningAgent`: deterministic `observe → decide → act → record` loop with `evidenceKey` deduplication. Priorities: failing latest quiz (1 fail → `retake_quiz`, 2 → `review_lesson`, ≥3 → `alternative_lesson` in another course sharing the same `conceptId` or `review_lesson`) → overdue `spaced_review` (`[1, 3, 7, 14, 30]` day intervals) → `proceed`.
  - `buildTodayAgenda` (uncommitted PRD-14): caps daily due reviews at 3, detects inactivity `>= 3` days, lightens return day, and emits `plan_decision` (`source: 'inactivity'`).
- **Personal Plans (**Verified**, `personal-plan.usecases.ts`, `study-plan.ts`):**
  - Deterministic packing (`buildPlanWeeks`, `buildPlanDays`, `buildPlanHours`) using `estimateLessonMinutes = ceil((durationSeconds / 60) * 1.5) + 5` and `STUDY_DAYS_PER_WEEK = 5`.
  - Event-sourced (`goal_set`, `plan_created`, `plan_deleted`); supports full version history, restore, delete, chat revision, and manual editing.
- **Impact Analytics (**Verified**, uncommitted PRD-16, `impact-metrics.ts`, `admin-impact.usecases.ts`):** Separates completed vs. diagnostic-skipped lessons, computes saved minutes, pre/post/satisfaction cohorts (`qalam`/`control`/`organic`), agent intervention improvement, and formula-injection-safe anonymized CSV export.
- **Coupling & Regression Risks Around Summaries (**Verified**):**
  1. `AskLessonUseCase` concatenates `[lesson.summary, lesson.notes, lesson.studyGuide].filter(Boolean).join('\n\n')` (`ask-lesson.usecase.ts:48`). Changing `studyGuide` to JSON/rich blocks without extracting plain text would inject raw JSON syntax into Ask Qalam prompts and break `hasAskMaterial` checks (`lessons/[lessonId]/page.tsx:80`).
  2. `EnrichPathUseCase` checks `needsText = !lesson.mediaUrl && (!lesson.notes || !lesson.studyGuide)` (`admin-path-enrichment.usecases.ts:32`).
  3. `AdminCoursePage` counts `pendingText` using the same predicate (`admin/paths/[pathId]/courses/[courseId]/page.tsx:37-39`).
  4. `Lesson` entity (`lesson.ts`), `local-snapshot.ts`, `SupabasePathRepository`, and `admin-study-guide.usecases.test.ts` all assume `studyGuide` is an optional `string`.
  5. `SearchLessonLibraryUseCase` searches `lesson.summary` (not `studyGuide`); quizzes, plans, and agent rules do **not** read `studyGuide` directly.

---

## 18. Existing Reusable UI and Visualization Components

All chart components under `apps/web/src/components/achievements/` are **100% hand-coded inline SVG** using CSS design-token variables (`var(--color-*)`) and React `useState` — **zero external charting libraries** (**Verified** by inspecting imports of all 10 files).

| Component | Path | Type / Capability | Reusability for Visual Learning |
| --- | --- | --- | --- |
| `MainProgressChart` | `components/achievements/main-progress-chart.tsx` | Hand-coded smooth Bezier line/area SVG chart with tooltips & period switcher | High pattern reference for line/area data charts (RTL/token aware) |
| `ActivityBarChart` | `components/achievements/activity-bar-chart.tsx` | Hand-coded SVG bar chart | Pattern reference for bar charts |
| `DonutChart` | `components/achievements/donut-chart.tsx` | Hand-coded SVG donut chart | Pattern reference for proportional charts |
| `RadarChart` | `components/achievements/radar-chart.tsx` | Hand-coded SVG spider/radar chart with centered tooltip | Pattern reference for skill/comparison profiles |
| `QuizTrendChart` | `components/achievements/quiz-trend-chart.tsx` | Hand-coded SVG quiz score trend chart | Pattern reference for score/threshold charts |
| `ActivityTimeline` | `components/achievements/activity-timeline.tsx` | Vertical timeline list (HTML + SVG icons) | Direct visual pattern for chronological lesson timelines |
| `StatCards`, `StrengthsWeaknesses`, `EnrolledPaths` | `components/achievements/` | KPI tiles, split strengths/weaknesses cards, progress cards | Good reference for comparison/summary cards |
| `ProgressBar`, `ProgressRing`, `StatTile`, `EmptyState`, `InkStroke`, `PageHeader`, `PathCard` | `components/ui.tsx` | Shared semantic display primitives | Directly reusable |
| `CoverArt`, `CoverBanner`, `LessonThumb` | `components/cover-art.tsx` | SVG generated covers + Cloudinary/YouTube optimized thumbnails | Directly reusable for contextual cover imagery |
| `QalamMark`, `QalamLogo`, `QalamLoader` | `components/brand.tsx` | Brand mark, logo, SMIL-animated pen loader | Reusable for branded PDFs and AI generation states |
| `LessonWorkspaceTabs`, `OpenWorkspaceTabLink` | `components/lesson-workspace-tabs.tsx` | Accessible RTL tab shell preserving hidden panel state | Host container for future visual blocks |
| `LessonPlayer`, `YouTubePlayer` | `components/lesson-player.tsx`, `youtube-player.tsx` | YouTube iframe (`start`/`end` only, no IFrame JS API yet) & HTML5 `<video>` (`#t=`) | Needs IFrame API (PRD-12) for timestamp jumping from visual blocks |
| `AskQalam` | `components/ask-qalam.tsx` | Single-turn grounded Q&A panel (`useActionState`) | Adjacent AI tab |
| `PrintButton` | `components/print-button.tsx` | Client raster PDF exporter (`html2canvas-pro` + `jspdf`) | Reusable only with careful `data-pdf-block` tagging; long-term needs vector/print PDF |
| `SectionTabs`, `BackLink`, `SaveButton`, `ConfirmSubmit`, `ApproveDialog`, `BackgroundJobs`, `ImportSourceCard` | `components/` | Navigation, admin workflow, upload & job UI primitives | Reusable for future admin visual-summary review UI |

---

## 19. External Services and Dependencies

All secrets are **referenced by environment variable name only** (from `.env.example` and source code). No values were read or printed.

| Service | Purpose | Required Env Keys (Names Only) | Fallback When Unconfigured |
| --- | --- | --- | --- |
| Supabase (Auth + Postgres) | Production persistence, auth, RLS | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL` | Dev-only in-memory + `.data/local-store.json` + cookie auth; production fails closed |
| Admin Allow-list | Admin dashboard authorization | `ADMIN_EMAILS` | Default-deny (no one enters `/admin`) |
| Groq (OpenAI-compatible) | Primary fast free-tier LLM (JSON only) | `GROQ_API_KEY`, `GROQ_MODEL` | Skipped in chain |
| Google Gemini API | Fallback LLM + **only** provider for `describeVideo` | `GEMINI_API_KEY`, `GEMINI_MODEL` | Skipped in chain |
| OpenRouter | Last-resort free-tier LLM router | `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Skipped in chain |
| Anthropic Claude API | Paid LLM option (`@anthropic-ai/sdk`) | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Skipped unless selected/only key |
| LLM Override | Force provider selection | `LLM_PROVIDER` | Auto-chain (`free` or `anthropic`) |
| YouTube Data API v3 | Playlist & single-video metadata (titles, duration, channel) | `YOUTUBE_API_KEY` | Import throws clear error |
| YouTube Transcripts (Unofficial) | Captions via `youtube-transcript-plus` | None | Falls back to Gemini `describeVideo` or manual notes |
| Cloudinary | Direct signed uploads for lesson videos & covers | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Upload UI hidden (`503` ticket) |
| Resend | Proactive email reminders & weekly digest (PRD-14) | `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | `FakeNotifier` (no real email sent) |
| Vercel Cron | Daily invocation of `/api/cron/reminders` | `CRON_SECRET` | Endpoint rejects with `401` |
| Local Snapshot Override | Custom JSON store path (dev) | `QALAM_LOCAL_STORE` | `.data/local-store.json` |

---

## 20. Current Limitations and Verified Bugs

| # | Severity | Issue | Evidence | Confidence |
| --- | --- | --- | --- | --- |
| 1 | **High (Security)** | **Unpublished content & private `lessons.notes` readable via Supabase anon key:** `learning_paths`, `courses`, `modules`, and `lessons` all declare `FOR SELECT USING (true)`. Filtering drafts and hiding `notes` rely strictly on Next.js server code. | `migrations/001_initial_schema.sql:135-146`, `005_concept_course_hierarchy.sql:39`, `009_publish_flags.sql` | **Verified** |
| 2 | **High (Quality / Policy)** | **Review & publish flag inconsistency on notes/study-guide edits:** `GenerateStudyGuideUseCase`, `SetStudyGuideUseCase`, and `DraftLessonNotesUseCase` set `reviewedByHuman: false` **without** setting `isPublished: false` or calling `unpublishLessonTree`. UI copy at `admin/paths/[pathId]/lessons/[lessonId]/page.tsx:109` falsely states summary edits unpublish the lesson. | `admin-study-guide.usecases.ts:101,151`, `admin-quiz.usecases.ts:169` vs. `admin-lessons.usecases.ts:124-126` | **Verified** |
| 3 | **Medium (Quality / Cost)** | **Student-triggered AI `study_guide` bypasses human review & rate limits:** Any authenticated user can trigger `SummarizeLessonUseCase`, writing AI output globally to `lessons.study_guide` via `service_role` while leaving `reviewedByHuman: true` intact and with no concurrency lock or per-user rate limit. | `admin-study-guide.usecases.ts:120-137`, `apps/web/src/composition/admin.ts:154-156`, `lessons/[lessonId]/actions.ts:72-85` | **Verified** |
| 4 | **Medium (Bug)** | **`updateQuestionAction` corrupts `correctIndex` when clearing an earlier choice:** Unlike `addQuestionAction` (which remaps `correctIndex`), `updateQuestionAction` strips empty choices without adjusting `correctIndex`. | `apps/web/src/app/admin/actions.ts:608-619` vs. `:579-586` | **Verified** |
| 5 | **Medium (Reliability)** | **Admin lesson edit page lacks `maxDuration`:** `draftNotesAction` (up to `120s` Gemini video timeout) and `generateQuestionsAction` run synchronously without `export const maxDuration`. | `apps/web/src/app/admin/paths/[pathId]/lessons/[lessonId]/page.tsx` (absent vs. `courses/[courseId]/page.tsx:18`) | **Verified** |
| 6 | **Medium (Data Integrity)** | **Moving a course to another concept doesn't update `quiz_questions.concept_id`:** Mentioned in `IMPLEMENTATION_LOG.md:957`; confirmed `UpdateCourseUseCase` / `SupabasePathRepository.save` do not rewrite existing quiz question `concept_id`. | `supabase-path.repository.ts:178-218` (**Strong inference** — `admin-paths.usecases.ts` not read line-by-line) | **Strong inference** |
| 7 | **Medium (Reliability)** | **`SupabasePathRepository.save` is non-transactional:** Runs sequential upserts across 4 tables plus `removeOrphans` deletes; partial failure leaves mismatched hierarchy state. | `supabase-path.repository.ts:178-252` | **Verified** |
| 8 | **Medium (Summary Gap)** | **Uploaded Cloudinary videos skipped by `EnrichPathUseCase` even when manual `notes` exist:** `needsText` checks `!lesson.mediaUrl`, blocking automatic study-guide and quiz generation that only require `lesson.notes`. | `admin-path-enrichment.usecases.ts:32`, `admin/paths/[pathId]/courses/[courseId]/page.tsx:39` | **Verified** |
| 9 | **Low (Dead Wiring)** | **`generateStudyGuideAction` is defined and wired but unreachable in UI:** No form in `admin/paths/[pathId]/lessons/[lessonId]/page.tsx` renders a "Generate study guide" button. | `apps/web/src/app/admin/actions.ts:556`, grep across repo | **Verified** |
| 10 | **Low (Fragility)** | **Fallback & timeout flaws:** (a) `FallbackLlmClient.isGeminiExhausted` matches Arabic error substring `'ضغط مؤقت على الخدمة'`. (b) `Promise.race` timeouts in `llm.ts` and `youtube-transcript-source.ts` do not abort underlying HTTP calls. | `fallback-llm-client.ts:47-49`, `apps/web/src/composition/llm.ts:68-94`, `youtube-transcript-source.ts:41-47` | **Verified** |
| 11 | **Low (UX / Copy / Cleanup)** | (a) Dev banner in `admin/layout.tsx:44` says changes are lost on restart, contradicting `FileSnapshotStore` persistence for paths/concepts/questions/events. (b) `.env.example:31` omits `openrouter` for `LLM_PROVIDER`. (c) Duplicate `if (publishedCourses.length === 0) return null;` and `if (publishedModules.length === 0) return null;` lines. (d) No `summary_viewed` analytics event in `LEARNING_EVENT_TYPES`. | `admin/layout.tsx:44`, `.env.example:31`, `learning-path.ts:295-296`, `course.ts:199-200`, `learning-event.ts:7-21` | **Verified** |
| 12 | **Low (Scale)** | **Full-table scans in JS:** `SupabaseTranscriptStore.existing`, `SupabaseBackgroundJobRepository.findById/findRecent`, `SupabaseConceptRepository.findById/findByPath`, and `SupabaseAdminAnalyticsRepository.listAllEvents` pull entire tables and filter/sort in memory. Also `SupabasePathRepository.findAll` has no pagination. | `supabase-transcript.store.ts:25-31`, `supabase-background-job.repository.ts:55-68`, `supabase-concept.repository.ts:61-77`, `admin-analytics.repository.ts:69-82` | **Verified** |
| 13 | **Low (Feature Limit)** | **Large playlists (`> 50` videos) import empty lesson summaries**; `transcriptTextForRange` strips timestamps and hard-truncates at `80_000` chars; `PrintButton` exports non-selectable raster JPEG PDFs; `PrintButton` dialog lacks Escape/focus trap. | `admin-playlist-import.usecases.ts:218`, `transcript.ts:21-32`, `print-button.tsx:31-121` | **Verified** |

---

## 21. Technical Debt and Architectural Constraints

1. **In-Process Background Jobs (`after()`):** Bound to serverless `maxDuration = 300s` (`JOB_LIMIT_MS = 270_000`), requiring manual re-clicks to finish large courses and packing progress inside `background_jobs.message` (`@@progress:`).
2. **Minimal Structural `SupabaseDataClient`:** Prevents using `.in()`, `.order()`, `.limit()`, RPC/transactions, or PostgREST column projections (which could otherwise prevent querying `lessons.notes` on learner paths).
3. **Plain-Text Prompt Dogma:** Every AI prompt forbids Markdown, LaTeX, and `$` — appropriate for the current plain-text renderer, but a direct blocker for formulas, structured tables, diagrams, and code blocks.
4. **Unchecked Schema Validation Without Library:** All LLM JSON outputs use hand-written validators in `packages/application` (keeping zero external deps), which increases boilerplate and risk as visual block schemas grow polymorphic.
5. **Single-Weight Display Font as Body Font:** `KOMission-Black.otf` mapped to `weight: '100 900'` for both `--font-sans` and `--font-display` risks poor readability for dense technical summaries, tables, and formulas.
6. **Outdated Internal Docs:** `CLAUDE.md` describes Phase 0–1 status and migrations `001`/`002`, lagging far behind migrations `001`–`012` and PRD-01–16 progress. `services/*/README.md` phase tags contradict `CLAUDE.md`.
7. **Legacy Tables & Missing Repositories:** `public.learners` and `public.learner_concept_states` exist without Supabase repository adapters; `modules.path_id` remains nullable legacy baggage.
8. **No YouTube IFrame JS API Yet:** `YouTubePlayer` renders a static `<iframe src=...>` (`start`/`end` query params), so summaries/timestamps cannot seek the active player without reloading it (PRD-12 pending).
9. **No Automated Visual / E2E Tests:** `tests/` contains only `.gitkeep`. `vitest.config.ts` runs in `environment: 'node'` only.
10. **Uncertain Multi-Provider JSON Fidelity:** Free-tier providers (Groq `llama-3.3-70b-versatile`, Gemini Flash, OpenRouter free router) receive JSON schemas only as prompt text (`response_format: json_object` / `responseMimeType: application/json`), not strict grammar-constrained outputs — raising failure rates for complex nested visual block JSON.

---

## 22. Visual Learning Integration Opportunities

> All candidate libraries/technologies listed below are **Recommendations — NOT existing project dependencies**.

| Opportunity | Current Integration Point | Likely Data Contract Needed | Rendering Location | Dependencies / Constraints | Risks & Unknowns |
| --- | --- | --- | --- | --- | --- |
| **1. Structured Summary Blocks** | `study-guide.ts` (`StudyGuideSection`), `lessons.study_guide`, `admin-study-guide.usecases.ts` | Versioned discriminated union (`{ schemaVersion, blocks: SummaryBlock[] }`) stored in new `study_guide_blocks JSONB` or `lesson_summaries` table + derived plain-text fallback for Ask Qalam | `lessons/[lessonId]/page.tsx` (`summaryPanel`) & `/summary/page.tsx` | Needs backwards compatibility with existing `study_guide TEXT`, admin editor UI, and Domain validator | Free-tier LLMs may drop required fields on large nested schemas; requires per-block fallback rendering |
| **2. Flowcharts & Process Diagrams** | None (only `stroke-list` CSS & `InkStroke` SVG) | `{ type: 'diagram', format: 'mermaid' \| 'steps', caption, source \| nodes/edges, timestampSeconds? }` | New client `DiagramBlock` component inside `SummaryBlockRenderer` | **Candidate options (Recommendation):** Mermaid (lazy-loaded client SVG), or structured JSON → custom RTL-aware SVG renderer | Mermaid RTL Arabic text measurement bugs & `html2canvas-pro` SVG capture quirks; XSS risk if raw HTML/SVG labels allowed (must use strict security config!) |
| **3. Mind Maps & Concept Maps** | `/concepts` (`GetConceptMapUseCase`, `concept_prerequisites` DAG) & per-lesson summaries | `{ type: 'concept_map', rootLabel, nodes: [{ id, label, parentId, description? }] }` (lesson-level) or reuse `concepts` DAG (path-level) | Lesson summary tab + `/concepts` page | **Candidate options (Recommendation):** custom deterministic tree SVG, Markmap, or React Flow (interactive) | Large maps break mobile width and A4 PDF slicing; RTL layout ordering matters |
| **4. Comparison Tables** | None (`study-guide.ts` strips/rejects Markdown tables) | `{ type: 'comparison_table', title, headers: string[], rows: string[][], highlightColumn? }` | Server-rendered semantic `<table>` with `overflow-x-auto` wrapper & RTL border/alignment tokens | Zero external dependency needed (pure HTML + Tailwind M3 tokens) | Wide tables overflow `40%` lesson side-panel (`lg:grid-cols-[3fr_2fr]`) and clip in JPEG PDF |
| **5. Timelines** | `ActivityTimeline` visual pattern (`components/achievements/activity-timeline.tsx`); `.stroke-list` CSS (`globals.css:542`) | `{ type: 'timeline', title, items: [{ label, timecode?, description }] }` | Server/client component reusing `.stroke-list` & timestamp click hook (once PRD-12 lands) | Requires preserving timestamps in `transcriptTextForRange` (`transcript.ts:21-32`) for accurate video-synced timelines | Currently timestamps are discarded before LLM sees transcript |
| **6. Charts & Data Visualizations** | Existing hand-coded SVG charts in `components/achievements/*` | `{ type: 'chart', kind: 'bar' \| 'line' \| 'pie', title, unit?, series: [{ label, value }] }` | New reusable `DataChartBlock` extending existing token-driven SVG pattern (**Recommendation:** or Recharts/Chart.js if complex charts needed) | **Constraint:** Only generate quantitative charts when source notes/transcript contain verified numeric data — never invent numbers! | Hallucinated chart values violate Qalam's strict grounding rule |
| **7. Mathematical Notation** | Explicitly banned in all prompts (`admin-study-guide.usecases.ts:26`, `admin-quiz.usecases.ts:46`, etc.) | `{ type: 'math', display: boolean, latex: string, plainFallback: string }` or inline segments | Client/server math renderer (**Candidate options, Recommendation:** KaTeX — fast, SSR-capable, self-hosted fonts — or MathJax) | Must relax prompt ban cleanly inside structured blocks while keeping `plainFallback` for Ask Qalam/accessibility; LTR isolation (`dir="ltr"`) inside RTL prose | BiDi rendering glitches with mixed Arabic/math; KaTeX webfonts must work offline inside `html2canvas-pro` PDF export |
| **8. Scientific / Technical Illustrations** | `CoverArt` inline SVG (`components/cover-art.tsx`) | `{ type: 'illustration', kind: 'svg_safe' \| 'asset_ref', caption, alt, assetUrl? }` | Sandboxed `<img>` (preferred) or curated validated primitives | **Never** render raw LLM-generated SVG via `dangerouslySetInnerHTML` (XSS risk); prefer vetted structured schematics or stored raster/SVG assets | Asset hosting/copyright, Cloudinary quota, alt-text quality |
| **9. Contextual Images** | Cloudinary signed upload (`cloudinary-upload-signer.ts`) + `coverImageSrc` + `youtubeThumbnailSrc` | `{ type: 'image', url, alt, caption, credit, sourceUrl?, timestampSeconds? }` | `<img>` inside `<figure>` with mandatory `alt` and attribution | Restrict URLs to approved origins (e.g., Cloudinary HTTPS, `i.ytimg.com`) mirroring `normalizeCoverUrl` | Copyright/licensing of external images; YouTube frame-grabbing conflicts with Qalam's no-copy policy unless referencing official thumbnails or owner uploads |
| **10. Worked Examples & Knowledge Checks** | `QuizQuestion` entity + `quizPanel` (`lessons/[lessonId]/page.tsx`) | Worked example: `{ type: 'worked_example', title, problem, steps: [{ label, content }], takeaway }`. Knowledge check: `{ type: 'knowledge_check', questionRefId \| inlineDraft }` | Inside `SummaryBlockRenderer`; interactive check submits without affecting official quiz pass gate unless explicitly linked | Must preserve **human-approval rule** for any scored/official question; distinguish formative non-graded checks from `quiz_questions` | Coupling formative inline checks with `attempt_submitted` events would distort `LearningAgent` failure streaks and `impact-metrics.ts` |

---

## 23. Recommended Future Architecture

> **Status: Recommendation — proposed future direction, NOT current behavior.**

1. **Dual-Representation Summary Storage (New Table `lesson_summaries`):**
   - Introduce a dedicated table (instead of overloading `lessons.study_guide TEXT`) with: `id`, `lesson_id`, `version`, `status ('draft' | 'approved')`, `origin ('ai' | 'manual')`, `schema_version`, `blocks JSONB`, `plain_text TEXT` (auto-derived for search, Ask Qalam, and screen readers), `source_notes_hash`, `model_info`, `created_at`, `approved_at`.
   - Maintain backward compatibility by keeping `lessons.study_guide` as a read fallback during migration.
2. **Enforce Strict Human Review & Publishing Symmetry:**
   - Mirror `quiz_questions`: AI-generated visual summaries land as `status = 'draft'`; learners see only `approved` versions (or explicitly labeled fallback text if owner opts in).
   - Remove unthrottled student-triggered `service_role` mutations, or gate them behind explicit rate limits + a separate `ai_draft` column that never clears/masquerades as `reviewedByHuman: true`.
   - Fix `DraftLessonNotesUseCase`, `GenerateStudyGuideUseCase`, and `SetStudyGuideUseCase` to follow the exact same `isPublished` / `unpublishLessonTree` contract as `UpdateLessonUseCase`.
3. **Database-Side Security Hardening:**
   - Tighten RLS on `learning_paths`, `courses`, `modules`, and `lessons` so anon clients see only `is_published = true` trees and never read `lessons.notes` (move `notes` into a service-role-only `lesson_internal_notes` table or restrict column exposure via a public SQL view).
4. **Pure Domain Block Schema & Renderer Registry:**
   - Define a versioned `SummaryBlock` union and pure validator/extractor (`toPlainText(blocks)`) inside `packages/domain`.
   - Split rendering into modular, fail-safe per-block React components (`BlockRenderer`) where an unknown or malformed block degrades gracefully to `plainFallback` text without crashing the lesson page.
   - Keep visual generation **strictly grounded**: separate factual extraction (from timestamp-preserving transcript/notes) from visual layout planning, and validate numbers/references against source notes before persisting.
5. **Timestamp-Preserving Transcript Pipeline:**
   - Add a `transcriptWithTimestampsForRange()` helper alongside `transcriptTextForRange()` (chunking long videos cleanly with overlap) so timelines and summary blocks can cite `[startSeconds, endSeconds]` and link directly into the PRD-12 YouTube IFrame API player.
6. **Vector / Print-First PDF Generation:**
   - Transition away from JPEG canvas slicing (`html2canvas-pro`) toward native browser `@media print` CSS or a dedicated server-side printable HTML/PDF renderer (ensuring selectable Arabic text, crisp SVG diagrams, proper CSS `break-inside: avoid`, and accessible links).
7. **Durable Background Jobs & Transactional Saves:**
   - Move multi-lesson enrichment off `after()` into a resumable job runner if course sizes grow, add `AbortController` propagation to LLM timeouts, and expose Postgres RPC/transaction helpers for multi-table path saves.
8. **Typography Upgrade for Reading:**
   - Reserve `KOMission-Black.otf` for display headings/branding and use `IBM Plex Sans Arabic` / `Tajawal` (400/500/700) for `--font-sans` body copy, tables, and dense study guides.

---

## 24. Implementation Risks and Regression-Sensitive Areas

- **`AskLessonUseCase` Context Contract (`ask-lesson.usecase.ts:48`):** Switching `studyGuide` format without populating plain text will degrade grounded Q&A and break `hasAskMaterial` checks.
- **Course Enrichment & Admin Counters (`admin-path-enrichment.usecases.ts:32`, `courses/[courseId]/page.tsx:39`):** Changing completion predicates could trigger unexpected mass LLM regeneration across existing courses.
- **Learning Events & Impact Analytics (`path-progress.ts`, `learning-agent-rules.ts`, `impact-metrics.ts`):** Do **not** emit `attempt_submitted` or `lesson_completed` from formative summary knowledge checks unless intentionally modeled with a new `kind` — otherwise `LearningAgent` failure counters, spaced review intervals, and PRD-16 impact metrics will be corrupted.
- **Hierarchical Publishing & `PublishedPathRepository` (`learning-path.ts:288-307`, `published-path.repository.ts`):** Any new summary table must respect the same published-only boundary (plus `draft`/`approved` gating) so unpublished visual blocks never leak to students.
- **Free-Tier LLM Schema Compliance:** Complex polymorphic block arrays substantially increase malformed JSON probability under Groq `json_object` and Gemini free-tier `systemInstruction` schemas; multi-step generation (outline → individual validated blocks) is much safer than one giant JSON call.
- **PDF Capture Regressions (`print-button.tsx`):** Dynamic SVG diagrams, webfont math (`KaTeX`), dark-mode tokens, and lazy-loaded components can render blank or clipped in `html2canvas-pro`. Always test PDF exports explicitly with `data-theme="light"`.
- **XSS Surface:** Any diagram/math/HTML/SVG block library introduced later breaks the current "zero raw HTML" guarantee and must be sanitized strictly (avoid `dangerouslySetInnerHTML` for untrusted LLM output).
- **Split Workspace Width (`lessons/[lessonId]/page.tsx:266`):** The summary tab occupies `40%` of the desktop container (`~440–480px`); wide flowcharts, mind maps, and multi-column tables need horizontal scroll containers and optional expand-to-modal/full-width view.

---

## 25. Unknowns and Items Requiring Human Confirmation

1. **Live Supabase Schema State (**Unknown**):** Which migrations among `001`–`012` have actually been applied in the live Supabase database (especially `008_video_transcripts`, `009_publish_flags`, `010_fix_path_delete_cascade`, `011_reminder_preferences`, `012_study_cohorts`)?
2. **Production Environment & Active Providers (**Unknown**):** Which LLM keys (`GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `ANTHROPIC_API_KEY`), `LLM_PROVIDER`, `YOUTUBE_API_KEY`, Cloudinary, and Resend variables are configured in production / `apps/web/.env.local`? (Contents of `.env.local` were intentionally not inspected.)
3. **Live Model ID Validity (**Unknown**):** Are default model IDs `claude-opus-5-5`, `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.1-flash-lite`, `llama-3.3-70b-versatile`, and `openrouter/free` currently accepted on the owner's API accounts?
4. **Live YouTube Transcript Behavior (**Unknown**):** Does `fetchTranscript` succeed from the owner's Vercel deployment region or only via `npm run fetch-transcripts` locally? (Note: `.fetch-transcripts.log` exists on disk, not analyzed for personal/operational assumptions.)
5. **Product Policy Decisions Required Before Implementation:**
   - Should students still be allowed to trigger on-demand AI study-guide generation (`SummarizeLessonUseCase`), or should all summaries be admin-generated and human-approved drafts?
   - Should editing/generating notes or study guides unpublish the lesson (`isPublished: false`) as well as clear `reviewedByHuman`?
   - Is Vercel's `maxDuration = 300` actually supported on the deployed Vercel plan (comment in `lessons/[lessonId]/page.tsx:24` notes downgrading to `60` if rejected)?
   - Should `KOMission-Black.otf` remain `--font-sans` for body prose? (Its exact Arabic glyph coverage was not inspected.)
   - Should the planned C++ `services/` remain on the roadmap, and in which languages must `services/evaluator` run?
6. **Current Build / Lint / Test Pass Status (**Unknown — Not Verified in This Audit**):** Because this audit was strictly read-only, `tsc --build`, `eslint`, `vitest`, and `next build` were not executed.

---

## 26. Evidence Index: Files, Symbols, and Relevant Locations

| Area | File Path (Repo-Relative) | Key Symbols / Lines |
| --- | --- | --- |
| Workspace & Scripts | `package.json` | workspaces (`:6-9`), scripts (`:10-20`), node engine (`:22`) |
| Web Manifest | `apps/web/package.json` | direct deps: `next`, `react`, `@supabase/ssr`, `html2canvas-pro`, `jspdf` (`:13-22`) |
| Infra Manifest | `packages/infrastructure/package.json` | `@anthropic-ai/sdk`, `@supabase/supabase-js`, `youtube-transcript-plus` (`:21-27`) |
| Clean Arch Enforcement | `eslint.config.mjs` | `no-restricted-imports` for `domain` & `application` (`:38-110`) |
| CI & Hosting | `.github/workflows/ci.yml`, `apps/web/vercel.json`, `apps/web/next.config.mjs` | CI steps; cron `0 7 * * *` to `/api/cron/reminders` |
| Env Template | `.env.example` | all env key names (`:1-49`) — note `openrouter` missing in `:31` comment |
| Root Layout & Fonts | `apps/web/src/app/layout.tsx` | `komission`, `plexArabic`, `tajawal`, `inter`, `dir="rtl"`, `dangerouslySetInnerHTML` (`:20-79`) |
| Design Tokens & CSS | `apps/web/src/app/globals.css` | `@theme`, dark mode, `.stroke-list`, `.paper`, `--font-sans` (`:17-170`, `:542-575`) |
| Middleware & Auth | `apps/web/src/middleware.ts`, `apps/web/src/composition/auth.ts`, `packages/infrastructure/src/auth/supabase-auth.ts`, `dev-cookie-auth.ts` | `middleware`, `getAuth`, `SupabaseAuth`, `DevCookieAuth` |
| Composition Roots | `apps/web/src/composition/container.ts`, `admin.ts`, `llm.ts`, `service-client.ts` | `getContainer`, `getReminderRunner`, `getAdminContainer`, `getLessonSummarizer`, `getLlmClient`, `getServiceClient` |
| Domain Entities | `packages/domain/src/entities/learning-path.ts`, `course.ts`, `module.ts`, `lesson.ts`, `concept.ts`, `quiz-question.ts` | `LearningPath`, `Course`, `Module`, `Lesson`, `toPublishedView`, `publish*Tree`, `unpublish*Tree`, `studyGuide`, `notes`, `mediaUrl`, `youtubeVideoId` |
| Study Guide Model | `packages/domain/src/services/study-guide.ts` | `StudyGuideSection`, `formatStudyGuide` (`:16-27`), `parseStudyGuide` (`:30-54`) |
| Transcript Value Obj | `packages/domain/src/value-objects/transcript.ts` | `TranscriptSegment`, `MAX_TRANSCRIPT_CHARS = 80_000`, `transcriptTextForRange` (`:13-32`) |
| YouTube / Cloudinary VO | `packages/domain/src/value-objects/youtube.ts`, `cloudinary-media.ts`, `video-segment.ts` | `parseYouTubeVideoId`, `parseYouTubePlaylistId`, `parseCloudinaryVideoUrl`, `normalizeCoverUrl`, `VideoSegment` |
| Events & Policies | `packages/domain/src/value-objects/learning-event.ts`, `services/admin-policy.ts`, `services/path-progress.ts`, `services/learning-agent-rules.ts`, `services/quiz-grading.ts`, `services/diagnostic.ts`, `services/study-plan.ts` | `LEARNING_EVENT_TYPES`, `AdminPolicy`, `calculatePathProgress`, `QUIZ_PASS_PERCENT = 70`, `decideNextStep`, `listDueReviews`, `gradeQuiz`, `planDiagnosticSkips`, `buildPlanWeeks` |
| Admin Use Cases | `packages/application/src/use-cases/admin/admin-study-guide.usecases.ts`, `admin-quiz.usecases.ts`, `admin-lessons.usecases.ts`, `admin-publish.usecases.ts`, `admin-path-enrichment.usecases.ts`, `admin-playlist-import.usecases.ts`, `admin-videos-import.usecases.ts`, `admin-title-translation.usecases.ts`, `admin-transcripts.usecases.ts`, `admin-background-jobs.usecases.ts`, `admin-deps.ts` | `GenerateStudyGuideUseCase`, `SummarizeLessonUseCase`, `SetStudyGuideUseCase`, `DraftLessonNotesUseCase`, `GenerateQuestionsUseCase`, `EnrichPathUseCase`, `ImportPlaylistUseCase`, `ImportVideosUseCase`, `transcriptForLesson`, `requireAdmin`, `persistLesson` |
| Learner Use Cases | `packages/application/src/use-cases/ask-lesson.usecase.ts`, `personal-plan.usecases.ts`, `learner-quiz.usecases.ts`, `diagnostic.usecases.ts`, `catalog.usecases.ts`, `fetch-transcripts.usecases.ts` | `AskLessonUseCase`, `StartOnboardingUseCase`, `BuildPersonalPlanUseCase`, `RevisePersonalPlanUseCase`, `GetPersonalPlanUseCase`, `SubmitQuizUseCase`, `CompleteLessonUseCase`, `FetchTranscriptsUseCase` |
| Agent Loop | `packages/application/src/agent/learning-agent.ts`, `decision-explanation.ts` | `LearningAgent`, `DECISION_EXPLANATION_SCHEMA` |
| LLM Adapters | `packages/infrastructure/src/llm/anthropic-llm-client.ts`, `gemini-llm-client.ts`, `openai-compatible-llm-client.ts`, `fallback-llm-client.ts` | `AnthropicLlmClient`, `GeminiLlmClient`, `OpenAiCompatibleLlmClient`, `FallbackLlmClient`, `isGeminiExhausted` |
| YouTube & Transcripts | `packages/infrastructure/src/youtube/youtube-playlist-catalog.ts`, `youtube-transcript-source.ts`, `persistence/supabase-transcript.store.ts` | `YouTubePlaylistCatalog`, `YoutubeTranscriptSource`, `SupabaseTranscriptStore` |
| Persistence & RLS | `packages/infrastructure/src/persistence/migrations/001`–`012*.sql`, `supabase-path.repository.ts`, `published-path.repository.ts`, `supabase-concept.repository.ts`, `supabase-question.repository.ts`, `supabase-background-job.repository.ts`, `local-snapshot.ts` | `SupabasePathRepository`, `PublishedPathRepository`, `FileSnapshotStore`, RLS policies |
| Admin Web Routes | `apps/web/src/app/admin/actions.ts`, `layout.tsx`, `paths/[pathId]/page.tsx`, `courses/[courseId]/page.tsx`, `lessons/[lessonId]/page.tsx`, `api/admin/*/route.ts`, `api/cron/reminders/route.ts` | `runInBackground`, `enrichAndSummarize`, `importPlaylistAction`, `generateStudyGuideAction` (unwired), `updateQuestionAction` |
| Student Web Routes | `apps/web/src/app/paths/[pathId]/lessons/[lessonId]/page.tsx`, `actions.ts`, `ask-action.ts`, `summary/page.tsx`, `quiz/page.tsx`, `paths/[pathId]/page.tsx`, `concepts/[conceptId]/page.tsx` | `LessonPage`, `LessonSummaryPage`, `summarizeLessonAction`, `QuizResultPage` |
| Rendering & Charts | `apps/web/src/components/lesson-workspace-tabs.tsx`, `print-button.tsx`, `ask-qalam.tsx`, `lesson-player.tsx`, `youtube-player.tsx`, `cover-art.tsx`, `ui.tsx`, `brand.tsx`, `background-jobs.tsx`, `achievements/*.tsx` | `LessonWorkspaceTabs`, `PrintButton`, `AskQalam`, `YouTubePlayer`, `CoverArt`, `MainProgressChart`, `RadarChart` |
| CLI Scripts | `scripts/fetch-transcripts.mjs`, `scripts/draft-content.mjs`, `scripts/seed-supabase.mjs` | Local transcript fetch, local Gemini drafting, Supabase seeding |

---

## Audit Integrity Statement

- **Report File Created:** `docs/architecture/QALAM_ARCHITECTURE_AUDIT.md` (repo-relative).
- **Pre-existing Report Found:** No (`docs/architecture/` did not exist before writing this report).
- **Read-Only Compliance Confirmation:**
  - Zero application source files, tests, styles, or configuration files were edited, created, deleted, renamed, moved, or formatted.
  - Zero dependencies or lockfiles were installed, upgraded, or modified.
  - Zero database migrations, seeders, schema changes, or queries were executed.
  - Zero environment files (`.env.local`), secrets, account settings, or deployment settings were read or modified; no secret values, API keys, tokens, or personal emails appear in this report.
  - Zero mutating commands or scripts were run. Only read-only filesystem/git/Node-version inspection commands and file reads were performed.
  - Note: Outside the application code, the `qalam-architecture-auditor` skill package was installed into `.agents/skills/qalam-architecture-auditor/` as explicitly requested by the user prior to running this audit.
- **Verification Limitations:**
  - Tests, linter, type-check, and Next.js build were intentionally **not** executed during this audit to preserve strict read-only state; `IMPLEMENTATION_LOG.md` figures are cited only as documented claims.
  - Live Supabase schema state, live API model availability, live YouTube transcript behavior, and `KOMission-Black.otf` Arabic glyph coverage could not be verified statically and are marked **Unknown**.
  - A small number of peripheral pages (e.g., `/about`, `/start`, `/profile`, `/plan`, `/practice`, `/review`, `/library`, `admin/concepts`, `admin/impact`) were inventoried via route listing and use-case inspection rather than read line-by-line, as they do not participate in summary generation.
