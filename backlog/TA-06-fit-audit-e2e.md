# Issue: Test-suite audit: E2E vs core workflows

## Phase: 1

## Type: infrastructure

## Description
Check whether the E2E suite guards the core 80% customer workflows or too many specific edges. Define the core workflows (starting point: captain signs in → creates order → builds roster via paste/CSV → players fill public form → lock/submit → admin views and downloads; image previews/downloads) and confirm them against `docs/prd/`. Map every E2E test to a workflow or flag it as edge/single-ticket regression. Verdict per test: keep / merge into a workflow spec / push down to a .ts test / delete, with minutes saved per run (from TA-03). Start from the 20-test shrink list in §5 of `process-e2e-audit.md`. Propose a small `@core` tier (beyond the existing `@smoke`) that is the per-handoff E2E gate.

## Done when
1. `docs/architecture/test-audit/06-fit-e2e.md` has the workflow list, a coverage matrix (workflow × spec), a per-test verdict table with minutes saved, and the proposed @core tier.

## Logic
- none (audit-only, docs deliverable)

## Dependencies
- Blocked by: TA-01-test-inventory-pyramid.md, TA-03-e2e-timing-run-frequency.md

## Notes
### Ground rules (all TA tasks)
- **Audit only.** Change no tests, config, app code or agent profiles. Analysis scripts live in your scratchpad, not the repo.
- **Output:** exactly the findings file named in Done when, under `docs/architecture/test-audit/`. Every number cites the command, file or log path it came from.
- **Build on prior work, do not redo it:** `docs/architecture/process-e2e-audit.md` (P1–P8, §5 shrink list) and `docs/architecture/process-e2e-timed-run.md` + `process-e2e-timed-run/report.json` (2026-10-24 timings). P1–P3 landed via `backlog/PROC-01-e2e-dev-loop.md`.
- **Never run `npm run e2e:full`** — it writes `.e2e-receipt.json`. If a fresh E2E run is needed, use plain `npx playwright test --reporter=json`. Open `~/.hermes/kanban.db` read-only (`?mode=ro`).
- Docs-only task: the Done when lines are deliverables, not Playwright steps. No Logic tests.
- Finish with `npm run verify` passing and one `docs:` commit; do not push. Questions for JCC go under `## NEEDS DECISION` in the findings file and your final message.

### Seed facts (2026-10-27 count)
- Layers: tsc + eslint; `lib/*.test.ts` (56 files, ~766 cases); `convex/*.test.ts` (32 files, ~431 cases, convex-test); frozen `*.test.tsx` in `components/` + `app/` (38 files, ~308 cases, `npm run test:frozen`, not in verify); `e2e/*.spec.ts` (25 specs, ~58 tests, desktop + mobile projects, dev Convex + Clerk, receipt via `scripts/e2e.mjs`).
- Harness: E2E has shared `e2e/support/` (`fixtures.ts`, `convex.ts`, `download.ts`, global setup/teardown). Convex tests have **no shared helper module** — all 32 files call `convexTest(...)` and set up identities/seed data inline.
- Many files are ticket-named (`r201–r205`, `img01–05`, `0004`, `b09`, `b10`, `u01`, `u02`).
- Purpose: findings feed a new test protocol for the ss-dev and ss-sdet agents (TA-08).
