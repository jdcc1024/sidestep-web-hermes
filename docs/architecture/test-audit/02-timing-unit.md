# TA-02: Unit-layer timing (verify + vitest)

Audit only. I changed no config, tests or code. Measured on 2026-10-27 on the dev box (4 vCPU, Node v26.9.0, vitest 4.1.12), with no other test or build load running. Raw logs and scripts are in the agent scratchpad
`/tmp/claude-1000/-home-jdcc-sidestep-web-hermes/681c1701-8b03-4f9e-bcbe-0bf88b8ea12a/scratchpad/ta02/`
(called `$S` below). Wall times come from `/usr/bin/time -f %e`. "Duration" is vitest's own summary line. Every vitest phase figure (setup, import and so on) is a **sum across workers**, not wall time.

## 1. Per-step `npm run verify` cost

I timed the three steps of `scripts/verify.mjs` directly (`npm run -s <step>`) and ran each twice in sequence. Source: `$S/times.txt`, `$S/{typecheck,lint,test}.{1,2}.log`.

| Step | Command | Run 1 (s) | Run 2 (s) | CPU user (s) | Peak RSS |
|---|---|---:|---:|---:|---:|
| typecheck | `tsc --noEmit` (incremental, buildinfo warm) | 4.23 | 4.05 | 7.0 | 0.6 GB |
| lint | `eslint` (no cache) | 12.01 | 12.24 | 22 | 0.8–1.0 GB |
| test | `vitest run` | 20.93 | 21.22 | 55 | 0.35 GB |
| **total** | | **37.2** | **37.5** | | |

Running test twice made no difference: vitest keeps no result cache between `run` invocations. Test is 56% of verify and lint is 32%.

`npm test` breakdown (`$S/test.1.log`): 91 files, 1363 tests. `Duration 20.26s (transform 3.42s, setup 15.55s, import 8.95s, tests 8.66s, environment 3.89s)`. Test bodies take about 8.5 s of CPU across 4 workers, so about 2 s of the 20 s wall is assertions. **Most of the run is per-file overhead.** (The seed facts say 56 lib files. 56 is right for `lib/**`, which includes subdirectories. The run also has 3 files outside lib/convex: `content/faq*.test.ts` and `app/page.test.ts`.)

### typecheck: is `tsconfig.tsbuildinfo` incremental effective? Yes.
`tsconfig.json` has `"incremental": true`. `tsconfig.tsbuildinfo` (489 KB) is gitignored (`.gitignore:41`) and stays between runs.

| Variant | Wall (s) |
|---|---:|
| `npx tsc --noEmit --incremental false` (true cold) | 14.09 |
| `--tsBuildInfoFile $S/tsbi`, first run (cold) | 14.32 |
| same, second run (warm) | 3.91 |

The buildinfo cuts tsc from about 14 s to about 4 s (`--extendedDiagnostics`: 2591 files, Program 2.59 s, Total 3.43 s). A fresh worktree or clone pays the 14 s once. I did not measure the warm-after-one-edit case because it needs a repo edit. tsc rechecks only the affected files, so it should land between the two figures.

### lint: is caching enabled? No. Would `--cache` help? Yes, a lot.
`package.json` runs plain `eslint`, and there is no `.eslintcache`. The config (`eslint-config-next` core-web-vitals + typescript) uses no type-aware rules (no `parserOptions.project` or `projectService` in `node_modules/eslint-config-next/dist`), so the per-file cache is sound.

| Variant | Wall (s) |
|---|---:|
| `eslint` (current) | 12.0 / 12.2 |
| `eslint --cache --cache-location $S/eslintcache`, cold | 12.01 |
| same, warm (no changes) | 1.51 / 1.55 |

`TIMING=1 eslint` shows `react-hooks/static-components` taking 4.5 s, 67% of rule time. That rule is the React Compiler-based analysis in eslint-plugin-react-hooks. Lint also covers the frozen `*.test.tsx` files, which verify does not test.

## 2. Top 15 files and tests by duration

Source: `npx vitest run --reporter=json --outputFile=$S/vitest.json`, ranked by `$S/rank.mjs`. A file's time runs from its first test starting to its last finishing. It **excludes** per-file setup and import, which vitest's JSON does not report per file.

