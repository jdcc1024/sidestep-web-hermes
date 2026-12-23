# TA-03: E2E timing and how often tests run, per card

Audit only, 2026-10-27. No tests, config, app code or agent profiles were changed, and no test runner was
started: no playwright, no vitest, no `npm run verify` (another agent was timing vitest in parallel). This
builds on `docs/architecture/process-e2e-audit.md` (the IMG-04 baseline) and
`docs/architecture/process-e2e-timed-run.md` (the 2026-10-24 timings).

Scripts, all read-only, are in the session scratchpad
`/tmp/claude-1000/-home-jdcc-sidestep-web-hermes/681c1701-8b03-4f9e-bcbe-0bf88b8ea12a/scratchpad/ta03/`:

| Script | Reads | Gives |
|---|---|---|
| `spec_top.py` | `process-e2e-timed-run/report.json`, `convex-run.tsv` | §1 per-spec minutes and `npx convex run` calls (each call matched to the test running when it started; offset −0.9 s, 231 of 232 calls inside a test) |
| `later_runs.py` | `.e2e-logs/*-full.json` and the 10-24 `report.json` | §1 per-spec minutes in every receipt run since 10-21 |
| `cmds.py` → `cmds.tsv` | `~/.hermes/profiles/{ss-dev,ss-sdet}/state.db` (`?mode=ro`), the `messages` table | every verify/E2E command the agents ran, with start time, wall time and exit code |
| `cards.py` | numbers copied from the sources above | §2 totals |

**Board DB note.** `~/.hermes/kanban.db` is an empty board (0 `task_runs`). The live board is
`~/.hermes/kanban/boards/sidestep/kanban.db`, and every run id below comes from that file (opened `?mode=ro`).
Claude Code's own commands inside each build come from `~/.claude/projects/-home-jdcc-sidestep-web-hermes/*.jsonl`
(PROC-01 `98821187…`, B-09 `175392e4…`, B-10 `e14f8122…`).

## Verdict

- **The receipt (P1/P2) cut full runs per feature from 7 to 2, and stopped full reruns on red.** IMG-04 had 6
  full runs in build and review, plus 1 at land. B-09 and B-10 had 2 each. Flakes now cost a 15–26 s
  `--last-failed` rerun, not a 26-minute full one. E2E time per feature went from 178 min (IMG-04 build and
  review, audit §1) to **35 min (B-10, whole lifecycle)** and **51 min (B-09)**. IMG-04 was a larger change
  that broke 23 specs, so the minutes overstate the effect. The full-run count is the fair comparison.
- **The suite has not grown much since the 10-24 timing.** A full run is 14.3 min now (median of the last 4
  receipts) against 12.8 min on 10-24. The +1.2 min is `design-files.b09` (new, now the 2nd most expensive
  spec). `admin-gate.b10` adds 0 min, because both of its tests skip without a captain account. **No fresh
  run is needed.** The only unmeasured number is b09's seed-call count (estimate in §1).
- **Repeats still come from four places** (§3), in order of cost:
  1. the **land card runs `e2e:full` even when the tree already has a receipt** (B-10: 15.1 min on the same
     tree `63876c3f7e07` that the dev's receipt covered);
  2. a **dev full run on a branch that is rebased before land**, so land has to run full again (B-09: 19.3 +
     14.7 min). This one is by design;
  3. **re-running the acceptance spec at every step** (B-09: 11 targeted runs, 14.2 min, about one full run);
  4. **environment noise**: the Next.js `SecurityFatalError` nudge failed the first `verify --build` at 2 lands,
     a missing Playwright browser aborted one full run, and 2 DNS flakes.
- **The PROC-01 rules aren't in the role skills.** `~/sidestep/agents/skills/sidestep-dev/SKILL.md` (last edited
  10-03) has no E2E rule. `sidestep-sdet/SKILL.md` (10-05) still says "Run `npm test` and `npm run e2e`"
  (line 75, tests card) and "run `npm run verify` and `npm run e2e` yourself" (line 84, review). Today the
  rules reach the agents only through the PM's card bodies (run 280: "Q2 (apply the skill diffs) is still open
  with JCC, so the new cards spell out the new rules in their bodies"). The B-09 rework card says "Follow the
  PROC-01 E2E rules now in your skill". That is wrong: the rules are not in the skill.

