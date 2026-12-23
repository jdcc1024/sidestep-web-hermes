# Issue: Test-suite audit: test harness & reuse

## Phase: 1

## Type: infrastructure

## Description
Find out whether tests share a harness or each file brings its own approach, and propose how to make specs consistent and clean.
- **convex tests:** catalogue repeated setup patterns (`convexTest` instance creation, `withIdentity` users, admin/captain personas, seeding orders/designs/rosters, clock and scheduler handling) and count how many files hand-roll each. Flag where the same thing is done inconsistently.
- **lib tests:** duplicated builders, fixture objects, copy-pasted sample data.
- **E2E:** how consistently specs use `e2e/support/*`; specs that bypass it (raw `npx convex run`, own login, ad hoc waits/timeouts, own selectors); page-level helpers duplicated across specs; selector strategy (role/testid vs CSS/text).
- **Proposal:** a deep-module harness (e.g. `convex/test/harness.ts`: `setup()` → `{ t, asCaptain, asAdmin, seed.order(...) }` with defaulted builders), plus E2E page helpers / a composite seed scenario (ties to audit P4). Include one before/after rewrite of a real test, estimated lines saved, and a migration order. Spec only — no code.

## Done when
1. `docs/architecture/test-audit/04-harness.md` has the pattern catalogue with file counts, the inconsistency list, and the harness proposal with a before/after example and migration order.

## Logic
- none (audit-only, docs deliverable)

## Dependencies
- Blocked by: TA-01-test-inventory-pyramid.md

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
