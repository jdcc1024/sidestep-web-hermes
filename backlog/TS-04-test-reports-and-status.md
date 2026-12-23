# Issue: Test reports and `npm run test:status`: "is this tree green?" without rerunning anything

## Phase: 3

## Type: infrastructure

## Size: M (~8 files; Claude ~$4.5; SDET ~$3)

## Description

Test-suite slice 1 (`docs/architecture/test-suite-slice-1.md`), TA-08 §9
card 8. The design is TA-07 §5 (`docs/architecture/test-audit/07-ci.md`),
Option 1, with the technical calls TA-08 made (store in the git common dir,
pin the deployed Convex tree).

The merged skill diffs tell every agent to run `npm run test:status` before
any verify or full E2E run, and to cite a green line instead of rerunning.
Until this card lands they fall back to `npm run e2e:check` and "no file
changed since the last pass". This card makes the rule mechanical, and it
replaces the hand-written flake log (t_678ad8f6) with run history.

```
verify.mjs ─┐                       .git/sidestep-tests/
e2e.mjs ────┼── append ──────────►  history.jsonl      one line per run: kind, tree, result, flaky, log
            └── on pass ─────────►  green.json         { "<tree>": { verify: {…}, e2e: {…} } }   keyed, never erased
convex-deployed wrapper ─────────►  convex-deployed.json  { tree, at } of the last `convex dev --once`
                                    verify/<stamp>-<tree12>.vitest.json + .log
test:status ◄── reads all three ──  "verify: green …" / "e2e: no green" / "convex deployed: DIFFERS" / flaky list
```

### Options considered

| Option | Verdict |
|---|---|
| **A. Store under `$(git rev-parse --git-common-dir)/sidestep-tests/`, keyed by tree, written by the existing scripts** | **Picked** (TA-07 D2 a). Outside the working tree, so it can't change `treeHash`. Shared by every future worktree, and `git clean` doesn't touch it. No new service |
| B. A gitignored dir at the repo root | Rejected. It's per worktree, and `git clean -X` deletes it |
| C. A local runner or hosted CI writes the verdicts | Rejected for the gate (TA-07 §4): one dev deployment, one Clerk account and one dev server rule out a second runner. Hosted CI never sees a tree before land |
| D. Keep the single-slot receipts and only add `test:status` on top | Rejected. A single slot dies at the next run's start, so a green tree can't be shown green after a branch switch (TA-07 gap 2) |

### What to build

- **`lib/testHistory.ts`** (framework-free, erasable TS, `node:` builtins only,
  like `lib/e2eReceipt.ts`, so plain Node can import it):
  `appendRun(store, run)`, `recordGreen(store, tree, layer, info)`,
  `statusFor(store, tree)` → `{ verify, e2e, convexDeployed, flaky }`,
  `flakyInLast(history, n)`. All logic lives here and is TDD'd.
- **`scripts/verify.mjs`:** add `--reporter=default --reporter=json
  --outputFile=<store>/verify/<stamp>-<tree12>.vitest.json` to the test step,
  tee step output to `.log`, and on every exit append history. On pass,
  record green with the steps that ran (so `build` is visible) and the
  environment fingerprint (below). The old `.verify-receipt.json` stays as is.
- **`scripts/e2e.mjs`:** `full` first pushes this tree's Convex functions
  (the `convex:push` code, same `^dev:` guard); a failed push is `env-fail`
  with no run. So a green always ran against its own tree's functions, not
  whatever the shared dev deployment held. Append history (`e2e-full`, plus
  `e2e-rerun` when there was one). `environmentFailure` writes
  `result: "env-fail"`. On pass, record green with the fingerprint. On
  failure, copy `test-results/` into
  `.e2e-logs/<base>-artifacts/` so the traces survive the next run. Also add
  a **Playwright browser preflight** (TA-08 §9 card 3): before spawning, check
  that the chromium headless shell is installed and, if not, print
  `npx playwright install chromium` and exit as `env-fail` without a run.
