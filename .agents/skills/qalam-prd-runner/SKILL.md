---
name: qalam-prd-runner
description: >-
  Automatically selects and executes Qalam's next remaining PRD from docs/prds/
  in dependency and high-product-value order, verifying completion against
  IMPLEMENTATION_LOG.md, git history, and actual code. Use when the user asks
  to continue the remaining PRDs, run the next PRD, work through the Qalam
  backlog, or keep implementing PRDs in order without naming a specific file.
---

# Qalam PRD Runner

Executes Qalam's remaining PRDs (`docs/prds/`) in strict dependency and product-value order so the user does not have to pick the next PRD manually each turn.

## Core Rules

1. **Always verify live status before picking a PRD.** Do not trust stale counts or memory. Cross-check:
   - [prd-queue.md](./references/prd-queue.md)
   - `docs/IMPLEMENTATION_LOG.md` (latest steps)
   - `git log -n 20 --oneline`
   - Actual source files referenced by the candidate PRD (to make sure it is not already implemented or partially implemented).
2. **Execute one PRD per invocation** unless the user explicitly asks to run multiple or all unblocked PRDs.
3. **Never silently assume pending owner decisions.** If the selected PRD has an unresolved decision listed in [prd-queue.md](./references/prd-queue.md) or inside the PRD itself, ask the owner concisely (with the recommended default) before writing code.
   - If the user says to continue autonomously with recommended defaults, only apply low-risk reversible defaults (`PRD-12`, `PRD-13`); still confirm `PRD-15` language choice (`Python` vs `C++` vs both) before implementing the evaluator.
4. **Follow repository conventions strictly:**
   - Read `CLAUDE.md` before coding.
   - Respect Clean Architecture (`Presentation → Application → Domain`; `Infrastructure` implements Application ports; zero framework imports in `domain` or `application`).
   - For UI work (`PRD-08`, `PRD-12`, `PRD-13`, `PRD-14`, `PRD-15`, `PRD-16`), preserve Qalam's pen logo, RTL Arabic-first layout, light/dark tokens, and `qalam-brand-ui` rules (`.claude/skills/qalam-brand-ui/SKILL.md`).
   - Never fabricate metrics, data, or incomplete features.
   - Never expose raw YouTube transcripts to learners; always keep channel name and source URL visible.
5. **Check SQL migration numbering dynamically.** `010_fix_path_delete_cascade.sql` already exists. Always list `packages/infrastructure/src/persistence/migrations/` before creating a new migration and pick the next unused integer prefix.
6. **Keep scope tight.** Implement only the selected PRD. Log unrelated bugs as follow-up notes in `docs/IMPLEMENTATION_LOG.md` instead of expanding the diff.

## Workflow

### Step 1: Resolve the Next PRD
1. Read [prd-queue.md](./references/prd-queue.md).
2. Read the tail of `docs/IMPLEMENTATION_LOG.md` and run `git log -n 15 --oneline`.
3. Select the **first** PRD in the queue whose status is not yet verified complete in the codebase and whose hard dependencies are satisfied (or use the user's override if they explicitly name one).
4. Briefly announce:
   - Which PRDs are verified complete vs. remaining.
   - Which PRD is selected next and **why** (product value + dependencies).

### Step 2: Check Blockers & Read Spec
1. Read the full selected file `docs/prds/<file>.md`.
2. Verify all referenced files, types, exports, and migration numbers still match the repo.
3. If the PRD has a pending owner decision or missing external secret/infrastructure requirement that blocks safe implementation, pause and ask the user concisely (listing the options + recommended choice). Otherwise proceed immediately.

### Step 3: Implement Cleanly
1. Build changes from inside out: `packages/domain` → `packages/application` → `packages/infrastructure` → `apps/web` (or `services/evaluator` for `PRD-15`).
2. Add or update focused automated tests (unit tests for domain rules and use cases with fakes; UI helper/render checks where appropriate).
3. Reuse existing components, domain constants (e.g. `QUIZ_PASS_PERCENT`), and helpers (`SaveButton`, `ConfirmSubmit`, `SectionTabs` once added, etc.).

### Step 4: Verify (Mandatory Gate)
Run and confirm all pass before declaring completion:
```powershell
npx tsc --build
npx tsc --noEmit -p apps/web/tsconfig.json
npm run lint
npm test
```
For `PRD-15`, also run the evaluator C++ tests (`ctest`) and sandbox checks documented in the PRD.
If any check fails due to your changes, fix it and re-run. Never skip a failing check silently.

### Step 5: Log & Advance Queue
1. Append a clear new step to `docs/IMPLEMENTATION_LOG.md` documenting:
   - PRD implemented, changes per layer, files modified/created, tests added.
   - Exact verification results (and anything not tested live, e.g., browser auth or real external APIs).
   - Any follow-up notes discovered.
2. Update the status line for the completed PRD in [prd-queue.md](./references/prd-queue.md) so the queue stays accurate.
3. Report concisely to the user:
   - What was completed and verified.
   - What remains in the queue and which PRD comes next (plus any decision needed for it).
   - Do **not** auto-commit or push unless the user asks.

## When User Asks to Check Status Only
If the user asks "what PRDs are left?" or "show PRD queue status", run Step 1 only and print the verified table (completed / remaining / blocked / next recommended) without editing files.