---

## 1. Which specs cost the most

### Top 15 by duration, 10-24 timed run (the only run with seed-call timing)

Source: `spec_top.py` over `process-e2e-timed-run/report.json` (76 tests ran, 12.83 min summed) and
`convex-run.tsv` (232 calls). Minutes are both projects added together.

| # | Spec | Tests (desk+mob) | Min/run | Share | `convex run` calls | Of which min | Calls/test |
|---|---|---|---|---|---|---|---|
| 1 | public-form.0004 | 14 (7+7) | 2.88 | 22.4% | 50 | 1.09 | 3.6 |
| 2 | size-chips.0004 | 7 (7+0) | 0.89 | 7.0% | 20 | 0.40 | 2.9 |
| 3 | captain-image-presets.img01 | 4 (2+2) | 0.88 | 6.9% | 21 | 0.54 | 5.2 |
| 4 | order-form-sizes.r205 | 4 (2+2) | 0.88 | 6.9% | 7 | 0.18 | 1.8 |
| 5 | stored-preview.img03 | 4 (2+2) | 0.85 | 6.6% | 6 | 0.12 | 1.5 |
| 6 | image-egress.img02 | 2 (1+1) | 0.73 | 5.7% | 18 | 0.43 | 9.0 |
| 7 | retire-flat-fields.r203 | 4 (2+2) | 0.67 | 5.3% | 10 | 0.20 | 2.5 |
| 8 | preview-only.img04 | 4 (2+2) | 0.59 | 4.6% | 12 | 0.24 | 3.0 |
| 9 | public-form.0004-lightbox | 2 (2+0) | 0.47 | 3.7% | 10 | 0.24 | 5.0 |
| 10 | image-previews.0004 | 2 (1+1) | 0.45 | 3.5% | 10 | 0.24 | 5.0 |
| 11 | proxy-gate.u02 | 4 (2+2) | 0.43 | 3.3% | 5 | 0.11 | 1.2 |
| 12 | order-list-players.r202 | 3 (3+0) | 0.40 | 3.1% | 6 | 0.12 | 2.0 |
| 13 | order-form-player | 2 (1+1) | 0.38 | 3.0% | 4 | 0.08 | 2.0 |
| 14 | paste-ordered-by.0004 | 3 (3+0) | 0.36 | 2.8% | 7 | 0.14 | 2.3 |
| 15 | original-download.img05 | 2 (1+1) | 0.31 | 2.4% | 8 | 0.18 | 4.0 |
| | 8 others | 15 | 1.66 | 12.9% | 34 | | |

By seed calls, the order is: public-form.0004 50, img01 21, size-chips 20, img02 18, img04 12, then
image-previews, lightbox and r203 at 10 each (`spec_top.py`, "by calls"). The slowest single tests are
`image-egress.img02:69` (22.2 s desktop, 21.8 s mobile; 9 seed calls), `order-form-sizes.r205:126` mobile
(17.7 s) and `captain-image-presets.img01:59` desktop (15.9 s). Four of the next ten slowest tests are in
`public-form.0004` (:116, :147, :223, each 14–16 s).

### Specs added since 10-24, and whether the data is stale

`/usr/bin/git log --since=2026-10-24 -- e2e/` shows only two commits that add specs: `bd1885c`
(`design-files.b09.spec.ts`, 3 tests) and `ad9056c` (`admin-gate.b10.spec.ts`, 1 test). Nothing else in
`e2e/` changed apart from 4 lines in `e2e/support/convex.ts` (`deleteOriginal`).

Every receipt run since 10-21 already timed these specs (`later_runs.py` over `.e2e-logs/*-full.json`):

