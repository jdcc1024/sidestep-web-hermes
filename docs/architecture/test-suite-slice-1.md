# Test-suite slice 1: design note (TA-08 → issues, PROC-02 folded in)

Card t_80a7acd2, 2026-11-03. Inputs: [`test-suite-audit.md`](test-suite-audit.md) (TA-08) and
`test-audit/01…07`, `backlog/PROC-02-…` (now `backlog/TS-03-…`), and
[`process-e2e-skill-diffs.md`](process-e2e-skill-diffs.md) (the 10-26 set). JCC, #office-hours thread
1567201515951751291: "Q2. A" (the audit is the evidence, the speed check is retired, ≤ 6 issues with PROC-02
folded in) and "Q3. A" (one merged set of skill diffs, not two).

**(m)** = measured, with the source named. **(e)** = estimated with TA-08 §2.4's method: the full-E2E bucket is
`(124 − 15.1) / 14 = 7.78 min` per card at 14.3 min wall, scaled by the new wall time.

## Decision

**Slice 1 is 4 issues plus one text change JCC applies by hand. Expect about $19 of Claude in total, and a card
goes from 12.3 to about 5.5 test-minutes (e). No test loses coverage without a named `.ts` test taking it over.**

| Order | Id | Title | Blocked by | Size | Claude (dev + SDET) |
|---|---|---|---|---|---|
| 0 | — | **JCC applies the merged skill diffs** (one command, below) | — | text | $0 |
| 1 | [TS-01](../../backlog/TS-01-e2e-cut-push-down-delete-pin.md) | E2E cut (i): 17 push-downs, 5 pixel deletes, pins, img02 → global setup | — | M | $1.5 + $3 |
| 2 | [TS-02](../../backlog/TS-02-unit-layer-flakes-and-levers.md) | Unit layer: fix the treeHash order bug and the teardown false red, then eslint cache, lean setup, no isolation | — | S | $1.5 + $1.5 |
| 3 | [TS-03](../../backlog/TS-03-e2e-seed-spawn-and-flake-waits.md) | (was PROC-02) seed spawns without npx, async cleanup queue, the three flake waits | TS-01 | S | $2 + $2.5 |
| 4 | [TS-04](../../backlog/TS-04-test-reports-and-status.md) | Test reports + `npm run test:status`, plus the Playwright browser preflight | TS-02 | M | $4 + $3 |
| | | | | **Total** | **$9 + $10 ≈ $19** |

```
JCC applies diffs ──► agents follow the protocol now (interim commands: e2e:check, "no file changed")
TS-01 ──► TS-03                         (both edit public-form.0004.spec.ts)
TS-02 ──► TS-04                         (green records mean nothing while verify has a 1-in-18 false red)
```

One card runs at a time (`max_in_progress: 1`), so the order is TS-01, TS-02, TS-03, TS-04. TS-01 goes
first because it makes every later card's full run about 6 min cheaper, and it needs no other card.

### Per-card test-minutes, before → after (e, except the first row)

| After | Full E2E | Other E2E | Verify | **Per card** | How |
|---|---|---|---|---|---|
| today | 8.9 | 2.4 | 1.06 | **12.3 (m)** | TA-03 §2, 14 cards |
| skill diffs applied | 7.8 | 1.4 | 0.75 | **≈ 9.9** | TA-08 §2.4 "rules only" (R1, half of R3, R5) |
| + TS-01 (wall 14.3 → 8.4) | 4.6 | 1.4 | 0.75 | **≈ 6.7** | 7.78 × 8.4 / 14.3 |
| + TS-02 (verify 37 → 16 s) | 4.6 | 1.4 | 0.32 | **≈ 6.3** | 02 §5 |
| + TS-03 (wall 8.4 → 7.0) | 3.8 | 1.4 | 0.32 | **≈ 5.5** | P4a+P4b 2.4 min × 8.2/14.1 test-min left after the cut = 1.4 |
| + TS-04 | 3.8 | 1.4 | 0.32 | **≈ 5.5** | It makes the "rules" row mechanical rather than cutting more: lookups replace judgement, plus an automatic flake log |

Slice 2 (the merges and the workflow specs, TS-06) takes the full-run wall from about 7 to about 4 min, for
**about 5.5 → 3.9 per card**. TA-08's 4.4 is the same end state without PROC-02. The "rules" row is TA-08's
figure, which counts the small R5 saving from reports. The interim commands in the diffs get about the same.