**Totals:** convex/ is 32 files, 441 tests, 6.9 s of test time. lib/ is 56 files, 859 tests, 1.5 s. Convex test bodies account for 81% of assertion time.

### Top 15 files
| # | File | Tests | File time (ms) | Sum of tests (ms) |
|---|---|---:|---:|---:|
| 1 | `convex/imagePreviews.img03.test.ts` | 6 | 1368 | 1367 |
| 2 | `convex/designs.test.ts` | 82 | 852 | 849 |
| 3 | `convex/users.test.ts` | 17 | 631 | 630 |
| 4 | `convex/imagePreviews.test.ts` | 11 | 500 | 499 |
| 5 | `lib/theme-transition.test.ts` | 11 | 357 | 357 |
| 6 | `convex/orderLock.l06.test.ts` | 20 | 298 | 296 |
| 7 | `convex/submitOrder.test.ts` | 30 | 258 | 256 |
| 8 | `convex/admin.test.ts` | 47 | 219 | 216 |
| 9 | `convex/imagePreviews.previewOnly.test.ts` | 6 | 217 | 216 |
| 10 | `convex/rosterEntries.r201.test.ts` | 20 | 214 | 213 |
| 11 | `convex/orderForms.test.ts` | 29 | 208 | 205 |
| 12 | `convex/orderPlayers.r202.test.ts` | 16 | 192 | 191 |
| 13 | `lib/treeHash.test.ts` | 7 | 186 | 186 |
| 14 | `convex/_devSeed.test.ts` | 12 | 186 | 184 |
| 15 | `convex/orders.test.ts` | 23 | 174 | 173 |

### Top 15 tests
| # | File | Test | ms |
|---|---|---|---:|
| 1 | `convex/imagePreviews.img03.test.ts` | a GIF asset gets a WebP preview from its first frame, no wider or taller than 2048 px | 767 |
| 2 | `convex/users.test.ts` | public Convex API should have no public function that accepts isAdmin | 503 |
| 3 | `convex/imagePreviews.test.ts` | should store a WebP no bigger than 2048 px on its long side | 326 |
| 4 | `convex/imagePreviews.img03.test.ts` | a PNG asset gets a WebP preview no wider or taller than 2048 px | 305 |
| 5 | `lib/theme-transition.test.ts` | resolves even if the theme never lands, so a swap cannot hang the page | 302 |
| 6 | `convex/imagePreviews.img03.test.ts` | an SVG asset gets a rasterised WebP preview (IMG-04) | 109 |
| 7 | `convex/imagePreviews.previewOnly.test.ts` | should schedule generate for a GIF and an SVG upload… | 90 |
| 8 | `convex/orderLock.l06.test.ts` | With Order Size Confirmed unchecked, a captain can add/edit/remove after the deadline… | 89 |
| 9 | `convex/designs.test.ts` | designs.createDesign inserts a design owned by the caller | 86 |
| 10 | `convex/imagePreviews.img03.test.ts` | an asset deleted before it runs leaves no orphan blob | 83 |
| 11 | `convex/imagePreviews.test.ts` | imagePreviewsDb.setPreview should attach the preview when the row still holds the original | 73 |
| 12 | `convex/imagePreviews.previewOnly.test.ts` | backfill / assetsNeedingPreview should include preview-less GIF and SVG… | 72 |
| 13 | `convex/imagePreviews.img03.test.ts` | a file sharp can't read leaves no preview, no new blob, and doesn't throw | 70 |
| 14 | `convex/users.test.ts` | users.syncCurrentUser inserts a new user when called by a fresh Clerk identity | 68 |
| 15 | `convex/orderForms.mainImage.test.ts` | a PNG main with a preview returns exactly { url, contentType } of the preview | 67 |

The slow tests come in three kinds:
- **Real `sharp` image encodes** (imagePreviews*, 5 of the top 6). This is genuine work, not overhead.
- **`users.test.ts` "no public function accepts isAdmin"** (503 ms). It walks the whole public API, so it is a one-off cost.
- **`theme-transition` (302 ms)**, which waits on a real timeout. Fake timers would cut it to near zero.

