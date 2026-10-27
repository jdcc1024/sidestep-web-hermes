# Issue: Test-suite audit: synthesis + ss-dev/ss-sdet protocol

## Phase: 1

## Type: infrastructure

## Description
Combine TA-01…TA-07 into one decision document and propose how ss-dev and ss-sdet should test. First read `~/.hermes/profiles/ss-dev/SOUL.md`, `~/.hermes/profiles/ss-sdet/SOUL.md` and the sidestep-dev / sidestep-sdet skills they load, and quote the exact lines that trigger test runs today. Then write the protocol: per agent, which tier runs when (inner loop / handoff / SDET review / land / post-merge), what each reads instead of rerunning (receipts, reports), and who owns harness and E2E-tier changes. List follow-up implementation cards (title + one line each; do not create them).

## Done when
1. `docs/architecture/test-suite-audit.md` has: pyramid summary, cost tables, harness proposal summary, fit verdict summary, CI recommendation, the per-agent protocol, follow-up card list, and a `## NEEDS DECISION` list for JCC.

## Logic
- none (audit-only, docs deliverable)

## Dependencies
- Blocked by: TA-01 through TA-07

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
