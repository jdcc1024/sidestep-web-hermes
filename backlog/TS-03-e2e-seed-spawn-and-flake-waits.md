# Issue: E2E seed spawns without npx, cleanup off the critical path, three flake waits (was PROC-02)

## Phase: 3

## Type: infrastructure

## Size: S (~7 files; Claude ~$2; SDET ~$2–3)

## Description

Test-suite slice 1 (`docs/architecture/test-suite-slice-1.md`). This is
PROC-02 (P4a, P4b, P5 b–d), renamed. JCC approved it on 2026-10-25 and held
it for the speed check. On 2026-11-03 he retired the speed check and folded
PROC-02 into TA-08's slice 1 ("Q2. A"). The scope hasn't changed. Two things
did: Done-when 1 now measures per call, so it holds whatever TS-01 does to
the test count, and the build waits for TS-01.

TA-08 doesn't supersede any of it:
- **P4a/P4b still pay off after the cut.** They save ≈ 2.4 min a run on
  today's suite and ≈ 1.4 min on the post-TS-01 suite (e: spawn cost scales
  with test-minutes, and TS-01 leaves 8.2 of 14.1).
- **P5 b–d fix tests that TS-01 keeps:** the signed-out visitor test in
  `proxy-gate.u02`, both `stored-preview.img03` tests (`waitForPreview`), and
  the pick-your-name test(s) in `public-form.0004` (`usePickMode`).