### convex-test setup vs assertion time
The convex files call `convexTest(schema, modules)` inline in every test. Each file's `modules = import.meta.glob("./**/*.*s")` loads lazily on the first function call. Comparing the **first test in each convex file with the rest** (`$S/first.mjs`): first tests sum to **1778 ms** over 32 files (about 56 ms each), while the other 409 tests sum to 5089 ms (mean **12.4 ms**). So about 1.4 s (roughly 20% of convex test time) is first-call module loading charged to whichever test runs first. Per-test `convexTest()` construction is cheap (most tests take 3–12 ms). The bigger cost sits outside test bodies, in per-file `import` and `setup` (section 3).

## 3. Why setup and import dominate (experiments, CLI only)

These are **experiments** run with CLI flags, or with a scratch config outside the repo (`$S/vitest.nosetup.config.mjs`, a copy of `vitest.config.ts` with `setupFiles: []`). None is a proposed change until JCC or the dev agrees. Source: `$S/exp.txt`, `$S/exp3.txt`, `$S/exp.<label>.log`.

| Variant | Wall (s) | vitest Duration | setup / import (summed) | Result |
|---|---:|---:|---|---|
| baseline `vitest run` (forks, isolate) | 20.9 / 21.2 | 20.3 / 20.6 | 15.6 / 9.0 | 1363 pass |
| `--pool=threads` | 18.5 | 17.7 | 13.8 / 8.4 | 1363 pass |
| `--maxWorkers=4` | 19.9 | 19.0 | 19.3 / 12.5 | 1363 pass |
| `--maxWorkers=2` | 23.8 | 22.9 | 12.0 / 6.7 | 1363 pass |
| **`--no-isolate`** | **9.4 / 12.3** | 8.6 / 11.4 | 3.3–6.2 / 5.8–6.8 | **1363 pass** |
| `--no-isolate --maxWorkers=4` | 8.95 | 8.1 | 4.0 / 7.1 | 1363 pass |
| `--pool=threads --no-isolate` | 11.3 | 10.5 | 5.3 / 6.9 | 1363 pass |
| no setupFiles (scratch config) | 17.7 / 17.0 | 16.8 / 16.1 | 0 / 9.8 | **3 fail** (see below) |
| no setupFiles + `--no-isolate` | 8.7 | 7.8 | 0 / 6.2 | 3 fail |

**Diagnosis:**
- **setup (15.5 s summed)** is `vitest.setup.ts`. In an isolated fork, every one of the 91 files re-imports `@testing-library/jest-dom/vitest` and `@testing-library/react` (and with it react-dom), then registers an RTL `cleanup()` `afterEach`. This setup exists for the frozen `.tsx` render tests. In the `.ts` layer, only `lib/theme-transition.test.ts` (the one `@vitest-environment jsdom` file) uses a jest-dom matcher (`toHaveAttribute`, lines 121 and 182). Nothing in the `.ts` layer renders React. Dropping the setup file saves about **3.5–4 s wall (17–19%)**, and those 3 theme-transition tests then fail on the missing matcher. A per-file `import "@testing-library/jest-dom/vitest"` there, or a separate setup for the frozen config, would fix that.
- **import (9 s summed)** is mostly convex-test (inlined through `server.deps.inline`, so Vite transforms it in every worker) plus each convex file's module graph, re-imported per file because of isolation.
- **environment (about 4 s summed, about 1 s wall)** is small: 28 files run `edge-runtime`, 5 run `node` and 1 runs `jsdom` (docblocks); the rest default to `node`. I did not run the `--environment=node` experiment, because per-file `@vitest-environment` docblocks override the CLI flag and the possible saving is at most about 1 s.
- **Pool:** threads is about 2.5 s faster than forks when isolated, but slower than forks when not isolated. Worker count makes little difference at 4 vCPU.

**Correctness caveats for `--no-isolate`:**
- Two plain `--no-isolate` runs and one shuffled run (seed 1) passed all 1363 tests. Shuffled seeds 42 and 777 each failed one test, `lib/treeHash.test.ts > should change after deleting a tracked file` (`ENOENT … rename b.txt -> b.moved`). It **also fails with isolation on** (`vitest run --sequence.shuffle --sequence.seed=42`, and in the single file alone), so it comes from **test order inside `treeHash.test.ts`**, not from shared module state. It is still a latent bug to log.
- Without isolation, module-level state (`vi.mock`, globals, the IntersectionObserver stub) can leak between files in one worker. All three shuffled runs showed no cross-file leak, but this is three runs, not proof.

