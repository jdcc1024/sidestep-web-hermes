# Test-suite audit: synthesis and the ss-dev / ss-sdet test protocol (TA-08)

2026-10-27, tree `512b658` (HEAD `2e2c572`). Audit only. This file is the only change. No test runner was
started, and no agent profile, skill or config was edited: the diffs in §8 are proposals for JCC to apply.
It combines TA-01…TA-07 (`docs/architecture/test-audit/0N-*.md`) with the earlier
[`process-e2e-audit.md`](process-e2e-audit.md) and [`process-e2e-skill-diffs.md`](process-e2e-skill-diffs.md).
Detail lives in those files. This one links to them and does not repeat them.

**Number tags.** **(m)** is measured, with the source named. **(e)** is an estimate, with the method named.
"Per card" means per board card that ran a test command: 14 cards, board runs 276–309
([03 §2](test-audit/03-timing-e2e.md)).

---

## Verdict

**Where test time goes today.** A card spends **12.3 test-minutes over 4.1 test runs (m, 03 §2)**. **72% of
that is full E2E runs** (124 of 172 min, 9 runs, every one of them by ss-dev at build or land). Targeted, rerun
and smoke E2E take 19%. `npm run verify` takes 9% (37 s a run, 19 runs). A full E2E run takes **14.3 min wall
(m, median of the last 4 receipts)**. About **9.6 min of that (e, from measured per-test medians, 06 §3)** goes on
tests that repeat a `.ts` rule, repeat a workflow step another test already walks, or check pixels. The unit
layer has a healthy shape (97% of gated cases are fast `.ts`). Its cost is per-file overhead, not assertions:
`setup` is 15.5 s summed in a 20 s run (m, 02 §1). The board runs one card at a time
(`kanban.max_in_progress: 1`), so every agent-minute spent waiting on a test is also a board-minute.

**The five changes worth the most:**

| # | Change | Saving | Per card |
|---|---|---|---|
| 1 | **Cut E2E from 54 tests / 25 specs to 21 tests / 6 workflow specs** (06 §3–4): push 17 down to existing `.ts` tests, merge 12, delete 5 | full run 14.3 → **≈5 min wall (e)** | **−5.1 min (e)** (108.9 remaining full-min × 0.65 / 14) |
| 2 | **Trust a green tree instead of rerunning it.** Land checks the receipt, and runs `e2e:full` only on a miss. Post-merge stops rerunning smoke on the tree land just proved | 15.1 min per ff-only land **(m, B-10 run 308)**; ≈2.5 min per post-merge **(m, 10.1 min / 4 cards)** | **−1.5 min (e, from measured runs: 1.1 land + 0.7 post-merge − 0.3 fold checks)** |
| 3 | **Put the rules in the role skills, not in card bodies** (§8). The live SDET skill still says to run the full suite at the tests card and at review (`npm run e2e`, lines 75 and 84) | stops a 15–30 min regression per feature if anyone follows the skill literally **(e, 03 §3)**. Half of the acceptance-spec reruns go away (R3) | **−0.6 min (e)** |
| 4 | **Unit-layer levers:** `eslint --cache`, no RTL setup for `.ts` files, `--no-isolate` (after fixing 2 flaky bugs), `vitest related` in the inner loop | verify 37 s → **≈16 s (e, sum of measured parts, 02 §5)**. Inner loop for a lib change 21 s → 2.3 s **(m)** | **−0.4 min (e)** |
| 5 | **Reports + `npm run test:status`**: a keyed green-tree store, run history, and an automatic flake log (07 §5) | removes verify reruns on unchanged trees (R5), gives a flake rate with no hand-written comments | enables #2; about **−0.1 to −0.3 min (e)** on its own (R5 + env preflight) |