| Run (`.e2e-logs/`) | Wall | Tests ran | b09 min | b10 | Note |
|---|---|---|---|---|---|
| 10-24 timed (`report.json`) | 13.1m | 76 | not yet in the suite | not yet in the suite | |
| `20261024T224142Z-bfcf754b7c90` (B-09 land) | 14.7m | 82 | 1.27 | not yet in the suite | |
| `20261025T192803Z-c252a4001d19` (Tailscale land) | 14.5m | 82 | 1.16 | not yet in the suite | |
| `20261025T200849Z-63876c3f7e07` (B-10 build) | 15.3m | 82 | 1.20 | 2 skipped | 1 flake |
| `20261026T044438Z-63876c3f7e07` (B-10 land) | 14.8m | 82 | 1.21 | 2 skipped | 1 flake |

- **`design-files.b09`: 1.2 min/run (median of 4), 6 tests, rank 2 behind public-form.0004 (2.88).** The
  other specs' minutes are within ±0.1 of 10-24, apart from one-off flake runs (img03 1.52 in run
  `200849Z`, portal.smoke 0.47 in `044438Z`). The median-of-4 top 15 has the same specs and order as the
  10-24 table, except that b09 is at #2, img03 and img01 move up to #3 and #4, and size-chips drops to #5.
