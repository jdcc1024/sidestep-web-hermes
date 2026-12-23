# Check: side effects of trusting the last green run

Card t_9255c8c0, 2026-12-07. JCC approved the TA-08 skill diffs (T2 = A) with one condition: "A, and double
check any potential side effect of trusting the last green run" (#office-hours thread 1579718496529555578).
Inputs: `test-protocol-skill-diffs/*.diff`, [`test-suite-slice-1.md`](test-suite-slice-1.md),
`scripts/e2e.mjs`, `lib/treeHash.ts`, `lib/e2eReceipt.ts`, `backlog/PROC-01-…`, `backlog/TS-04-…`, flake log
t_678ad8f6, the last 5 land handoffs.

## Verdict

**Safe with 4 amendments, all made here:** 3 skill-diff files (dev, sdet, website-dev) and TS-04. The diffs
still dry-run clean on the live tree (proof below). JCC has nothing new to decide.

The key point: trusting the green only loses what land's own rerun would have caught. That rerun used the
same checkout, `node_modules`, `.env.local`, Clerk account and dev deployment, so most inputs outside the hash
never got a second check anyway. It did three things nothing else does, and each now has a replacement:

| Land's rerun was the only… | Replacement |
|---|---|
| run guaranteed to hit **the merged tree's own Convex functions** (`convex dev --once`, then full) | `e2e:full` pushes its own tree's functions first (TS-04). Until then the dev pushes right before `e2e:full`, and land trusts no receipt |
| `next build` (land always ran `verify -- --build`) | Land trusts a verify green only if it includes `build`. Otherwise it runs `verify -- --build` (est. 1–2 min) |
| second, later sample (flakes, drift since the green) | SDET reruns each flaky test 5× at review. `test:status` refuses a green older than 7 days or with a changed `node_modules`/`.env.local` (TS-04) |

```
dev handoff                review                   land                         post-merge
green on tree X ─────────► cites X ───────────────► ff-only, HEAD == passed ───► origin/main
(git status clean,          (status clean,            test:status HEAD            contains the
 e2e:full pushed X's         flakes ×5)                verify green has build      landed commit
 Convex functions)                                     push, origin/main == main
```

## Side effects, one row each

**Likely?** is for this repo and this board. **Today** means what catches it with the diffs as they stood
before this check.