- **Environment fingerprint** (trust-last-green check,
  `docs/architecture/trust-last-green-check.md`): what a green depends on
  that `treeHash` doesn't cover. `{ nodeModules: sha256 of
  node_modules/.package-lock.json (first 12 hex; it also pins the Playwright
  version and so its browser build), envLocal: mtime + size of .env.local
  (never read) }`.
- **`scripts/test-status.mjs`** + `"test:status"` in `package.json`.
  Read-only. `npm run test:status [<commit>]` uses the current `treeHash`, or
  `<commit>^{tree}` for a clean commit. It prints one line each for verify,
  e2e and Convex deployed, then `flaky in last 10 full runs:`. A layer is
  green only if its record matches the tree **and** today's fingerprint
  (verify: `nodeModules`; e2e: both), and an e2e green is at most 7 days
  old. Otherwise it prints `no green` with the reason (e.g. `node_modules
  changed since the 12-01 run`). The verify line names its steps. It exits 0
  when both verify and e2e are green for the tree, and 1 otherwise. Agents
  read the lines; the exit code is for scripts.
- **`scripts/convex-push.mjs`** + `"convex:push"`: runs
  `node_modules/.bin/convex dev --once`, then writes `convex-deployed.json`
  with the tree. Refuses a non-`dev:` `CONVEX_DEPLOYMENT`, like
  `e2e/support/convex.ts` does. Exports the push so `e2e.mjs` reuses it.

### Security

- The store holds test names, file paths, durations and log paths. No env
  values. `verify.mjs` tees step output, so the dev confirms nothing in
  `npm run lint` / `typecheck` / `test` output prints an env value, and the
  writers never serialise `process.env`.
- `test:status` is read-only and takes no input except an optional commit-ish
  passed to `git rev-parse` through `execFileSync` (argv, not a shell string).
- `convex:push` is dev-only by the same `^dev:` guard as the E2E helpers.
  `e2e:full` reuses that guard before its own push.
- The fingerprint never reads `.env.local`: `fs.statSync` only (mtime, size).

## Done when
1. A dev runs `npm run verify` on a clean tree, then `npm run test:status`, and sees `verify: green` with the tree and log path, plus `e2e: no green`. After `npm run e2e:full` passes, `test:status` shows both green and exits 0. After any file edit, both say `no green` and it exits 1. Evidence: the three outputs in the handoff.
2. A dev switches to another branch and back without changing anything, then runs `npm run test:status`. It still shows both layers green for that tree, because nothing erased the earlier green. Evidence: the output.

## Logic
- `statusFor` (`lib/testHistory.ts`): a tree with a green verify and e2e → both green with their log paths; a tree that only failed → `no green`, plus the last failure's refs and log; a different tree's green never counts for this one.
- `appendRun` / `recordGreen`: a later failing run on a tree that was green leaves the green in place and adds a history line; a run with `result: "env-fail"` is never recorded green; a store directory that doesn't exist yet is created.
- `flakyInLast` (`lib/testHistory.ts`): a test that is `flaky` in 2 of the last 10 `e2e-full` runs is listed with its count; flakes older than the last 10 runs aren't; `e2e-rerun` lines don't double-count.
- `statusFor` freshness (`lib/testHistory.ts`): an e2e green for this tree is `no green` when the `nodeModules` or `envLocal` fingerprint differs from now, or when it is older than 7 days, and the line says which; a verify green ignores `envLocal`.

## Dependencies
- Blocked by: `backlog/TS-02-unit-layer-flakes-and-levers.md` (the `treeHash`
  order bug and the teardown false red must be gone before a green record
  means anything).
- Not blocked by TS-01 or TS-03.

## Notes

**Who does what**
- SDET: `lib/testHistory.test.ts` (the Logic lines).
- Dev: everything else, then the Done-when evidence.

**Review checks (read the diff, not tests)**
- The legacy receipts (`.verify-receipt.json`, `.e2e-receipt.json`) and
  `npm run e2e:check` behave exactly as before, so the interim skill rules
  still work.
- Nothing is written inside the working tree except under `.e2e-logs/`
  (already gitignored).
- `test:status` never runs a test.
- No new dependency in `package.json`.
- After land: the PM comments on t_678ad8f6 that new flakes are in
  `npm run test:status`. The card stays as a pointer (TA-07 D3).

**Files likely touched (~8)**
new: `lib/testHistory.ts`, `lib/testHistory.test.ts`, `scripts/test-status.mjs`,
`scripts/convex-push.mjs`. changed: `scripts/verify.mjs`, `scripts/e2e.mjs`,
`package.json`, `CLAUDE.md` (one line in the testing section: run
`npm run test:status` before rerunning verify).

### Breaks on purpose
Breaks on purpose: none (grepped `verify-receipt`, `e2e-receipt`, `e2eReceipt`,
`treeHash(` in `lib/*.test.ts`, `scripts/`, `e2e/`). The receipt files and
their tests are unchanged. `lib/e2eReceipt.test.ts` must still pass untouched.

**Hotspot:** `scripts/e2e.mjs` is also where slice 3's nightly runner adds its
lock. Land this first.

**Branch:** `chore/TS-04-test-status`.