- **Seed calls for b09 are unmeasured** (no `npx` shim in receipt runs). Counted statically from the spec
  (lines 32–107 plus `attachFile`'s `makePreview` at `e2e/support/convex.ts:184` and the fixture cleanup):
  5 + 7 + 6 = **18 calls per project, about 36 per run**, with 6 of them `makePreview` (median 2.19 s on
  10-24). At the 10-24 medians that is about 0.8 of its 1.2 min. **Estimate only.**
- **`admin-gate.b10`: 0 min.** Its one test is captain-gated (`test.skip(!captainConfigured())`, line 11), and
  JCC chose to keep skipping (Q2 B, card t_c925ef22). That is why the skipped count went from 6 to 8.

The suite total moved from 12.8 to 14.3 min (+12%). b09 accounts for all of it. **I judge the 10-24 data
still valid. No fresh run is recommended.**

---

## 2. How often tests run: per card, since PROC-01's receipt existed

PROC-01's receipt script was committed on its branch on 10-21 at 09:46 (`e44d2dc`). It reached `main` in land
run 288 (10-24 04:01–04:18, `690019a`, tree `e8fb4219d96b`). The table covers every board run from the
PROC-01 build (276) to the last card on the board (309) that ran a test command. The two IMG-04/05 rows
(271, 273) are the last pre-receipt land and post-merge, kept for contrast.

Sources, per column:
- **Verify:** `npm run verify` / `verify -- --build` calls in `cmds.tsv`, plus the one `npm run verify` that
  Claude Code ran inside each build (transcripts above). Commands the security scanner `BLOCKED` before they
  ran are left out.
- **Full / `--last-failed`:** wall time from each `.e2e-logs/*-full.log` / `-rerun.log` Playwright summary
  line. For the two pre-receipt full runs (271, 292) it comes from `process_manage` exit times in `cmds.tsv`
  and `~/sidestep/logs/2026-10-24-B-09-rework-e2e-full.log` ("111 passed (19.3m)").
- **Targeted / smoke:** wall time of each command in `cmds.tsv` (start to tool result). That is an upper bound
  where the command also ran lint or typecheck.

| Run | Card | Issue | Agent | Step | Verify (n, min) | Full (n, min) | `--last-failed` | Targeted spec (n, min) | Smoke | Why each full ran |
|---|---|---|---|---|---|---|---|---|---|---|
| 271 | t_f55201c5 | IMG-04+05 | ss-dev | land | 1, 1.2 | 1, 19.0 | – | – | – | pre-receipt: `npm run e2e` on the merged tree |
| 273 | t_20dd2803 | IMG-04+05 | ss-sdet | post-merge | – | – | – | 2, 1.4 (throwaway eye-check spec) | – | |
| 276 | t_724966d5 | PROC-01 | ss-dev | build | 2, 1.4 (Claude 1, dev 1) | 2, 32.2 | 2, 0.8 | – | – | #1 deliberately failing throwaway spec (Done-when 1 evidence), 16.2m; #2 the handoff receipt, 16.0m, 2 flakes |
| 277 | t_724966d5 | PROC-01 | ss-sdet | review | 1, 0.7 | – | – | – | – | `e2e:check` matched after SDET removed its own probe file |
| 278 | t_00065e01 | P7 lightbox | ss-sdet | tests+build | – | – | – | 5, 8.0 | – | none ("I haven't run the full e2e:full on this commit") |
| 284 | t_66516b96 | B-09 | ss-sdet | acceptance tests | – | – | – | 3, 3.9 (b09, desktop) | – | |
| 285 | t_a2a09abe | B-09 | ss-dev | build | 2, 1.5 (Claude 1, dev 1) | – | – | 3, 3.8 (incl. `--repeat-each=3`) | – | none: the branch was cut from `3dde8cb`, before `scripts/e2e.mjs` existed |
| 286 | t_a2a09abe | B-09 | ss-sdet | review | 1, 0.8 | – | – | 1, 2.6 (`--repeat-each=2`) | – | |
| 288 | t_26065634 | PROC-01 | ss-dev | land | 2, 1.9 | 1, 13.0 | – | – | – | new tree (lightbox commit after the dev's receipt). Verify #1 failed on the Next.js `SecurityFatalError` nudge |
| 289 | t_0b73a73b | PROC-01 | ss-sdet | post-merge | – | – | – | – | 1, 2.4 | |
| 292 | t_ee879a74 | B-09 | ss-dev | build (rework) | 2, 1.5 (same tree, around a commit) | 1, 19.3 (plain `playwright test`, 122 tests, no receipt) | – | 2, 2.0 | – | `e2e:full` failed at once (no script on the branch), so the dev ran the old full suite (pre-P3 mobile scope) |
| 293 | t_ee879a74 | B-09 | ss-sdet | review (rework) | 1, 0.8 | – | – | – | – | |
| 294 | t_7f0d873c | B-09 | ss-dev | land | 2, 1.8 | 1, 14.7 | – | – | – | new tree (rebased onto `690019a`). Verify #1 failed on the Next.js nudge again |
| 296 | t_8eb7dac3 | B-09 | ss-sdet | post-merge | – | – | – | 2, 1.9 (b09 + throwaway) | 1, 2.6 | |
| 299 | t_390d2cd2 | Tailscale | ss-dev | land | 1, 0.9 | 2, 14.8 | – | – | – | #1 aborted in global setup after 0.3m: `chromium_headless_shell-1248` missing after the deps bump (`20261025T192639Z` log); #2 14.5m |
| 303 | t_af4d7ca9 | B-10 | ss-sdet | acceptance tests | – | – | – | 2, 1.0 | – | |
| 304 | t_3b9d568d | B-10 | ss-dev | build | 3, 1.9 (Claude 1, dev 2 on the same tree) | 1, 15.3 | 1, 0.3 | – | – | handoff receipt, tree `63876c3f7e07`, 1 flake (`order-lock:110` mobile, `ERR_NAME_NOT_RESOLVED`) |
| 305 | t_3b9d568d | B-10 | ss-sdet | review | 1, 0.7 | – | – | 1, 0.4 (order-lock) | – | `e2e:check` = match, so no full |
| 308 | t_1f3167fe | B-10 | ss-dev | land | 1, 1.0 | 1, 14.8 | 1, 0.3 | – | – | **same tree `63876c3f7e07` as run 304's receipt** (ff-only, no rebase). The card said "`npm run e2e:full` once … (PROC-01: land runs FULL)". 1 flake (img01:102 desktop, DNS) |
| 309 | t_c925ef22 | B-10 | ss-sdet | post-merge | – | – | – | 3, 0.8 (b10 + 2 throwaway) | 1, 2.4 | |

Cards with no test command in this window (no row): the PM gates, architect issue cards, run 275 (PROC-01
tests: vitest only, about 0.3 min), 301 (preview script, no tests) and 300 (advisory triage).

### Totals (`cards.py`)

| Scope | Verify runs | E2E runs (full + rerun + targeted + smoke) | Test-minutes | Of which full-suite min |
|---|---|---|---|---|
| 18 board runs (276–309) on 14 cards | 19 (14.9 min) | 38 (157.3 min) | 172 | 124 (9 full runs) |
| **Per card (14)** | 1.4 | 2.7 | **12.3** | 8.9 |
| B-10, whole lifecycle (5 cards) | 5 (3.6 min) | 11 (35.3 min) | 38.9 | 30.1 (2 full) |
| B-09, whole lifecycle incl. rework (6 cards) | 8 (6.4 min) | 14 (50.8 min) | 57.2 | 34.0 (2 full) |
| PROC-01 build + review + land + post-merge | 5 (4.0 min) | 6 (48.4 min) | 52.4 | 45.2 (3 full, 1 deliberately failing) |

On average that is **4.1 test runs and 12.3 test-minutes per card**, and about 16–22 runs and 39–57 minutes per
bug from tests card to post-merge. Full-suite runs are 9 of the 57 runs but 72% of the minutes.

### By agent and step (board runs 276–309)

| Agent, step | Test runs | Minutes | Full runs (min) |
|---|---|---|---|
| ss-dev, build (incl. rework) | 21 | 80.1 | 4 (66.9) |
| ss-dev, land | 12 | 63.2 | 5 (57.3) |
| ss-sdet, post-merge | 8 | 10.1 | 0 |
| ss-sdet, tests+build (P7 lightbox) | 5 | 8.0 | 0 |
| ss-sdet, review | 6 | 6.0 | 0 |
| ss-sdet, acceptance tests | 5 | 4.9 | 0 |

SDET has run **no full suite since PROC-01** (review relies on `e2e:check`, post-merge on smoke). All 9 full runs
were ss-dev's: 4 at build and 5 at land.

---

## 3. Did the receipt cut repeats? Where they still come from

### Against the IMG-04 baseline (`process-e2e-audit.md` §1, §3)

| | IMG-04 (10-20, pre-receipt) | B-10 (10-25, receipt) | B-09 (10-24, mixed) |
|---|---|---|---|
| Full runs, build + review | 6 (dev 4, SDET 1 + full reruns) | 1 | 1 (rework, no receipt) |
| Full runs incl. land | 7 (IMG-04+05 land shared, run 271) | 2 | 2 |
| Full reruns caused by a flake | 3 (r2 full #2, #3 and the SDET 3-file rerun: 66 min) | 0: 2 flakes, each 15–20 s `--last-failed` | 0 |
| Minutes per full run | 24.7–36.6 | 14.8–15.3 | 14.7–19.3 |
| E2E minutes | 178.3 (build + review only) | 35.3 (whole lifecycle) | 50.8 (whole lifecycle) |
| SDET full runs | 1 in review (26.7m) + rerun | 0 (`e2e:check` match) | 0 |

**Yes, it cut them.** Full runs went from 7 to 2 per feature. P2 turned every flake into a rerun under 30 s
(`.e2e-logs/*-rerun.log`: 21.8 s, 25.9 s, 15.2 s, 19.4 s). P1 removed SDET's review and post-merge full runs.
Each full run is also about 40% shorter, from P3 (−20 mobile tests), the P7 lightbox cut and the end of the
10-20 Clerk slowdown (timed-run §4).

### Remaining repeats, by cost

| # | Source | Where seen | Cost | Who / which step | Avoidable? |
|---|---|---|---|---|---|
| R1 | **Land runs `e2e:full` on a tree that already has a matching receipt** | B-10 land (run 308): tree `63876c3f7e07` = run 304's receipt. Main hadn't moved, so the merge was ff-only with no rebase | **15.1 min** (one full run, plus its own flake rerun) | ss-dev, land. Triggered by the land card body ("PROC-01: land runs FULL") and the PROC-01 diagram (`dev FULL ─ … ─ land FULL`) | Yes: `e2e:check` first, and run full only on a mismatch. **Needs decision (below)** |
| R2 | **A dev full run on a branch that gets rebased**, so land must run full again | B-09: rework full (19.3 min, run 292) then land full on the rebased tree (14.7 min, run 294). PROC-01: dev receipt on `38cbc…`, then the lightbox commit, then land on `e8fb…` | 1 full run per feature whenever main moves between build and land | ss-dev, build → land | By design under P1 (the land tree is the one that ships). B-09's extra cost came from a pre-receipt branch running the old 122-test suite with no receipt |
| R3 | **Acceptance spec re-run at every step** | B-09: 11 targeted runs, 14.2 min (tests ×3 3.9, build ×3 3.8, review `--repeat-each=2` 2.6, rework ×2 2.0, post-merge 1.9). B-10: 6 runs, 2.2 min | about one full run on a 6-test spec; small on a 1-test spec | ss-sdet tests, ss-dev build, ss-sdet review and post-merge (each card body asks for the spec) | Partly. `--repeat-each` is deliberate flake probing. Post-merge throwaway `zz-postmerge` specs exist only to take screenshots |
| R4 | **Environment failures** | Next.js `SecurityFatalError` nudge failed the first `verify --build` at the PROC-01 and B-09 lands (state.db msg 5134, 5283); `chromium_headless_shell-1248` missing after the 10-25 deps bump (Tailscale land); `ERR_NAME_NOT_RESOLVED` flakes in runs 304 and 308 (flake log t_678ad8f6) | about 2 min verify, 0.3 min aborted E2E, 0.6 min reruns | ss-dev, land | Nudge fixed by Next 16.4.3 (`00e005c`). Browser install: add `npx playwright install` to the deps-bump step |
| R5 | **verify re-run on an unchanged tree** | B-10 build: Claude's verify, then the dev's at 13:03 and again at 13:24, with no file change between them; B-09 rework: twice around a commit (the commit doesn't change the tree) | 0.6–0.8 min each, about 1.5 min per feature | ss-dev, build | Yes: `.verify-receipt.json` already proves it. Cheap, so low priority |

Land-step full runs are 57 of the 124 full-suite minutes in the window (ss-dev land row above). R1 is the
only repeat among them that is pure waste.

### Why the rules are fragile

The skill diffs in `docs/architecture/process-e2e-skill-diffs.md` were never applied (see Verdict). Every rule
the agents followed came from the card body the PM wrote. Where a body said less, the agents improvised:

- B-09 build (t_a2a09abe) only said "`verify` is green". The dev ran no full suite, and SDET's review ran none
  either.
- B-09 rework (t_ee879a74) said "Follow the PROC-01 E2E rules now in your skill". The dev tried `e2e:full`,
  found no script on the branch, and fell back to a 19.3-min plain full run that couldn't produce a receipt.

If the SDET skill's live text were followed literally ("`npm run e2e` yourself" on review, `npm run e2e` on the
tests card), each feature would get back 1–2 full runs (about 15–30 min).

---

## NEEDS DECISION

1. **Land when the tree already has a receipt (R1).** Options:
   - A) The land card runs `npm run e2e:check` after the merge. On a match (ff-only, no rebase) it reads the
     receipt's log instead of running full. On a mismatch it runs `e2e:full` as today.
   - B) Keep the unconditional land full.

   **Recommend A.** It saves one full run (about 15 min) on every land where main hasn't moved (B-10). It is
   the same tree-hash rule SDET's review already trusts, and post-merge smoke still checks the push. The
   receipt doesn't cover a Convex dev deployment that changed in between (PROC-01 Risks). The land card already
   runs `npx convex dev --once` from main, so keep that step before the check.
2. **Apply the role-skill diffs (Q2 at gate t_ef5cac86, still open per run 280).** Options:
   - A) JCC applies `process-e2e-skill-diffs.md`, amended with 1A if approved.
   - B) Keep the rules in card bodies only.

   **Recommend A.** The live SDET skill still asks for full runs, and the B-09 cards show what happens when a
   body leaves a rule out. This feeds TA-08's new test protocol.
3. **Fresh timed E2E run:** not needed (§1). The only unmeasured number is b09's seed calls (estimated at
   about 36 per run). No decision unless JCC wants b09 measured before P4a/P4b.