- The composite `_e2e:seedScenario` that PROC-02 rejected as a *speed* lever
  comes back in slice 2 as the shared harness (TA-08 §9 #10). That card is
  about maintenance, not minutes, so the two don't conflict.

JCC's goal for E2E, which every change here is checked against: *"catch error
messages from next JS that show up while browsing each page, as well as the
functionality of KEY operations"*. Nothing here deletes a test, loosens an
assertion, raises a global timeout or adds retries to the config.

```
per test today      seed ─ seed ─ [browser steps] ─ cleanup          (each = new `npx convex run`, ~1.2 s)
after P4a           seed ─ seed ─ [browser steps] ─ cleanup          (each spawn ~0.33 s cheaper: no npx)
after P4a+P4b       seed ─ seed ─ [browser steps] ┐
                                                  └ cleanup runs in the background while the next test starts;
                                                    the run fails at the end if any cleanup failed
```

### Options considered (`docs/architecture/process-e2e-timed-run.md`)

| Option | Saving/run (today's suite) | Verdict |
|---|---|---|
| **P4a. Spawn `node_modules/.bin/convex`, not `npx convex`** | ≈ 1.3 min | **Picked.** One line. The npx wrapper alone costs 0.33 s a call (measured) |
| **P4b. Run the teardown cleanup in the background, drain at the end of the worker** | ≈ 1.1 min | **Picked.** Test-side only, no Convex change. Rows outlive their test by ~1 s |
| P4b′. One batched cleanup at the end of the run (`tags[]`) | ≈ 1.1 min | Rejected. Orders pile up on the admin account during the run, so later portal lists get bigger and slower. It also needs a Convex arg change |
| P4c. Composite `_e2e:seedScenario` | ≈ 1.1 min | Rejected *as a speed lever*. It returns in slice 2 as the shared harness, for maintenance |
| P4d. In-process `ConvexHttpClient` with a deploy key | ≈ 3 min | Rejected. It needs a new secret in `.env.local` and `setAdminAuth`, which isn't public API |
| P5 alt. Raise `expect.timeout` to 20 s for everything | — | Rejected. Clerk's median is 138 ms. The flakes are single failed or stalled calls, and a blanket timeout would hide real slowness everywhere |

### 1. P4a: no npx

`e2e/support/convex.ts:18`: `execFileSync("npx", ["convex", "run", …])` →
`execFileSync(CONVEX_BIN, ["run", …])`, with
`CONVEX_BIN = path.resolve("node_modules/.bin/convex")`. Playwright's cwd is the
repo root. Keep the transport retry (`TRANSIENT`, :13) exactly as it is.

### 2. P4b: cleanup off the critical path

Today `e2e/support/fixtures.ts:53-57` calls `cleanup(tag)` synchronously after
every test (78 calls, 99 s in the timed run).

- New `lib/e2eCleanupQueue.ts`: a tiny queue with `enqueue(label, job: () => Promise<void>)`
  and `drain(): Promise<void>`. `drain` waits for every job, then rejects
  with every failed label if any job failed. It is plain logic, so it gets a
  `.ts` test.
- `e2e/support/convex.ts`: an async `cleanupAsync(tag)` that spawns the same
  `_e2e:cleanup` call(s) with `execFile` (promisified, same `TRANSIENT` retry)
  instead of `execFileSync`. The sync `cleanup` stays for `sweepStale`.
- `e2e/support/fixtures.ts`: the `tag` fixture enqueues `cleanupAsync(tag)`
  instead of blocking. A new **worker-scoped auto fixture** owns the queue and
  calls `await queue.drain()` in its teardown. A failed cleanup fails the run, so
  leftovers are never silent. `sweepStale()` in global setup is still the
  safety net.
- Overlap check (SDET, from reading specs): no test may count *all* of the
  admin's orders or designs. If one does, fix that spec here rather than
  dropping P4b.

### 3. P5: flake fixes (root causes from the timed-run doc §3)

Line numbers are from `main` at 53433b1. TS-01 moves some of them.

| # | Where | Root cause | Fix |
|---|---|---|---|
| b | `e2e/proxy-gate.u02.spec.ts`, signed-out test, `visitor.goto("/portal")` (:57) | It waits for `load` across Clerk's dev handshake redirects to sign-in. One slow Clerk hop used up the 20 s navigation timeout, while our server answered `/portal` in 45–107 ms | `goto("/portal", { waitUntil: "commit" })`, then the existing `toHaveURL(/\/sign-in/)` and sign-in text with `{ timeout: 20_000 }` |
| c | `e2e/stored-preview.img03.spec.ts`, `waitForPreview` (:59-61) | The `naturalWidth > 0` poll uses the default 10 s, while the step before it on the same pipeline gets `PREVIEW_WAIT_MS` (30 s, :23). It failed at 10 s on 10-21 with no optimizer error logged | Give that poll `{ timeout: PREVIEW_WAIT_MS }` too |
| d | `e2e/public-form.0004.spec.ts`, `usePickMode` (:46-57) | `toBeChecked()` passes on the optimistic UI (`components/portal/OrderFormSettings.tsx:190-205`, `pending ?? run.namesMode`) before `setNamesMode` commits, so `reload()` can read the old mode. Seen in U-01 land run 191 | Replace the reload + re-check with `await expect(async () => { await page.reload(); await expect(radio).toBeChecked({ timeout: 2_000 }); }).toPass({ timeout: 20_000 })` |

Row a (the admin `currentUser()` 500) shipped as B-10. The UserButton
hydration mismatch (seen only with `--workers=4`) stays out of scope.

## Done when
1. A dev runs `npm run e2e:full` on the branch and it passes with 0 flaky. A second run on the same tree with the timed-run step reporter (`--reporter=list,json,docs/architecture/process-e2e-timed-run/tools/step-reporter.mjs`) shows the `tag` fixture's teardown averaging under 0.15 s per test (baseline 1.27 s: 99 s / 78) and the median `convex run` spawn under 0.95 s (baseline 1.2 s). Evidence: both numbers and the receipt line in the handoff.
2. The signed-out visitor test in `proxy-gate.u02`, both `stored-preview.img03` tests and every remaining `usePickMode` caller in `public-form.0004` pass 10/10 with `--repeat-each=10` in every project they run in. Evidence: the command and its summary line. The real proof is the flake history staying quiet for these: `npm run test:status` once TS-04 has landed, card t_678ad8f6 until then.

## Logic
- `e2eCleanupQueue` (`lib/e2eCleanupQueue.ts`): `drain()` resolves after every enqueued job has settled; one failing job → `drain()` rejects naming that job's label, and the other jobs still ran; `drain()` on an empty queue resolves.

## Dependencies
- Blocked by: `backlog/TS-01-e2e-cut-push-down-delete-pin.md`. Both edit
  `e2e/public-form.0004.spec.ts`, and the overlap check is cheaper on the cut
  suite.
- Not blocked by TS-02 or TS-04: they share no file.

## Notes

**Review checks (read the diff, not tests)**
- No app code changes.
- `playwright.config.ts` is unchanged: `retries: 0`, `expect.timeout` 10 s,
  `workers: 1`.
- No test removed, no assertion loosened. Only the three waits in §3 b–d change.
- **Security:** `e2e/support/convex.ts` still refuses a non-`dev:` deployment
  before it spawns anything, on the sync path *and* the new async path. That
  check is the only thing that stops E2E cleanup from deleting rows on
  another deployment.
- No new dependency in `package.json`.

**Who does what**
- SDET (tests card): `lib/e2eCleanupQueue.test.ts`, the three spec edits
  (§3 b–d), and the overlap check in §2.
- Dev (build card): `lib/e2eCleanupQueue.ts`, `e2e/support/convex.ts`,
  `e2e/support/fixtures.ts`. Runs Done-when 1–2.

**Files likely touched (7)**
- new: `lib/e2eCleanupQueue.ts` (+ its `.test.ts`)
- changed: `e2e/support/convex.ts`, `e2e/support/fixtures.ts`,
  `e2e/proxy-gate.u02.spec.ts`, `e2e/stored-preview.img03.spec.ts`,
  `e2e/public-form.0004.spec.ts`

### Breaks on purpose
Breaks on purpose: none (grepped `cleanup(`, `"npx"`, `usePickMode`,
`waitForPreview` in `e2e/`, `lib/*.test.ts`). No shared rule changes. After
the change, `grep -rn "cleanup(" e2e/` should still show only the fixture and
`sweepStale`.

**Hotspot:** `e2e/support/fixtures.ts` is edited again in slice 2, when TS-06
adds the `player` fixture. Land this first.

**Branch:** `chore/TS-03-e2e-seed-spawn-flakes`.