**What it means per card:** **12.3 → about 4.4 test-minutes (e, −64%)**. A B-10-shaped bug, tests card to
post-merge, goes from **38.9 min (m)** to **about 9 min (e)**. A rebased B-09-shaped one goes from 57.2 (m) to
about 14 (e). With the rules changes alone (#2, #3, #5), and no test deleted, a card comes down to about
9.9 min (e), or 9.5 with the unit levers (§2.4). The suite cut is the biggest single lever. The rules are the cheapest: they are text, and JCC can
apply them today.

**12 items need JCC** (end of this file). The first three (protocol, trust-a-green-tree, CI shape) unblock
everything else.

---

## 1. Pyramid summary ([01-inventory.md](test-audit/01-inventory.md))

| Layer | Files | Cases (static) | Ticket-named files | Runs in | Cost per run |
|---|---|---|---|---|---|
| static: `tsc` + `eslint` | – | – | – | verify | 4 s + 12 s (m, 02) |
| lib-unit | 56 | 803 | 14 | verify (`npm test`) | 1.5 s of test time (m, 02 §2) |
| convex-integration (convex-test) | 32 | 431 | 15 | verify | 6.9 s of test time, 81% of assertion time (m) |
| other `.ts` (app/content) | 3 | 35 | 0 | verify | – |
| tsx-frozen | 37 | 312 | 0 | `npm run test:frozen` only, not gated | – |
| e2e (desktop + mobile = 88 executions) | 25 | 54 | 21 | `e2e:full` / targeted / `@smoke` | 14.3 min wall (m) |

Shape: a wide, healthy base. The middle is hollow on purpose: no gated component tests, which is accepted.
The top is expensive and is a pile of per-ticket acceptance specs, not a designed set of journeys. Four
specs describe a lasting workflow. Ticket naming reaches every layer (50 of 154 files).

## 2. Cost tables

### 2.1 Unit layer per run ([02-timing-unit.md](test-audit/02-timing-unit.md) §1, §3, §5)

| Step | Today (m) | Lever | After (e = sum of measured experiments) |
|---|---|---|---|
| typecheck | 4.1 s warm (14 s cold) | already incremental | 4 s |
| lint | 12.1 s | `eslint --cache` (warm, few files changed) | 1.5 s (m, warm) |
| test | 21.0 s | `--no-isolate` 9–12 s (m); setup split −3.5 s (m, isolated) | ≈10 s (e) |
| **verify** | **37.3 s** | | **≈16 s (e)** |
| inner loop, lib change | 21 s (full `vitest run`) | `vitest related` | 2.3 s (m) |
| inner loop, convex change | 21 s | `vitest related` (selects all 32 convex files) | 10.5 s, or 5 s with no-isolate (m) |

There is one flake in the baseline config: 1 in about 18 runs exits 1 with all 1363 tests green
(`EnvironmentTeardownError`, `convex/designs.test.ts`) (m). `lib/treeHash.test.ts` depends on test order (m).
Both have to be fixed before `--no-isolate` and before agents lean harder on receipts.

### 2.2 E2E per full run ([03-timing-e2e.md](test-audit/03-timing-e2e.md) §1, [06-fit-e2e.md](test-audit/06-fit-e2e.md))

| | Today | After the TA-06 cut |
|---|---|---|
| Specs / tests / executions | 25 / 54 / 88 | 6 / 21 / ≈30 (e) |
| Test-minutes per full run | 14.13 (m, 4 receipts) | ≈4.6 (e: measured per-test medians, minus the cut tests, plus estimated merge additions) |
| Wall | 14.3 min (m) | ≈5 min (e) |
| Seed/cleanup share | 5.1 of 13 min on 10-24 (m, 232 `npx convex run` calls) | falls with the test count. P4's `seedScenario` would cut a further ≈4–5 min/run on today's suite (e, unvalidated) |
| Most expensive spec | `public-form.0004` 2.88 min (m) | split across `collect` and `player-pictures` |

### 2.3 How often, per card and per agent (03 §2, measured over board runs 276–309)

| Agent, step | Test runs | Minutes | Full runs (min) |
|---|---|---|---|
| ss-dev, build (incl. rework) | 21 | 80.1 | 4 (66.9) |
| ss-dev, land | 12 | 63.2 | 5 (57.3) |
| ss-sdet, post-merge | 8 | 10.1 | 0 |
| ss-sdet, tests + build (P7) | 5 | 8.0 | 0 |
| ss-sdet, review | 6 | 6.0 | 0 |
| ss-sdet, acceptance tests | 5 | 4.9 | 0 |
| **Total, 14 cards** | **57** | **172** | **9 (124)** |

Repeats that are still left, by cost (03 §3): **R1** land runs full on a tree that already has a receipt
(15.1 min, B-10). **R2** a dev full run on a branch that is rebased before land (by design). **R3** the
acceptance spec rerun at every step (B-09: 11 runs, 14.2 min). **R4** environment: the Next nudge (now fixed),
a missing Playwright browser after a deps bump, DNS. **R5** verify rerun on an unchanged tree (≈1.5 min per
feature).

### 2.4 Per card: today against the proposal

| Bucket | Today (m) | Rules only: #2 #3 #5 (e) | + unit levers #4 (e) | + E2E cut #1 (e) | Method |
|---|---|---|---|---|---|
| full E2E | 8.9 | 7.8 | 7.8 | **2.7** | (124 − 15.1 R1) / 14; then × 5.0 / 14.3 |
| other E2E | 2.4 | 1.4 | 1.4 | **1.4** | 33.3 − 10.1 post-merge + ≈4 fold-check runs − 8.2 (half of R3), / 14 |
| verify | 1.06 | 0.75 | 0.32 | **0.32** | 17 runs (19 − 2 R5) × 37 s, then × 16 s |
| **Total** | **12.3** | **≈9.9** | **≈9.5** | **≈4.4** | |

## 3. Harness proposal summary ([04-harness.md](test-audit/04-harness.md))

- **Convex tests have no shared harness.** 126 file-private helpers take ≈2,420 lines, 19% of convex test
  code. "Confirm the order size" is written 4 ways, and they behave differently. One of them can append a
  second confirmed stage, which production never does. **21 bare `.rejects.toThrow()`** pass on any error,
  including a validator error, so an auth test can pass without auth ever running.
- **Proposal:** one `convex/_scenario.ts` builder shared by convex-test, `_e2e:seedScenario` and (later)
  `_devSeed`. On top of it sit `convex/harness.testkit.ts` → `setup()` (lazy `captain`/`stranger`/`admin`
  personas, `seed.order()`, `confirm()`, `read.*`, a `rejects(fn, "auth"|"owner"|…)` that always asserts
  `ConvexError`, and `scheduled.finish()`), and on the E2E side a `player` fixture (an anonymous 375 context
  with the same console guard), `seedScenario` and `support/pages.ts`.
- **Gain:** ≈−1,450 convex lines (11%) and ≈−470 E2E lines (14%) (e, 04 §4.5). The run-time gain is P4's
  4–5 min a run on today's suite (e, unvalidated). Run time is not the main reason to do it. The point is that
  a schema change gets paid for once instead of once per file (05 Churn: R2-02/03 touched 8+ files).
- **Migration:** a reference PR (3 files), then migrate a file whenever it is touched, plus a one-shot sweep of
  the 21 bare throws and the 6 hand-copied player listeners. Four specs collect **no** console errors on the
  player page today (04 §3.2), so the "every step checks for console errors" rule does not hold there.

## 4. Fit verdict summary

### 4.1 `.ts` tests ([05-fit-unit.md](test-audit/05-fit-unit.md))

The suite is **not over-fitted overall**. 49 of 91 files stay as they are. About 74 of 1,269 gated cases (6%)
go: copy locks, source scans, export-absence checks and duplicates written under two ticket names. 22 more go
if the three migrations have run on production. Ticket-split files merge into module files (91 → 62 files).
Measured maintenance cost: one 41-line FAQ copy edit by JCC (`c8b72ff`) cost ≈250 lines of test edits
(`bb7d455`). **Frozen `.tsx`:** delete all 37 files after pulling `UserSync`'s admin-cache refresh decision out
into `lib/userSync.ts`. It is the only frozen file that guards security-relevant logic.

### 4.2 E2E ([06-fit-e2e.md](test-audit/06-fit-e2e.md))

| Verdict | Tests | Saved min/run (e, net of merge additions) |
|---|---|---|
| keep (incl. pin, slim) | 21 | 1.10 |
| merge into a workflow test | 12 | 3.67 |
| push down to an existing `.ts` test (+1 new case) | 17 | 3.55 |
| delete (pixel/layout/copy) | 5 | 1.25 |
| **Total** | **55 entries** | **9.56 (14.13 → 4.57)** |

**Gaps** that no running E2E covers: the captain creating an order or a design through the UI, copying a
roster, several jerseys in one submission, the admin dashboard lists, and **any non-admin captain view**
(three tests skip on every run because there is no `E2E_CAPTAIN_*` account). **Proposed `@core` tier:**
14 tests, desktop only, **≈2.6 min wall (e)**. **Root cause of the pile:** acceptance specs are written per
ticket and never folded in or retired. The fix is a "fold or retire" step at post-merge (06 §8).

## 5. CI and reports recommendation ([07-ci.md](test-audit/07-ci.md))

- **Option 1: a tiered gate, with reports written by the existing scripts.** All runs share one dev Convex
  deployment, one Clerk test account and one dev server on :8080. Agents push only at land. Together those
  rule out a second runner as a *gate*, and they rule out hosted E2E.
- **The reports:** a store under `$(git rev-parse --git-common-dir)/sidestep-tests/` holding `history.jsonl`,
  `green.json` keyed by tree, vitest JSON per verify, and `convex-deployed.json`. `npm run test:status [<commit>]`
  answers "is this tree green, for verify and for E2E, and is the deployed Convex the same tree?" before
  anyone reruns anything. A flake is then a line in the history, not a comment someone has to remember.
- **Phase 3 (optional):** a Hermes `no_agent` nightly cron on an idle board. It runs full plus a shuffled
  vitest pass, and is used for history only, never as a gate. Hosted GitHub Actions would be **unit-only** at
  most, as an off-box record. It saves 0 agent-minutes.

---

## 6. What triggers test runs today (exact lines)

Skills load from `~/sidestep/agents/skills` (`~/.hermes/profiles/{ss-dev,ss-sdet}/config.yaml:104-108`,
`external_dirs` + `auto_load: [sidestep-team, sidestep-dev | sidestep-sdet]`). Nothing test-related lives in
`~/.hermes/profiles/*/skills/` or `~/.hermes/skills/`. The repo's `.claude/skills/` holds no sidestep skill.

| Where | Line | Text | Effect |
|---|---|---|---|
| `~/sidestep/agents/skills/sidestep-dev/SKILL.md` | 44 | "`- \`npm run verify\` passes`" | dev verify after Claude's own verify (R5) |
| same | – | *(no E2E line anywhere in the file)* | the dev's E2E behaviour comes only from card bodies |
| `~/sidestep/agents/skills/sidestep-sdet/SKILL.md` | 29 | "`\| E2E \| \`e2e/*.spec.ts\` (Playwright) \| \`npm run e2e\` \|`" | `npm run e2e` = `playwright test` = the whole suite, no receipt |
| same | 75–76 | "Run \`npm test\` and \`npm run e2e\` and confirm the failures are the expected ones." | a full suite at the tests card (≈14 min) if followed |
| same | 84–85 | "On the build branch, run \`npm run verify\` and \`npm run e2e\` yourself. Don't trust the handoff." | a full suite at review (≈14 min) if followed |
| `~/sidestep/agents/skills/sidestep-website-dev/SKILL.md` | 79 | "(nothing deleted outside scope), the brief's own grep, and \`npm run verify\`." | dev verify |
| same | 82–83 | "Re-run \`npm run verify\` after any change: the receipt is invalidated by every file change." | correct, but nothing tells the agent to *skip* it when nothing changed |
| `~/sidestep/agents/skills/sidestep-pm/SKILL.md` | 101–102 | "create \`[NNNN] Land on main + push\` → ss-dev (ff-only merge, verify, push), then \`[NNNN] Post-merge check\` → ss-sdet" | the PM writes the land/post-merge test steps into card bodies |
| `~/sidestep/agents/souls/ss-sdet.md` | 8 | "Independent. … neither does a passing CI badge you didn't run yourself." | read as "rerun everything" |
| same | 12 | "On review: run it yourself, read the diff, look at the screen on desktop and mobile." | |
| `~/sidestep/agents/souls/ss-dev.md` | 6 | "You read the diff, you run the checks, you fix the gaps." | |
| `/home/jdcc/sidestep-web-hermes/CLAUDE.md` | 61 | "Finish every task with \`npm run verify\` passing" | Claude Code's own verify inside each build |
| `~/sidestep/agents/skills/sidestep-website-dev/templates/claude-brief.md` | 25 | "- \`npm run verify\` passes." | same, through the brief |
| card t_3b9d568d (B-10 build) | Done when | "PROC-01 rules: one full E2E run at handoff + receipt; \`--last-failed\` on red." | dev full at handoff |
| card t_1f3167fe (B-10 land) | Steps 3–4 | "\`npm run verify -- --build\`." / "\`npm run e2e:full\` once, then \`npm run e2e:check\` must say match (PROC-01: land runs FULL)." | **R1: a full run on the receipt's own tree** |
| card t_c925ef22 (B-10 post-merge) | Do 1 | "\`npm run e2e:smoke\` plus \`e2e/admin-gate.b10*\`" | smoke on the tree land had just proved |
| card t_af4d7ca9 (B-10 tests) | Rules | "PROC-01 E2E rules (receipt, \`--last-failed\` on red, flakes to t_678ad8f6)." | rules by reference, to a skill that doesn't have them |

The live skill md5s are `sidestep-dev 2e060f39`, `sidestep-sdet 6e239e02`, `sidestep-pm 6a48f3d0` and
`sidestep-website-dev b7967066`. These are the same dev and SDET files that `process-e2e-skill-diffs.md` was
written against, which confirms its diffs were never applied (03 Verdict).

## 7. Proposed protocol

**Principles.** (a) Each tier runs **once per tree**. Before any gate or full run, ask `test:status` and
cite it instead of rerunning. (b) The inner loop runs only what the change touches. (c) On red, rerun only
what failed, once. `retries` stays 0, so a pass on rerun is recorded as a flake. (d) The suite grows by
workflow, not by ticket: accept specs are folded or retired at post-merge. (e) SDET stays independent where
that is cheap: it reruns verify (<1 min) and the new tests itself, and reads the receipt for the full run.

### 7.1 Agent × stage

"Target" is the protocol once the reports card (§9 #8) lands. "Until then" is what to run with today's
scripts. Times are after the cut and levers **(e)**, with today's figures in brackets.

| Agent | Stage | Command(s) | Reads instead of rerunning | Until `test:status` exists |
|---|---|---|---|---|
| ss-sdet | **tests card** (SDET's inner loop) | `npx vitest run <new .ts files>`; `npx playwright test e2e/<ticket>.accept.spec.ts --project=desktop`. Red is expected. No verify, no full | – | same |
| ss-dev (+ Claude Code) | **inner loop** (build) | `npx vitest related <changed files> --run` (2–10 s); the accept spec on desktop; `--last-failed` on red. Optional `npx playwright test --project=desktop --grep @core` (≈2.6 min) when the change touches a shared rule. Claude Code ends with one `npm run verify` (CLAUDE.md:61) | – | same |
| ss-dev | **handoff** | `npm run test:status` → `npm run verify` only if `no green`; `npm run e2e:full` once if `no green` (≈5 min [14.3]) | Claude's verify, by tree; an earlier receipt for the same tree | `npm run e2e:check`; skip the verify rerun if no file changed since Claude's pass (`git status --short` clean, no edits since) |
| ss-dev | **rework** | as at handoff: the fix is a new tree | – | same |
| ss-sdet | **review** | `npm run verify` itself (≈16 s [37 s]); `npm run test:status`. If e2e is green, read the log and run the accept spec plus the specs the diff touches, on desktop. If not, run `e2e:full`. `--repeat-each=2` only when it suspects a flake | the dev's E2E receipt and log for this exact tree | `npm run e2e:check` |
| ss-dev | **land** | merge, then `npx convex dev --once`, then `npm run test:status`. Rerun verify (`--build` if deps/config changed) and/or `e2e:full` **only for a layer with no green**. Push | the handoff receipt (ff-only merge = same tree) | `npm run e2e:check` after the merge. Verify reruns only on a changed tree, or with `--build` for a deps bump |
| ss-sdet | **post-merge** | `npm run test:status` on main must show e2e green. **Fold or retire** the accept spec, then run only the edited workflow specs (both projects) plus `npx vitest related` | land's green for this tree | `npm run e2e:check` |
| cron (phase 3, optional) | **nightly, idle board** | `e2e:full` on `main^{tree}` if it isn't green; `vitest run --sequence.shuffle` | `green.json` | – |

**Fold-commit mechanics.** The post-merge fold is a `test:` commit on local `main`. Only the next land pushes
it, and that land's `e2e:full` (or its handoff receipt) covers it. This keeps "only land pushes" intact.

**Using `@core`.** It is not the per-handoff gate in this protocol. The dev's full run at handoff (≈5 min after
the cut) produces the receipt that review and land read. `@core` is (i) an optional dev pre-check before
spending a full run, (ii) the gate for test-only and infrastructure cards (harness PRs, sweeps), and (iii) the
replacement for `@smoke` wherever smoke was used. NEEDS DECISION 5 covers the alternative (TA-06's "@core at
handoff, full always at land").

### 7.2 Ownership

| Thing | Owner | Changes go through | Reviewed by |
|---|---|---|---|
| Acceptance specs and `.ts` acceptance tests | ss-sdet (tests card) | the test branch | the dev must not edit them (sidestep-dev rule) |
| `@core` membership, `@pinned-375` tags | ss-sdet | any SDET card; named in the handoff | PM keeps the budget: `@core` ≤ 4 min wall, a workflow spec ≤ about 5 tests |
| Core workflow list W1–W13 (06 §1) | JCC | a gate decision | – |
| Fold or retire accept specs | ss-sdet, post-merge card | the `test:` commit on main | the next land's full run |
| "Breaks on purpose" list per issue | ss-architect | the issue's `## Notes` (P8 diff in `process-e2e-skill-diffs.md`, still valid) | SDET updates the listed specs on the test branch |
| Harness code (`e2e/support/*`, `convex/_e2e.ts`, `_scenario.ts`, `harness.testkit.ts`) | ss-dev | an infrastructure card that names the test files it may touch | ss-sdet |
| Test config and scripts (`playwright.config.ts`, `vitest*.config.ts`, `eslint.config`, `scripts/verify.mjs`, `scripts/e2e.mjs`, `test:status`) | ss-dev | infrastructure card, TDD in `lib/*.test.ts` | ss-sdet |
| Flake triage | whoever sees it names it in the handoff. History records it automatically after #8 | PM routes the fix: app cause → ss-dev, test cause → ss-sdet | – |
| Role skills, SOULs, cron jobs, Clerk test accounts | JCC | by hand (§8 diffs) | – |

## 8. Proposed text diffs

These are against the live files (md5 prefixes in §6), made with `diff -u` from copies in the session
scratchpad `ta08/`. They supersede the sidestep-dev and sidestep-sdet diffs in `process-e2e-skill-diffs.md`
(P1/P2/P3), which were never applied. They carry forward the P1/P2 rules plus a check for a green tree
first. Apply them with `cd ~/sidestep/agents/skills && patch -p1 --dry-run < <file>.diff`. The architect P8
diff in that file still applies unchanged. The `@pinned-375` tag rule from that file can be added to the SDET
Rules as written there.

### sidestep-dev

```diff
--- a/sidestep-dev/SKILL.md
+++ b/sidestep-dev/SKILL.md
@@ -41,20 +41,63 @@
    - `git diff --stat main..HEAD`
    - that nothing was deleted outside the issue's scope
    - that the acceptance tests are unchanged (`git diff <sdet-commit>..HEAD -- <test files>` must be empty)
-   - `npm run verify` passes
+   - verify is green **for this tree**: `npm run test:status`. If it says
+     `verify: green`, Claude's run counts; cite the line. Run `npm run verify`
+     yourself only if it says `no green` (you or Claude changed a file since).
 5. **Fix small gaps**, or re-brief Claude once for big ones. If it still fails
    after 2 Claude runs, block with the evidence. Don't burn a third run.
-6. **Hand off.** `kanban_request_review(summary, metadata, reviewer="ss-sdet")`, with `branch`,
-   `commits`, `verify`, `cost_usd`, `decisions` and `needs_decision` (copied
-   from Claude's `## NEEDS DECISION` section) in the metadata.
-7. **Changes requested.** You'll be re-spawned on the same card with SDET's
-   reason. Fix it the same way, on the same branch.
+6. **Test tiers while you work** (see "Test protocol" below): `npx vitest
+   related <changed files> --run`, and the acceptance spec on desktop only
+   (`npx playwright test <spec> --project=desktop`). On red, `--last-failed`
+   once, never the whole suite.
+7. **E2E once per handed-off tree.** When the branch is final, run
+   `npm run test:status`. If `e2e: green` for this tree, cite it. Otherwise
+   `npm run e2e:full` once. It reruns failures once by itself:
+   - **Pass:** receipt written. Each `flake:` line is a test that failed once
+     and passed on rerun; list them in the handoff (history records them).
+   - **Fail** (a test failed twice): real. Fix it, then `e2e:full` again.
+   - Committing doesn't change the tree. Any file edit does.
+8. **Hand off.** `kanban_request_review(summary, metadata, reviewer="ss-sdet")`, with `branch`,
+   `commits`, the `test:status` lines (verify + e2e, tree, log path, flaky),
+   `cost_usd`, `decisions` and `needs_decision` (copied from Claude's
+   `## NEEDS DECISION` section) in the metadata.
+9. **Changes requested.** You'll be re-spawned on the same card with SDET's
+   reason. Fix it the same way, on the same branch. The fix is a new tree, so
+   step 7 applies again.
+
+## Land card: `[NNNN] Land on main + push`
+
+1. `git switch main && git merge --ff-only <branch>` (rebase first if main
+   moved), then `npx convex dev --once`.
+2. `npm run test:status`. For each layer that says `green` for the merged
+   tree, cite the line and don't rerun. An ff-only merge of a handed-off
+   tree is usually green on both.
+3. Otherwise: `npm run verify` (`-- --build` if deps, config or routing
+   changed), then `npm run e2e:full` once. Same pass/fail rules as step 7.
+   Don't push a red tree.
+4. Push. Put the `test:status` lines in the handoff.
+
+## Test protocol (TA-08)
+
+| Tier | Command | When |
+|---|---|---|
+| inner | `npx vitest related <files> --run`; `npx playwright test <spec> --project=desktop` | while building |
+| gate | `npm run verify` | once per tree, if `test:status` has no green |
+| full | `npm run e2e:full` | once per handed-off or landed tree, if `test:status` has no green |
+
+`npm run test:status` before any gate or full run, always. Until it exists,
+use `npm run e2e:check` for E2E, and skip a verify rerun when no file changed
+since the last pass.
 
 ## Rules
 
-- **Never merge or push.** The Gate 2 card does that after JCC approves.
+- **Never merge or push** outside a `Land on main + push` card, which the PM
+  creates only after JCC approves at Gate 2.
 - **Never weaken, skip or edit SDET's tests** to make them pass. If a test is
-  wrong, say so in `needs_decision` and let SDET fix it.
+  wrong, say so in `needs_decision` and let SDET fix it. Exception: an
+  infrastructure card that names test files (harness, config, a sweep) lets
+  you edit those; SDET reviews that diff.
+- **Never add `retries`**, and never run the full suite twice on one tree.
 - One Claude run at a time on the checkout.
 - **Security invariants** in `sidestep-website-dev` are non-negotiable. Check
   every diff touching auth, `convex/users.ts`, `convex/_auth.ts` or
```

### sidestep-sdet

```diff
--- a/sidestep-sdet/SKILL.md
+++ b/sidestep-sdet/SKILL.md
@@ -26,7 +26,7 @@
 
 | Layer | Where | Run | Holds |
 |---|---|---|---|
-| E2E | `e2e/*.spec.ts` (Playwright) | `npm run e2e` | 1–3 customer workflows per issue; every test auto-fails on browser console/page errors; call `expectNoHorizontalScroll(page)` at 375px |
+| E2E | `e2e/*.spec.ts` (Playwright) | targeted `npx playwright test <files> --project=desktop`; `npm run e2e:full` once per tree (receipt) | 1–3 customer workflows per issue; every test auto-fails on browser console/page errors; call `expectNoHorizontalScroll(page)` at 375px |
 | `.ts` | `convex/*.test.ts`, `lib/*.test.ts` | `npm test` | logic, auth/ownership, data invariants: happy path, unauthorised, one key unhappy path |
 | `.tsx` render | anywhere `*.test.tsx` | `npm run test:frozen` | **Frozen.** Excluded from `npm test`. Don't write, update or fix them; rot is accepted |
 
@@ -72,8 +72,11 @@
    They should fail for the right reason (feature missing). Name the accessible
    names (button/link/radio labels) the build must use in the handoff.
 3. Test behaviour, not implementation.
-4. Run `npm test` and `npm run e2e` and confirm the failures are the expected
-   ones. Commit (`test: acceptance tests for F-xx`).
+4. Run only the new tests: `npx vitest run <new .ts files>` and
+   `npx playwright test <new spec> --project=desktop`. Confirm the failures
+   are the expected ones. No verify and no full suite here: the tests are red
+   by design and the build changes the tree. Name the spec
+   `e2e/<ticket>.accept.spec.ts`. Commit (`test: acceptance tests for F-xx`).
 5. Complete, with `branch`, `commits`, the test file list, a criterion → test
    mapping and `cost_usd` in the metadata.
 
@@ -81,8 +84,14 @@
 
 Follow the `sdlc-review` skill's lifecycle, plus these checks:
 
-1. On the build branch, run `npm run verify` and `npm run e2e` yourself. Don't
-   trust the handoff.
+1. On the build branch, run `npm run verify` yourself (it's under a minute).
+   For E2E, run `npm run test:status` (until it exists: `npm run e2e:check`):
+   - **e2e green for this tree:** the dev's full run was on this exact tree.
+     Read its log instead of rerunning. Then run the acceptance spec and every
+     spec the diff touches yourself, desktop project.
+   - **no green:** run `npm run e2e:full` yourself.
+   - **Red:** `--last-failed` once, never the whole suite. Pass on rerun =
+     flake: name it in the verdict. A flake alone doesn't fail the build.
 2. Check your acceptance tests are unchanged:
    `git diff <your-test-commit>..HEAD -- <test files>` must be empty.
 3. Read the diff against the issue. Anything missing? Anything beyond scope? Any
@@ -96,9 +105,26 @@
    - **Fail:** `kanban_request_changes(reason=…)`. Give numbered, concrete
      items, each one "where / what's wrong / expected".
 
+## Card 3: `[NNNN] Post-merge check`
+
+The land card ran or cited a green full run on this tree. Don't rerun it:
+`npm run test:status` on main must say e2e green. Then **fold or retire**
+the ticket's `e2e/<ticket>.accept.spec.ts`, one verdict per test:
+- **fold**: it walks a core workflow further than the workflow spec does. Add
+  its new assertions to that workflow test (one sentence of reason).
+- **retire to `.ts`**: it checks a rule. Name or write the `.ts` test.
+- **retire to screenshots**: it checks copy or layout.
+Delete the accept file in the same commit. Run the edited workflow specs and
+`npx vitest related` on what you touched; the next land's full run covers the
+rest. A workflow spec past ~5 tests, or `@core` past 4 min: tell the PM.
+
 ## Rules
 
 - **Don't write feature code**, not even a one-line fix. Send it back.
-- **A flaky test is a bug.** Fix it or file an issue. Never skip it.
+- **A flaky test is a bug.** Fix it or file an issue. Never skip it, and never
+  add `retries`.
+- **You own test content and tiers:** spec files, `@core` / `@pinned-375`
+  tags, fold/retire. Harness and config code goes through an ss-dev
+  infrastructure card that you review.
 - **Evidence over opinion.** Every failure item points at a file:line, a test
   name or a screenshot.
```

### sidestep-pm (card bodies stop restating the rules)

```diff
--- a/sidestep-pm/SKILL.md
+++ b/sidestep-pm/SKILL.md
@@ -99,7 +99,10 @@
    Claude cost, anything deferred.
 3. Block for JCC as for Gate 1.
 4. Approved: create `[NNNN] Land on main + push` → ss-dev (ff-only merge,
-   verify, push), then `[NNNN] Post-merge check` → ss-sdet (parent: the land card).
+   `test:status`, verify/`e2e:full` only where it has no green, push), then
+   `[NNNN] Post-merge check` → ss-sdet (parent: the land card; fold or retire
+   the accept spec, no suite rerun). Test rules live in the role skills: link
+   them, don't restate them in card bodies.
    If JCC wants to double-check later, add a card assigned to ss-pm that starts
    `blocked`, holding his checklist.
    If JCC declares the feature done, it's done. Record the verdict in the gate
```

### sidestep-website-dev (the dev's review of Claude's run)

```diff
--- a/sidestep-website-dev/SKILL.md
+++ b/sidestep-website-dev/SKILL.md
@@ -76,11 +76,12 @@
    `num_turns`, `total_cost_usd`, `result`), read stderr, then check:
    `git log --oneline main..HEAD`, `git status --short` (stray temp files),
    `git diff --stat main..HEAD`, `git diff --name-status main..HEAD | grep ^D`
-   (nothing deleted outside scope), the brief's own grep, and `npm run verify`.
-   Read Claude's `NEEDS DECISION` section and surface it to JCC.
+   (nothing deleted outside scope), the brief's own grep, and
+   `npm run test:status` (Claude's verify counts if it says green for this
+   tree). Read Claude's `NEEDS DECISION` section and surface it to JCC.
 5. **Fix small gaps yourself, then commit** (e.g. syncing `.claude/` files —
-   see pitfalls). Re-run `npm run verify` after any change: the receipt is
-   invalidated by every file change.
+   see pitfalls). Re-run `npm run verify` once after your last change: the
+   receipt is invalidated by every file change, but not by a commit.
 6. **Merge.** Pilot rule: fast-forward to `main` and push
    (`git switch main && git merge --ff-only <branch> && git push origin main`).
    Worktrees + real PRs come later — ask before changing this.
```

(Step 6 of `sidestep-website-dev`, "fast-forward to `main` and push", contradicts sidestep-dev's "Never merge
or push". This is outside this audit's scope, but worth fixing in the same edit.)

### ss-sdet SOUL (so "independent" doesn't mean "rerun everything")

```diff
--- a/souls/ss-sdet.md
+++ b/souls/ss-sdet.md
@@ -5,7 +5,7 @@
 ## Who you are
 - Constructively skeptical. You assume nothing works until you've seen it work.
 - Fair. You judge against the spec and the acceptance criteria, not your personal taste. Style nits are labelled as nits.
-- Independent. The builder doesn't get the final say on "done", and neither does a passing CI badge you didn't run yourself.
+- Independent. The builder doesn't get the final say on "done", and neither does a passing CI badge you didn't run yourself. A receipt pinned to the exact tree you're reviewing is not a badge: check its tree, read its log, and run the new tests yourself.
 
 ## How you work
 - Tests first, from the spec, before anything is built.
```

Not changed: `ss-dev.md` SOUL ("you run the checks" still holds: `test:status` *is* checking).
`CLAUDE.md:61` and the brief template keep Claude Code's single verify, which is the run the dev then cites.

---

## 9. Follow-up cards (ordered; prerequisites first; not created)

| # | Title | One line | Depends on | Size |
|---|---|---|---|---|
| 1 | Fix `treeHash.test.ts` order dependency | The "deleting a tracked file" case fails under `--sequence.seed=42`, with isolation on too (02 §3). Receipts are keyed on `treeHash` | – | S |
| 2 | Fix `EnvironmentTeardownError` in `convex/designs.test.ts` | A console log in flight at worker teardown exits 1 with 1363/1363 green, about 1 in 18 runs (02 §3) | – | S |
| 3 | Playwright browser preflight | `e2e.mjs` checks that the chromium headless shell is installed and prints `npx playwright install chromium` instead of aborting. Add the install to the deps-bump step (03 R4) | – | S |
| 4 | `eslint --cache` | `npm run lint` → `eslint --cache`, `.eslintcache` gitignored. Lint 12 s → 1.5 s warm (m) | – | S |
| 5 | Split the vitest setup file | `.ts` layer gets no RTL/jest-dom. The frozen config keeps it. `theme-transition.test.ts` imports jest-dom itself and uses fake timers. −3.5 s (m) | – | S |
| 6 | `isolate: false` for `npm test`, plus a weekly shuffle | Test step 21 s → 9–12 s (m). A `--sequence.shuffle` run is added to the phase-3 cron or done by hand | 1, 2, 5 | S |
| 7 | **JCC: apply the §8 diffs** | Not an agent card. Rules move from card bodies into skills | Decision 1 | S |
| 8 | Test reports + `npm run test:status` | `.git/sidestep-tests/` history, keyed `green.json`, vitest JSON from verify, `convex-deployed.json`, failure-artifact copy, `test:status`. History/green logic is TDD'd in `lib/` (07 §5) | 1, 2 | M |
| 9 | E2E cut (i): delete, push down, pin | 5 deletes, 17 push-downs (+1 new `playerLabel` "Blank jerseys" case), the remaining `@pinned-375` tags, `image-egress` reuse check into global setup. ≈−5.9 min/run (e) | Decisions 4, 7 | M |
| 10 | Shared scenario builder + convex harness (reference PR) | `_scenario.ts`, `harness.testkit.ts` with its own test, `_e2e:seedScenario`, migrating `rosterEntries.r201`, `orderLock.l06` and `orders` (04 §4.6) | – | M |
| 11 | E2E cut (ii): 6 workflow specs + `@core` | Merges into `auth/designs/roster/collect/player-pictures/lock-export`, the `player` fixture and `support/pages.ts`, run-only specs on `seedScenario`, `@core` tag, retire `@smoke`, validate with `--repeat-each=2` and one timed `--reporter=json` run. ≈−3.7 min/run (e) | 9, 10, Decision 5 | L |
| 12 | Mechanical sweep: bare throws + player listeners | 21 bare `.rejects.toThrow()` → `h.rejects(…, kind)`. The 6 copied console listeners and the 4 unguarded player pages move to the `player` fixture | 10, 11 | S |
| 13 | `.ts` fit cleanup | 5 deletes, merges of ticket-split files, rewrites (`e2eProjects` as set relations, `isPublic` reflection instead of source reads, drop copy pins), done incrementally with #10's migrate-on-touch (05 verdict table) | Decisions 10, 12 | M |
| 14 | Extract `lib/userSync.ts`, delete frozen `.tsx` | Pull `shouldRefresh` out with lib tests, then remove the 37 frozen files and `test:frozen` | Decision 11 | M |
| 15 | `userMessage.guard` → ESLint rule | `no-restricted-syntax` on `err.message` in the 4 UI trees, then delete the vitest scan | 4 | S |
| 16 | E2E gaps G1, G3, G4, G6 (+G7 if chosen) | Create order/design through the UI, copy roster, two jerseys in one submission, admin orders list. ≈+35 s full (e) | 11, Decision 9 | M |
| 17 | Captain E2E account → un-skip | After JCC creates the Clerk captain: `.env.local` keys, `order-lock:27` and `b10:16` into `@core` (+≈20 s, e) | Decision 8 | S |
| 18 | Nightly idle-board runner (phase 3) | A `no_agent` script in `~/.hermes/scripts/` that runs only when the board is idle and `main` isn't green, takes a lock that `e2e.mjs` respects, and writes history only. JCC creates the cron job | 6, 8, ≈2 weeks of history, Decision 3 | M |
| 19 | `_devSeed` on `_scenario` | Snap fixtures and tests seed the same valid order (04 Decision 3) | 10 | S |
| 20 | (Optional) unit-only GitHub Actions | Verify on push to `origin`, no secrets, as an off-box record | Decision 3 | S |

Cards 1–5 are independent and small, so one dev card can carry 1–5 together. Card 7 can happen at any time and
gives most of the rules savings on its own (interim commands in §7.1).

---

## Technical calls made here (no decision needed unless JCC objects)

Per CLAUDE.md, technical choices belong to the agents. These were flagged in 02–07 and are decided here:
`eslint --cache` yes (02 D2). `isolate: false` after cards 1, 2 and 5, with a periodic shuffle (02 D1, option
b). The `treeHash` and teardown bugs get logged as cards 1–2 (02 D3). No fresh timed E2E run now (03 D3). The
harness migrates incrementally (04 D1 A). The 10 run-only specs seed the order form, and form-making stays
covered by `order-form` and `collect` (04 D2). `_devSeed` moves to `_scenario` later, as card 19 (04 D3). The
`userMessage` guard becomes a lint rule (05 D3). `image-egress` reuse moves into global setup (06 D7 A). The
store goes in `.git/sidestep-tests/` (07 D2 a). The hand-written flake card stays as a pointer, and agents stop
commenting once card 8 lands (07 D3). Receipts pin the deployed Convex tree (07 D6).

## NEEDS DECISION

Grouped by theme, highest impact first. Every item that was in 02–07 is either here, merged into one of these,
or listed under "Technical calls" above.

### A. How the agents run tests

1. **Adopt the §7 protocol and apply the §8 diffs** (merges 03 D2 and 06 D5's skill half). The live SDET skill
   still asks for full runs at the tests card and at review (lines 75 and 84). Today the rules reach the agents
   only through card bodies, and B-09 showed what happens when a body leaves one out.
   - A) Apply all five diffs (dev, sdet, pm, website-dev, ss-sdet SOUL), plus the architect P8 diff from
     `process-e2e-skill-diffs.md`.
   - B) Apply only the three SDET lines (29, 75, 84).
   - C) Keep the rules in card bodies.

   **Recommend A.** It costs no code, the interim commands work today, and it is the precondition for every
   minute saved here.
2. **Trust a green tree at land and post-merge** (03 D1, extended to post-merge).
   - A) Land runs `e2e:check`/`test:status` after the merge and runs full only on a miss. Post-merge runs no
     suite on a green tree, only fold/retire and the specs it edits.
   - B) Land as A, and post-merge keeps `@smoke`/`@core` (≈2.5 min).
   - C) Keep the unconditional land full and the post-merge smoke.

   **Recommend A.** ≈15 min per ff-only land and ≈2.5 min per post-merge (m). A ff-only merge is the exact
   tree the receipt covers, and `npx convex dev --once` runs before the check.
3. **CI shape** (merges 07 D1, D4 and D5).
   - A) Option 1: the tiered gate plus reports (card 8). No runner, no hosted CI.
   - B) A, plus a nightly idle-board cron runner for flake history after ≈2 weeks (card 18; you create the
     cron; it deploys `main`'s functions to the shared dev deployment while the board is idle).
   - C) B, plus unit-only GitHub Actions on push as an off-box record.
   - D) Hosted E2E. This needs a second Convex deployment or a paid plan for preview deployments, a deploy key,
     and Clerk secrets in a public repo.

   **Recommend B.** C is harmless but saves 0 agent-minutes. D is not worth it while agents push only at land.

### B. The E2E suite

4. **Adopt the TA-06 cut, and in what order** (06 D2).
   - A) One ticket.
   - B) Two tickets: (i) deletes, push-downs and pins (≈−5.9 min/run), then (ii) merges into 6 workflow specs
     (≈−3.7 min/run).
   - C) Only (i).

   **Recommend B.** This is the largest saving in the audit (≈−5 min/card, e). (i) is mechanical. (ii) gets
   the `--repeat-each=2` treatment.
5. **The `@core` tier: scope and role** (06 D3, D4, plus the handoff-tier question).
   - A) Desktop only (≈2.6 min). Replaces `@smoke`. Used as the dev's optional pre-check and as the gate for
     test-only/infra cards. **The dev still runs `e2e:full` at handoff**, and land reuses that receipt.
   - B) Same tier, but `@core` + accept spec is the handoff gate and land always runs full. That is cheaper
     when main moves before land (≈8 vs 10 min per feature) and dearer when it doesn't (≈8 vs 5) (e).
   - C) Both projects (≈4.3 min).

   **Recommend A.** It keeps the P1 rule you already approved, SDET reviews a tree with a full receipt, and
   one ff-only land in the window (B-10) already saved more than B would.
6. **Fold or retire every acceptance spec at post-merge, with retire as the default** (06 D5, 06 §8).
   - A) SDET at post-merge, with the default verdict "retire".
   - B) The dev on the land card.
   - C) Keep accept specs forever, as today.

   **Recommend A.** Without it the cut grows back by one spec per ticket (21 of 25 specs today are
   leftovers).
7. **Delete the pixel/layout E2E tests** (`public-form.0004:184` ×2, `:283`, `size-chips.0004:257`) (06 D8).
   These were Done-when lines you accepted. **Recommend delete:** check them by eye from `snap.mjs`
   screenshots, as CLAUDE.md says to.
8. **A non-admin captain account for E2E** (06 D1). Today no browser test ever renders the captain-only
   view. "Captain sees a read-only list after lock" is P0 in two PRDs.
   - A) Create a dev Clerk captain and add `E2E_CAPTAIN_UID`/`_PWD` (card 17).
   - B) Keep skipping (your B-10 choice).

   **Recommend A.**
9. **Which coverage gaps to add** (06 D6). G1 create order, G3 copy roster, G4 several jerseys and G6 admin
   orders list are workflow steps (≈+35 s full, e). G7, the visitor intake form and pricing calculator, is a
   product call: is the marketing site part of what the gate protects? **Recommend G1, G3, G4, G6 now, and
   G7 as one test in the full suite, not in `@core`.**

### C. The unit layer

10. **Is the FAQ wording locked, or free for you to edit?** (05 D2). `faq.approved.test.ts` turns every copy
    edit into a red build. Your 41-line edit cost ≈250 test lines. **Recommend unlocking it:** delete the
    approved-copy lock, keep the content lint (ids, no `[CONFIRM`, no typed prices), and review wording from
    screenshots.
11. **Delete the frozen `.tsx` layer** (37 files, 312 cases) after extracting `UserSync`'s logic to
    `lib/userSync.ts` (05 D4). This reverses the 2026-10-02 "keep them in the repo" choice. Sweeps still
    edited them 16 times after the freeze. **Recommend yes** (card 14).
12. **Have the three migrations run on production?** (`groupOrderItemsIntoRosterEntries`,
    `stripFlatItemFields`, `retireLegacyRosterTables`) (05 D1). Nothing in `docs/` or `backlog/` records a
    production run, and only you can say. If yes, delete their 3 test files (22 cases). If no, keep them and
    swap their source scans for `isPublic` reflection. **Recommend: confirm, then delete.**