| # | Side effect | Likely? (evidence) | Caught today? | Fix |
|---|---|---|---|---|
| 1a | **Convex functions under test ≠ tree X.** The dev deployment is shared, so a green can come from the functions of another tree. Then a regression in `convex/` passes because the old function is still deployed | **Likely.** No skill step pushes functions before the dev's `e2e:full`: the live `sidestep-dev` never mentions `convex dev`, and only `sidestep-sdet:42` does. Briefs disagree: L-06 says "Hermes will do that", IMG-03 lets Claude push, and the R2-0x briefs forbid it. 18 non-test `convex/` files import `lib/`, so a lib-only edit changes deployed code too. B-09's root cause was client/functions skew on this deployment. JCC's preview reset (`npx convex dev --once` in `~/sidestep-web-main`) pushes main's functions into the same deployment | **No.** Land's `convex dev --once` followed by a full run was the only guarantee, and trust removes it | **TS-04:** `e2e:full` pushes the tree's functions first (with the same `^dev:` guard; a failed push is `env-fail`). **Dev diff step 7:** until then, `npx convex dev --once` right before `e2e:full`. **Land:** trusts no receipt until `test:status` exists |
| 1b | **`node_modules` drifts from the lockfile.** `package-lock.json` is in the hash but `node_modules` isn't, so a branch switch across a lockfile change without `npm ci` tests the wrong deps | Possible: 4 deps commits on 10-25 (`00e005c`…`169c314`) | No, and the old rerun didn't catch it either (same `node_modules`) | **TS-04** fingerprint: sha256 of `node_modules/.package-lock.json` is stored with each green. A mismatch means `no green` |
| 1c | **Playwright browser build** | Pinned by the `@playwright/test` version, so it's covered by 1b. A missing browser is an environment failure, never a false green: in t_390d2cd2, `chromium-1248` was missing after `169c314` and the run died in global setup with 0 tests | Yes: `e2e.mjs` "no usable report", plus the TS-04 preflight | None beyond 1b |
| 1d | **`.env.local` changes** | Agents never edit it, but JCC does. The next edit is already decided (Gate 1 Q4: `E2E_CAPTAIN_*`), and it un-skips the captain tests (`captainConfigured()` in `global-setup.ts`). A green from before that edit has those tests skipped | No | **TS-04** fingerprint: mtime + size of `.env.local`. The file is **never read** |
| 1e | **Convex dev data, and env vars set on the deployment** (`npx convex env set`, e.g. `CLERK_SECRET_KEY`) | Data: low. Tests seed their own tagged rows and sweep anything older than 1 h (`e2e/support/convex.ts`). A schema push checks existing documents and fails loudly. Deployment env vars: only JCC sets them, and rarely. They can't be fingerprinted without printing values (`convex env list` shows them) | Partly | Accepted. The 7-day limit (TS-04) bounds the drift |
| 1f | **Clerk dev state** (the `SNAP_UID` account, its `isAdmin` metadata, instance settings) | Low, JCC only. Global setup signs in on every run, so a broken account is an env failure, not a false green | Partly | Accepted. The 7-day limit bounds it |
| 1g | **Dev server on :8080** (`reuseExistingServer: true`) serves something other than tree X | Low. It serves this checkout with HMR, and JCC's preview moved to :8081 (t_f55ede88). Trust doesn't change this | n/a | None |
| 2a | **The green tree isn't the pushed tree.** An ff-only merge moves the ref, so the merged tree *is* the tip's tree byte for byte. But `treeHash` hashes the **working tree**, untracked files included. A green on a dirty tree still matches after the land, because `git switch main` carries the strays along, while the push carries only `HEAD^{tree}` | Medium. Claude leaves strays (`sidestep-website-dev` pitfall). The dangerous case is a new module that was never `git add`ed. Probe below: the dirty green still matches after an ff-only land, and the pushed tree never ran | **No**, and the old rerun on the same dirty checkout passed too, so the hole is older than this change | `git status --short` must be empty at handoff (dev step 7), at review (SDET step 1) and at land (land step 1). Land reads `npm run test:status HEAD`, the committed tree |
| 2b | **main moved:** rebase, new tree | Common. Of the last 5 lands, B-10 and PROC-01 were plain ff; IMG-04/05 and B-09 were rebased; Tailscale was cherry-picked | **Yes, mechanically:** a new tree has no green, so it gets a full run. Fails closed | None. Note: the saving is about 15 min on about 2 of 5 lands, not on every land |
| 2c | **The wrong green commit lands.** TS-04's store keeps every green forever, so a pre-rework tree, or a lower branch of the TS stack, also reads green | Low, but cheap to close | No | Land step 1: without a rebase, `HEAD` must be the commit SDET passed. Plus the 7-day limit |
| 3 | **A flaky green counts as green.** It does: `checkReceipt` only requires `counts.failed === 0`, and today's receipt (`flaky: 1`, img01:102) is valid. The real risk is an intermittent bug that the branch introduced looking like a flake | Low to medium. Of 5 logged flakes, the 2 newest are DNS (`ERR_NAME_NOT_RESOLVED`, t_678ad8f6). The old land rerun also counted flakes as green (it ran its own `--last-failed`), so it was only a weak second sample | Weakly | **SDET step 1:** for each `flake:` in the green, `npx playwright test <file>:<line> --project=<p> --repeat-each=5`. Any failure is real. This is cheaper and stronger than a whole-suite rerun |
| 4 | **The interim gap:** `test:status` doesn't exist until TS-04, which comes last in the stack | Certain, for every TS-01..TS-04 card. The rule *was* written down, but its verify half was judgement: "no file changed since … (`git status --short` clean)". A clean status can't show an edit that Claude made and committed after its verify | E2E: yes (`e2e:check` exists). Verify: judgement | Interim verify = **run it once yourself** (37 s, 16 s after TS-02); no judging. **Land trusts no receipt** until `test:status` exists. On the board, no land is due before the stack (V-01 links behind its Gate 2), so the interim land rule probably never fires |
| 5 | **What post-merge still catches** | As written, it runs `test:status` on *local* main, which catches a landed tree with no green and nothing else. A failed push: **not caught** (the check is local). The wrong branch pushed: `git push origin main` is explicit, so only 2c applies. A deploy-only problem: **nothing deploys on push.** GitHub shows 0 deployments, 0 commit statuses and 0 check runs on `origin/main` `3b445fd`. So neither the old smoke nor the new check could catch a deploy problem | Push: no | Land step 4: `git rev-parse main origin/main` must match. Post-merge: `git merge-base --is-ancestor <landed commit> origin/main`. Otherwise post-merge is a fold/retire card, and that's fine |
| 6a | **`next build` lost at land.** As written, land runs verify only when there's no green, and `--build` only "if deps, config or routing changed". Dev and Claude verifies don't build, so `next build` would stop running anywhere (E2E uses `next dev`) | **Likely.** Every land so far ran `verify -- --build` (the B-10 land card body; t_390d2cd2, t_7f0d873c and t_26065634 handoffs). TA-03: the `SecurityFatalError` nudge failed the first `--build` at 2 lands | No | Land cites a verify green only if its steps include `build`; otherwise `npm run verify -- --build`. TS-04 records the steps |
| 6b | **`sidestep-website-dev` step 6 showed `git merge --ff-only … && git push origin main` as one command.** Followed literally, it skips `test:status` and every check above | Medium: it's the copy-paste line | No | Replaced with a pointer to the land steps and "never merge and push in one command" |
| 6c | **Context: lands already skip E2E by judgement today.** `169c314` (Playwright 1.61 → 1.64) reached `origin/main` with no possible full run on its tree, because the 1.64 browser wasn't installed until t_390d2cd2 | Happened | — | None needed. `test:status` makes the rule stricter than current practice, not looser |