**Flake seen in the baseline config:** 1 in about 18 full-suite runs (`$S/rel.B_changed.2.log`) exited **1 with all 1363 tests passing**: `EnvironmentTeardownError: [vitest-worker]: Closing rpc while "onUserConsoleLog" was pending`, from `convex/designs.test.ts`. A console log was still in flight when the worker tore down. That run would have failed `npm run verify`.

## 4. `vitest related` / `--changed` on 3 recent diffs

Diffs come from `git log -- lib/*.ts convex/*.ts`. Each command ran twice (`$S/rel.txt`, `$S/rel.<label>.<n>.log`). Full run baseline: 20.9 s wall.

| Diff | Changed source files | Command | Files / tests run | Wall (s) | Saving vs full |
|---|---|---|---|---:|---:|
| A `3b445fd` (B-10) | `lib/transientRetry.ts` | `vitest related … --run` | 1 / 16 | 2.28 / 2.32 | −89% |
| A | same | `vitest run --changed 3b445fd~1` | 1 / 16 | 2.35 / 2.34 | −89% |
| B `0ba7358` (B-09) | `convex/_designAssets.ts`, `convex/designs.ts` | `vitest related … --run` | **32 / 441** | 10.5 / 10.3 | −50% |
| B | same | `vitest related … --run --no-isolate` | 32 / 441 | 4.95 / 5.28 | −75% |
| B | | `vitest run --changed 0ba7358~1` | **91 / 1363** | 20.7 / 21.2 | 0% |
| C `37cc4fa` (IMG-05) | `convex/_designAssets.ts`, `convex/admin.ts`, `convex/designs.ts`, `lib/designAsset.ts` | `vitest related … --run` | 38 / 521 | 11.1 / 11.4 | −46% |

Findings:
- **For a lib-only change, `related` works well.** It runs only the matching test file, and about 2 s of the 2.3 s is vitest startup.
- **Any convex/ source change selects all 32 convex test files.** Each convex test file has `import.meta.glob("./**/*.*s")`, so Vite's module graph makes every convex test depend on every convex module. For convex changes, `related` therefore means "all convex tests", which still halves the run because it skips lib.
- **`--changed <ref>` is only usable for working-tree or HEAD~1 diffs.** It diffs the ref against the current tree, so on older refs it picks up everything since. For B it reran all 91 files because `package.json`, `package-lock.json` and `next.config.ts` had changed since, and vitest reruns the full suite on config or dependency changes. In the dev loop (uncommitted changes) it behaves like `related`.

## 5. Biggest levers (measured, not applied)

| Lever | Measured saving | Risk |
|---|---|---|
| `vitest run --no-isolate` | test step 21 s → 9–12 s (**about 10 s, 45–55%**) | Cross-file state leak possible. 4 runs showed none. Needs a deliberate opt-in. |
| `eslint --cache` (cache file gitignored) | lint 12 s → 1.5 s warm (**about 10.5 s**) when few files changed | Low: no type-aware rules. Needs a `.gitignore` entry for the cache file. |
| Don't load RTL/jest-dom setup for the `.ts` layer | about 3.5–4 s | Low. `lib/theme-transition.test.ts` needs its own jest-dom import. |
| `vitest related` in the inner dev loop (not verify) | lib change: 21 s → 2.3 s; convex change: 21 s → 10.5 s (5 s with no-isolate) | None for the inner loop. Verify should stay full. |

Taken together (cache warm, no-isolate), verify would drop from about 37 s to about 4 + 1.5 + 10 ≈ **16 s**. tsc incremental is already effective.

## NEEDS DECISION

1. **Opt into `isolate: false` for `npm test`?** Options: (a) keep isolation (safe, 21 s); (b) `isolate: false` in `vitest.config.ts` (about 10 s; leak risk accepted); (c) no-isolate for lib/ only, using a vitest project split. Recommendation: (b), after a follow-up adds a periodic `--sequence.shuffle` run and fixes the `treeHash` order dependency.
2. **Turn on `eslint --cache` in `npm run lint`?** Recommendation: yes, with `.eslintcache` gitignored. Verify is a gate, but a per-file content cache is sound for this non-type-aware config.
3. **Log as bugs:** the `treeHash.test.ts` order dependency, and the `EnvironmentTeardownError` (console log during teardown) in `convex/designs.test.ts`. That one fails verify with all tests green.
