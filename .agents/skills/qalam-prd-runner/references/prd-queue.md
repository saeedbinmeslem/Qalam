# Qalam PRD Execution Queue

Last audited: **2026-12-28** (all **16 of 16 PRDs** implemented and verified locally through Step 46; live infra checks listed below).

> Always re-verify against `docs/IMPLEMENTATION_LOG.md` and actual files before making further changes.

---

## Remaining PRDs

**None — all 16 PRDs in `docs/prds/` are implemented and passing `tsc`, `eslint`, and `vitest` (74 files / 425 tests), plus C++20 evaluator unit tests via `g++`.**

### Pending Manual / Live Infrastructure Setup
- Apply SQL migrations on live Supabase (in order):
  - `010_fix_path_delete_cascade.sql` (Step 39)
  - `011_reminder_preferences.sql` (`PRD-14`)
  - `012_study_cohorts.sql` (`PRD-16`)
  - `013_exercises.sql` (`PRD-15`)
- Configure production secrets for live email reminders (`PRD-14`): `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `CRON_SECRET`.
- Deploy `services/evaluator` via Docker (`gcc:14` + `python:3.12-slim`) and configure `EVALUATOR_URL` + `EVALUATOR_TOKEN` (`PRD-15`), then test live sandbox isolation (TLE, OOM, fork bomb).
- Perform live browser QA (desktop 1280px & mobile 390px, light & dark modes) with Supabase Auth, real LLM provider, and YouTube IFrame API.
- Non-PRD follow-up note (from Step 39): `UpdateCourseUseCase` does not update `quiz_questions.concept_id` when moving a course to a different concept.

---

## Verified Completed PRDs (16 of 16)

| PRD | Title | Commit / Step |
|---|---|---|
| `01` | Hierarchical publishing (Cascade Up + Down, no siblings) | `d93e02f` / Step 29 |
| `02` | Hide empty published containers via `toPublishedView()` | `d93e02f` / Step 30 |
| `03` | Unify admin approval UX, counters & `reviewedByHuman` | `d93e02f` / Step 31 |
| `04` | `PublishedPathRepository` guard for learner container | `d93e02f` / Step 32 |
| `05` | Unify `QUIZ_PASS_PERCENT` (70%) across domain & UI | `334e58c` / Step 33 |
| `06` | Link lesson completion to mastery & show agent CTA on `/quiz` | `334e58c` / Step 34 |
| `07` | Persist quiz & diagnostic attempts server-side (`?attempt=`) | `334e58c` / Step 35 |
| `08` | Navigation simplification (4 hubs), Today view, `/` → `/start` | Step 41 |
| `09` | Split lesson learning workspace with accessible tabs | `a90f618` / Step 37 |
| `10` | Step-by-step diagnostic, "don't know", and time saved | `a90f618` / Step 38 |
| `11` | Fix outdated "no password" auth copy in `/dashboard` & `/about` | `334e58c` / Step 36 |
| `12` | YouTube IFrame Player API, account-synced resume position, timestamps, "اسأل عن هذه اللحظة" | Step 44 |
| `13` | Conversational `AskQalam` + quick chips + quiz error context + `questionText` telemetry | Step 45 |
| `14` | Proactive Today agenda (`spaced_review` + inactivity detection) + Resend reminders | Step 42 |
| `15` | Practice evaluator MVP (`services/evaluator` C++20 for Python & C++ + Docker + Monaco UI) | Step 46 |
| `16` | `/admin/impact` cohort metrics + anonymized CSV export | Step 43 |

### Additional Completed Fixes (Non-PRD)
- `56fed52` (Step 39): Fixed learning path deletion FK violation and added `010_fix_path_delete_cascade.sql`.