### Probe for 2a (throwaway repo in `$TMPDIR`; the live checkout was only read)

```
$ node $TMPDIR/tlg/probe.mjs
live  treeHash       7b092716f72adaf13a811d0557a8acd09b20d7b4
live  HEAD^{tree}    7b092716f72adaf13a811d0557a8acd09b20d7b4      ← clean tree: hash == committed tree
scratch: green run's treeHash (dirty) a6934e65418ea167b9816bea0521eb5aad8dcf8d
after ff-only land: treeHash          a6934e65418ea167b9816bea0521eb5aad8dcf8d (== green: test:status says green)
after ff-only land: HEAD^{tree} pushed c6a0221c2cd349f68fda824798c7df903c3add20 (!= green: pushed tree never ran)
git status --short: "?? helper.ts"
```
`git ls-files -ci --exclude-standard` is empty, so no tracked file is gitignored. On a clean tree,
`treeHash == HEAD^{tree}` exactly.

## What changed

**Skill diffs** (`test-protocol-skill-diffs/`; architect, pm and soul are byte-identical to before):
- `sidestep-dev.diff`: step 4 interim = run verify once. Step 7 = clean `git status` before `e2e:full`, and
  `npx convex dev --once` right before it until TS-04. Land: clean tree, `HEAD` == the commit SDET passed,
  `test:status HEAD`, verify green must include `build` (else `verify -- --build`), no receipt trusted before
  `test:status` exists, then after the push `git rev-parse main origin/main` must match. Test-protocol
  paragraph: the same interim rules.
- `sidestep-sdet.diff`: review step 1 = clean `git status`, and each flaky test `--repeat-each=5`. Post-merge
  = `merge-base --is-ancestor <landed> origin/main`.
- `sidestep-website-dev.diff`: step 4 interim = run verify once. Step 6 drops the merge-and-push one-liner.

**`backlog/TS-04-test-reports-and-status.md`:** the `verify.mjs` bullet records steps + fingerprint. The
`e2e.mjs` bullet pushes Convex first. There's a new "Environment fingerprint" bullet. The `test:status` bullet
adds green = tree + fingerprint + ≤ 7 days, and the verify line names its steps. `convex-push.mjs` exports
its push. Security gets 2 lines. Logic gets 1 line (`statusFor` freshness). Size: Claude ~$4 → ~$4.5. Slice
total ≈ $19.5.

**Rejected:** putting env/lockfile/Convex state into `treeHash` itself. That breaks
`treeHash == <commit>^{tree}`, which `test:status <commit>` and `e2e:check` after a commit rely on, and it
reopens TS-02's `treeHash` tests. A fingerprint checked next to the tree keeps one definition of "same tree".
Also rejected: trusting a rebase whose only delta is `docs/`/`backlog/`. It would save time on 2b, but
`lib/*.test.ts` files cite `backlog/` paths, and "only docs" is a judgement that `test:status` exists to
remove.

## Proof (2026-12-07)

```
$ cd ~/sidestep/agents && md5sum …            # live files, unchanged since the 11-03 proof
2e060f39969b  skills/sidestep-dev/SKILL.md
6e239e02735a  skills/sidestep-sdet/SKILL.md
fe8bd078d161  skills/sidestep-architect/SKILL.md
6a48f3d07ce5  skills/sidestep-pm/SKILL.md
b79670661944  skills/sidestep-website-dev/SKILL.md
cb9ac2331139  souls/ss-sdet.md
$ cat $D/*.diff | patch -p1 --dry-run         # forward dry run on the LIVE tree
checking file skills/sidestep-architect/SKILL.md
checking file skills/sidestep-dev/SKILL.md
checking file skills/sidestep-pm/SKILL.md
checking file skills/sidestep-sdet/SKILL.md
checking file skills/sidestep-website-dev/SKILL.md
checking file souls/ss-sdet.md
exit=0
$ git -C ~/sidestep status --short agents     # (empty: live untouched)
$ cd $TMPDIR/tlg/proof2 && cat $D/*.diff | patch -p1          # real apply on a copy
patching file … (6 files)
exit=0
== intended  (all 6 files cmp-equal to the hand-edited intended copies)
$ cat $D/*.diff | patch -p1 -R --dry-run      # reverse dry run on the copy = "applied"
exit=0
```
The regenerated diffs for the 3 unchanged files came out byte-identical to the committed ones, which shows the
generator (`diff -u --label a/… --label b/…`) matches the original method. JCC's one command in
`test-suite-slice-1.md` is unchanged.
