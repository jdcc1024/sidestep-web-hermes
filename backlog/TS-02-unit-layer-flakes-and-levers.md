# Issue: Unit layer: fix the two order/teardown flakes, then eslint cache, lean setup, no isolation

## Phase: 3

## Type: infrastructure

## Size: S (~8 files; Claude ~$1.5; SDET ~$1.5)

## Description

Test-suite slice 1 (`docs/architecture/test-suite-slice-1.md`), TA-08 §9
cards 1, 2, 4, 5 and 6. Measurements are in
`docs/architecture/test-audit/02-timing-unit.md`.

`npm run verify` takes 37 s, and 1 run in about 18 exits 1 with every test
green. Every card runs verify 1–3 times, and a false red sends the agent to
rerun it or chase a ghost. This card fixes the two test bugs that cause the
false reds and then turns on three measured speed levers. The fixes come
first because receipts are keyed on `treeHash`, and its own test has to be
reliable before agents lean on it (TS-04).

| # | Change | Measured (m) / estimated (e) |
|---|---|---|
| 1 | `lib/treeHash.test.ts` "should change after deleting a tracked file" fails under `--sequence.seed=42` and `=777`, with isolation on too: the cases share one scratch repo and each one assumes the files the previous case left | fails 2 of 3 shuffled seeds (m) |
| 2 | `EnvironmentTeardownError: Closing rpc while "onUserConsoleLog" was pending` from `convex/designs.test.ts`. Likely cause, to confirm: an upload schedules `imagePreviews.generate` with `runAfter(0)` (`convex/_designAssets.ts:258`), convex-test runs it on a real timer after the test has returned, and its `console.error` (`convex/imagePreviews.ts:82`, "can't resize" on the fake `text/plain` blob) lands while the worker tears down | exit 1 with 1363/1363 green, about 1 in 18 runs (m) |
| 3 | `eslint --cache` (`.eslintcache` gitignored). The config has no type-aware rules, so a per-file cache is sound | lint 12 s → 1.5 s warm (m) |
| 4 | `.ts` layer stops loading RTL / jest-dom: `vitest.config.ts` gets a lean setup (the IntersectionObserver stub only, if anything needs it), and `vitest.frozen.config.ts` keeps today's `vitest.setup.ts`. `lib/theme-transition.test.ts` (the one jsdom file) imports `@testing-library/jest-dom/vitest` itself | −3.5 s (m) |
| 5 | `isolate: false` in `vitest.config.ts` | test step 21 s → 9–12 s (m, 4 runs, 0 leaks) |

**Total: verify 37 s → about 16 s (e, sum of measured parts).**

### Options considered

| Option | Verdict |
|---|---|
| **A. Fix #1 and #2 at the root, then all three levers, with a shuffle gate on #5** | **Picked.** Each lever was measured on this box. #5 is the only one with risk (cross-file state leaks), so it ships only if the shuffle check below passes, and is otherwise dropped from this card (see Notes) |
| B. Levers only, and live with the flakes | Rejected. `--no-isolate` changes timing and could make #2 more frequent. #1 is a real order bug in the test that guards the receipts |
| C. `--pool=threads` instead of no-isolate | Rejected. −2.5 s isolated, but slower than forks once isolation is off (02 §3) |
| D. Teach `scripts/verify.mjs` to skip unchanged layers | Rejected for this card. That's TS-04's `test:status`, and a gate shouldn't skip itself |

## Done when
1. A dev runs `npm run verify` twice in a row on the branch with no file change between them. Both pass, and the second takes 20 s or less of wall time. Evidence: both summary lines with `time` output. (Dev evidence, no E2E.)
2. A dev runs `npx vitest run --sequence.shuffle` with seeds 1, 42 and 777, plus 20 plain `npm test` runs in a loop. All exit 0. Evidence: the loop output and the count. (Dev evidence, no E2E.)

## Logic
- `treeHash` (`lib/treeHash.test.ts`): each case builds the files it needs and asserts against its own baseline, so the file passes alone and under `--sequence.shuffle --sequence.seed=42` and `=777`. Same cases as today: no case removed or loosened.
- `designs` scheduled previews (`convex/designs.test.ts`): a test that uploads a file finishes every scheduled function before it returns (`t.finishAllScheduledFunctions` with fake timers, or the pattern the imagePreviews tests already use). The test still asserts what it asserts today, and no log from a scheduled function arrives after the test ends.

## Dependencies
- Blocked by: none. It should run second in slice 1 (after TS-01), because the
  false red it removes hits every later card's verify.
- TS-04 is blocked by this card.

## Notes

**Who does what (ownership per TA-08 §7.2)**
- **SDET (acceptance-tests card):** the two test fixes, #1 and #2, plus the
  jest-dom import in `lib/theme-transition.test.ts`. These are test content.
  If #2 turns out to have an app cause (a log that fires in production for a
  valid file), stop and say so: that's a bug card, not a test fix.
- **Dev (build card):** #3, #4 and #5. Config and scripts.

**The #5 gate.** Before turning on `isolate: false`, run Done-when 2's
shuffle seeds with `--no-isolate`. If any test fails only without isolation,
leave isolation on, ship #1–#4, and put the failing test in
`needs_decision`. #5 then becomes a slice-2 card. Don't patch around a leak
in this card.

**Review checks (read the diff, not tests)**
- `vitest.frozen.config.ts` still loads the RTL setup, so `npm run test:frozen`
  behaves as before (frozen: run it once, and report the pass count; rot is
  accepted, but the count shouldn't drop because of this diff).
- `.eslintcache` is in `.gitignore`, and `npm run lint` is the only script that
  changed in `package.json`.
- The test count from `npm test` is unchanged (1363 at 53433b1, plus whatever
  TS-01 added).

**Files likely touched (~8)**
`lib/treeHash.test.ts`, `convex/designs.test.ts`, `lib/theme-transition.test.ts`,
`vitest.config.ts`, `vitest.setup.ts` (split into a lean `.ts` setup and the
frozen one), `vitest.frozen.config.ts`, `package.json`, `.gitignore`.

### Breaks on purpose
Breaks on purpose: none (grepped `vitest.setup`, `setupFiles`, `toHaveAttribute`,
`toBeInTheDocument` in `lib/*.test.ts`, `convex/*.test.ts`, `content/`, `app/*.test.ts`).
`lib/theme-transition.test.ts` is the only `.ts` file using a jest-dom
matcher (02 §3).

**Branch:** `chore/TS-02-unit-layer`.