**What was considered for slice 1 and why this order**

| Option | Per card after | Risk | Verdict |
|---|---|---|---|
| **A. Rules + TS-01 + unit + PROC-02 + reports** (this slice) | ≈ 5.5 | Low: deletes and tags, test-only edits, config levers each measured on this box | **Picked** |
| B. PM's suggestion: rules + TA-08 cards 1–5 (two bug fixes, preflight, eslint cache, setup split) + PROC-02 | ≈ 8.2 | Lowest: nothing deleted | Rejected as the *whole* slice: it leaves the biggest lever (the cut, −3.2 min/card) for later, while the push-downs are as safe as the config levers. Every row in TS-01 names the `.ts` test that keeps the rule. Its parts are all here: cards 1, 2, 4, 5 (+6) are TS-02, and card 3 is in TS-04 |
| C. Also do the merges and workflow specs (TS-06) now | ≈ 4.0 | Medium: rewrites 12 tests, and needs the harness card first | Rejected for slice 1: it doesn't fit in ≤ 6 one-run issues together with the harness, and a red run of rewritten tests is hard to read |

**PROC-02 is kept in full, not dropped.** TA-08 supersedes none of it: P4a/P4b still save ≈ 1.4 min a run
on the cut suite, and P5 b–d fix tests that survive the cut. The file was renamed (`git mv`) to
`backlog/TS-03-…`, so there's one spec, not two. The only content changes are that Done-when 1 measures per
call (so TS-01's count change can't break it) and that the build waits for TS-01.

## Merged skill diffs (JCC applies; agents never edit skills)

`docs/architecture/test-protocol-skill-diffs/`, one file per touched file. Each one is `diff -u` against the
live file in `~/sidestep/agents/` (md5 prefixes below, the same as TA-08 §6 and the 10-26 set), and they all
apply from one directory with `-p1`:

| File | Combines |
|---|---|
| `sidestep-dev.diff` | TA-08 §8 dev, plus from 10-26: "Breaks on purpose" rule (P8), the flake-log card until `test:status` exists, "no retries" wording; plus `npx playwright install chromium` after a deps bump on the land card |
| `sidestep-sdet.diff` | TA-08 §8 SDET (targeted runs, review reads the receipt, post-merge fold or retire), plus from 10-26: step 4 "Breaks on purpose" (P8), the `@pinned-375` rule (P3), the flake-log card (P2), the "including uncommitted files" note and the exact touched-specs command at review |
| `sidestep-architect.diff` | 10-26 P8, unchanged (byte-identical hunks) |
| `sidestep-pm.diff` | TA-08 §8 PM (land and post-merge card bodies link the skills instead of restating them) |
| `sidestep-website-dev.diff` | TA-08 §8, plus the fix TA-08 flagged: step 6 "Merge" now says "only on a `Land on main + push` card after Gate 2", so it no longer contradicts sidestep-dev |
| `ss-sdet-soul.diff` | TA-08 §8 SOUL line (kept: without it "independent" reads as "rerun everything") |

**Conflicts resolved (10-26 vs TA-08):** TA-08 wins on what each step *runs*. The 10-26 land card ran
`e2e:full` unconditionally, and post-merge ran `@smoke`. Both now trust a green tree (TA-08 Decision 2A), so
**applying these diffs also adopts that change** to the rule JCC approved on 10-21. That's why it is
needs_decision 1 below and not a silent technical call. Everything else in the 10-26 set is carried
forward unchanged.

**The one command** (it dry-runs first, then applies only if every hunk fits):

```bash
cd ~/sidestep/agents && D=~/sidestep-web-hermes/docs/architecture/test-protocol-skill-diffs && cat $D/*.diff | patch -p1 --dry-run && cat $D/*.diff | patch -p1 && git -C ~/sidestep commit -m "agents: TA-08 test protocol skill diffs (t_80a7acd2)" -- agents/skills agents/souls
```

**Proof**, run against a copy in `$TMPDIR/ts-slice1/proof` (live files untouched), 2026-11-03:

```
== live md5 at proof time
2e060f39969b  skills/sidestep-dev/SKILL.md
6e239e02735a  skills/sidestep-sdet/SKILL.md
fe8bd078d161  skills/sidestep-architect/SKILL.md
6a48f3d07ce5  skills/sidestep-pm/SKILL.md
b79670661944  skills/sidestep-website-dev/SKILL.md
cb9ac2331139  souls/ss-sdet.md
== dry run
checking file skills/sidestep-architect/SKILL.md
checking file skills/sidestep-dev/SKILL.md
checking file skills/sidestep-pm/SKILL.md
checking file skills/sidestep-sdet/SKILL.md
checking file skills/sidestep-website-dev/SKILL.md
checking file souls/ss-sdet.md
exit=0
== real apply on the copy, then compare to the intended result
exit=0
copy == intended result
== re-apply guard
Reversed (or previously applied) patch detected!  Skipping patch.
```

**Amended 2026-12-07** (JCC's T2 condition): `sidestep-dev`, `sidestep-sdet` and `sidestep-website-dev` diffs
and TS-04 changed per [`trust-last-green-check.md`](trust-last-green-check.md), which holds the new proof.

The re-apply guard shows that running the command twice fails at the dry run and changes nothing. The 10-26
files in `~/sidestep/docs/gates/process-e2e-skill-diffs/` are superseded by these and shouldn't be applied
on their own: after this set, they'd fail as "previously applied" or conflict.

## Security review

Every slice-1 issue is test or tooling code with no public Convex function, no schema change and no auth
path. The two places that matter:

- **The `^dev:` deployment guard** (`e2e/support/convex.ts:30`) is the only thing that stops E2E seed and
  cleanup calls from writing to another deployment. TS-03 adds an async spawn path, and TS-04 adds
  `convex:push`. Both issues make "refuse a non-`dev:` `CONVEX_DEPLOYMENT` before spawning" a review check.
- **The TS-04 report store** holds test names, paths, durations and log paths. Its writers never serialise
  `process.env`, and `test:status` passes its one optional argument to `git rev-parse` as argv, not as a
  shell string.
- TS-01 removes `preview-only.img04:94`'s websocket scan for the original's id. The `.ts` replacement checks
  `orderForms.getPublic`, which is the only query the player form subscribes to
  (`components/run/PublicOrderForm.tsx:101`). If a later change adds a second subscription to `/run`, that
  query needs the same payload test. The note is in TS-01's table.

## Risks and what to watch

| Risk | Mitigation |
|---|---|
| A push-down drops a check the `.ts` test doesn't really hold | TS-01's table names the test for every row (all 18 files checked to exist at 53433b1). Done-when 2 diffs `--list` before and after, row by row |
| `isolate: false` leaks state between files | TS-02 ships it only if three shuffle seeds and 20 plain runs pass. Otherwise isolation stays on and #5 moves to slice 2 |
| The interim rules ("skip verify if no file changed") rely on agent judgement until TS-04 | TS-04 is in this slice. Until it lands, the dev cites `git status --short` and the time of Claude's verify |
| `e2e/public-form.0004.spec.ts` is edited by TS-01, TS-03 and TS-06 | Ordered TS-01 → TS-03 by `Blocked by:`. TS-06 is slice 2. Hotspot noted in both issues |
| JCC answers "keep" on the pixel tests after TS-01's SDET card has started | TS-01 says what option B means, and defaults to it if the answer isn't in yet |

## Later slices (no files yet)

Ids are reserved in this order. Each line is one future issue, and the TA-08 §9 card it comes from is in
brackets.

**Slice 2: the suite's shape** (≈ −1.6 min/card more, e)
- **TS-05** Shared scenario builder + convex harness, reference PR: `_scenario.ts`, `harness.testkit.ts`, `_e2e:seedScenario`, 3 files migrated [#10]
- **TS-06** E2E cut (ii): merges into 6 workflow specs, `player` fixture, `support/pages.ts`, `@core` tag, retire `@smoke`, `--repeat-each=2` check [#11]
- **TS-07** Mechanical sweep: the 21 bare `.rejects.toThrow()` → `h.rejects(…, kind)`, and the 6 copied player console listeners → the fixture [#12]
- **TS-08** `userMessage.guard` source scan → an ESLint `no-restricted-syntax` rule [#15]
- (TS-02 #5 `isolate: false`, if its shuffle gate failed)

**Slice 3: coverage and cleanup** (adds coverage; ≈ +35 s full)
- **TS-09** E2E gaps G1 create order, G3 copy roster, G4 two jerseys, G6 admin orders list, plus G7 as one full-suite visitor test [#16]
- **TS-10** `.ts` fit cleanup: the 5 deletes, merging ticket-split files, migrate-on-touch with TS-05 [#13; needs decisions 10 and 12]
- **TS-11** Extract `lib/userSync.ts` with lib tests, then delete the 37 frozen `.tsx` files and `test:frozen` [#14; needs decision 11]
- **TS-12** Captain E2E account → un-skip `order-lock:27` and `b10:16`, both into `@core` [#17; needs decision 8, JCC creates the Clerk user]
- **TS-13** `_devSeed` on `_scenario` [#19]
- **TS-14** Nightly idle-board runner (`no_agent` script, lock respected by `e2e.mjs`, history only, never a gate). After about 2 weeks of TS-04 history, and JCC creates the cron job [#18]

Not planned: unit-only GitHub Actions [#20]. It saves 0 agent-minutes, and nobody has asked for an off-box
record. Hosted E2E is out (TA-07).

## TA-08's 12 decisions: triage

**Decided here (technical; recorded in the handoff `decisions`):**

| # | Decision | Why |
|---|---|---|
| 2 | A: land trusts a green ff-only tree, and post-merge runs no suite on a green tree | An ff-only merge is the exact tree the receipt covers, and `convex dev --once` runs before the check: 15.1 min per land (m). Because this changes the land rule JCC approved, it reaches him through needs_decision 1 |
| 3 | A now (tiered gate + reports = TS-04). B, the nightly cron, is slice 3's TS-14 | No money and no secrets off-box. D (hosted E2E) is rejected: second deployment, keys in a public repo |
| 4 | B: two tickets (TS-01 now, TS-06 in slice 2) | (i) is mechanical, (ii) rewrites tests and needs the harness |
| 5 | A: `@core` is desktop only, an optional dev pre-check and the gate for test-only cards. The dev still runs `e2e:full` at handoff | Keeps the receipt that review and land read |
| 6 | A: SDET folds or retires the accept spec at post-merge, with retire as the default | Without it the cut grows back by one spec per ticket. Encoded in the SDET diff |
| 9 | Add G1, G3, G4, G6, plus G7 as one full-suite test (not `@core`) | ≈ 8 s for G7. Adding a test isn't a product change, and JCC can drop it at slice 3's gate |
| 1 | Merged with 2 and asked as needs_decision 1, because only JCC can edit skills | |

**For JCC** (in the handoff's `needs_decision`, at most 2 lines each):

1. **Apply the merged skill diffs** (one command, above)? Doing so also changes the 10-21 land rule: land and post-merge cite a green tree instead of rerunning (≈ 15 min per land). A) apply all six. B) apply, but keep land's unconditional `e2e:full`. **Recommend A.**
2. **#7 Delete the 4 pixel/layout E2E tests** you accepted as Done-when lines (`public-form.0004:184` ×2, `:283`, `size-chips:257`)? A) delete, check them by eye in review screenshots. B) keep and pin them (+≈1 min/run). **Recommend A.**
3. **#8 Captain Clerk account for E2E** (deferred 3 times, t_297a9e22)? A) you create a dev non-admin user and put `E2E_CAPTAIN_UID`/`_PWD` in `.env.local`. B) keep skipping: no browser test ever sees the captain-only view. **Recommend A.** Nothing in slice 1 waits on it.
4. **#10 FAQ copy lock:** may FAQ wording change without a test edit? A) unlock: delete `faq.approved.test.ts`'s copy pin, keep the content lint. B) keep the lock (your 41-line edit cost ≈ 250 test lines). **Recommend A.** Slice 3.
5. **#11 Delete the frozen `.tsx` layer** (reverses your 2026-10-02 "keep in repo")? A) yes, after extracting `lib/userSync.ts` with tests. B) keep. **Recommend A.** Slice 3.
6. **#12 Have the 3 migrations run on production** (`groupOrderItemsIntoRosterEntries`, `stripFlatItemFields`, `retireLegacyRosterTables`)? A) yes: their 3 test files (22 cases) go. B) no or unsure: keep them, and swap the source scans for `isPublic` reflection. Only you know. Slice 3.
