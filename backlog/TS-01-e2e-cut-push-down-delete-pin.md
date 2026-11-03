# Issue: E2E cut (i): delete pixel tests, push rule tests down to `.ts`, pin 375-only tests

## Phase: 3

## Type: infrastructure

## Size: M (~19 files, mostly deletions and one-line tags; Claude ~$1.5; SDET ~$3)

## Description

Test-suite slice 1 (`docs/architecture/test-suite-slice-1.md`), TA-08 §9 card 9.
This is the mechanical half of the TA-06 cut (`docs/architecture/test-audit/06-fit-e2e.md`
§3). It removes E2E tests whose rule a `.ts` test already holds, deletes pixel and
layout tests, and pins tests that only ever run at 375. It merges nothing and
renames nothing. The workflow specs, merges and `@core` are slice 2 (TS-06).

**Saving (e, TA-06 `verdicts.py`, measured per-test medians):** a full run
goes from 14.1 to about 8.2 test-minutes, and wall time from about 14.3 to
about 8.4 min. That is about −3.2 test-minutes per card once the skill diffs
are applied (TA-08 §2.4's full-E2E bucket, 7.8 min × 8.4 / 14.3). It's the
biggest single lever that needs no harness rewrite.

```
today   25 specs  54 tests  88 executions  14.1 test-min
TS-01   21 specs  33 tests  ≈50 executions ≈ 8.2 test-min   (−17 push, −5 delete, +8–11 pins, 1 slim, img02 → global setup)
TS-06   6 specs   21 tests  ≈30 executions ≈ 4.6 test-min   (slice 2: merges, workflow specs, @core)
```

### Options considered

| Option | Verdict |
|---|---|
| **A. Cut (i) now, merges (ii) in slice 2** (TA-06 D2 "B") | **Picked.** Every line here is a delete, a tag, or a one-line move into global setup. Nothing rewrites a test, so the risk is "we lost coverage", and the table below names the `.ts` test that keeps each rule |
| B. One ticket for (i) + (ii) | Rejected. (ii) rewrites 12 tests into 6 new files and wants the `player` fixture and `seedScenario` from the harness card. Over budget for one Claude run, and a red run would be hard to read |
| C. Pin and slim only, keep every test | Rejected. That saves ≈ 1.4 min, and leaves the 17 duplicate rule checks that cost the most and catch nothing the `.ts` layer doesn't |

### The cut

**Delete, rule already in `.ts` (push down: 17 tests).** Delete the E2E test.
The `.ts` test named holds the rule. Each line was checked against `main` at
53433b1: every named file exists.

| E2E test (`main` 53433b1) | `.ts` test that holds the rule |
|---|---|
| `preview-only.img04:47` SVG upload gets a raster preview | `convex/imagePreviews.img03.test.ts` "an SVG asset gets a rasterised WebP preview", `convex/imagePreviews.previewOnly.test.ts` "should schedule generate for a GIF and an SVG upload" |
| `preview-only.img04:94` no preview yet → placeholder, the original never sent | `convex/orderForms.previewImage.img03.test.ts` "…the payload never contains the original's URL (IMG-04)", `convex/orderForms.mainImage.test.ts`. The player form subscribes to exactly one query (`components/run/PublicOrderForm.tsx:101`, `orderForms.getPublic`), so a `getPublic` payload check covers what the E2E's websocket scan did |
| `public-form.0004:116` no picture / PDF-only form | `convex/orderForms.mainImage.test.ts` "no files, a PDF only… return mainImage null", `lib/orderEntry/publicForm.test.ts` |
| `image-egress.img02:69` fixture blob reused; second visit all cache hits | `convex/_e2e.img02.test.ts` (blob reuse). Move `expect(reused)` into global setup (below). HIT/MISS is already logged per test by the egress fixture |
| `original-download.img05:84` admin downloads a design they don't own (always skips) | `convex/designs.originalUrl.img05.test.ts` "should give an admin who doesn't own the design the original's URL" |
| `paste-grouped.r204:39` three rows → one player | `lib/orderItem/paste.r204.test.ts` (same case) |
| `paste-blank-cells.0004:98` empty number cell | `lib/orderItem/paste.0004.test.ts`, `lib/orderItem/paste.r304.test.ts` "works with tabs too" |
| `paste-not-columns.0004:78` and `:94` | `lib/orderItem/paste.r305.test.ts` (both cases). The whole spec file goes |
| `paste-ordered-by.0004:66`, `:113`, `:182` | `lib/orderItem/paste.r304.test.ts`, `convex/rosterEntries.r304.test.ts`, `lib/orderExport.test.ts`. The whole spec file goes. The admin export download stays in `retire-flat-fields.r203:47` |
| `size-chips.0004:287` paste preview chips | `lib/orderItem/paste.r204.test.ts`, `lib/orderItem/label.test.ts` |
| `size-chips.0004:98` chip text `M×3` | `lib/orderItem/label.test.ts` "…no space around the ×" |
| `size-chips.0004:152` blank entry reads "Blank jerseys" | **new case** in `lib/orderItem/label.test.ts` for `playerLabel` (Logic line below). Nothing tests it today |
| `size-chips.0004:235` total + one item per size | `lib/orderItem/summarizeRoster.r201.test.ts` (`summary.bySize`) |
| `order-form-sizes.r205:126` second email, same name + number, joins the row | `convex/submitOrder.test.ts` "joins a different fan's same name + number to one player…", `convex/orderPlayers.r202.test.ts` |

**Delete, pixel / layout / copy (5 tests; JCC's call, NEEDS DECISION in the
design note).** `public-form.0004:184` (the loop: 2 tests), `public-form.0004:283`,
`size-chips.0004:257`, and `size-chips.0004:121` ("no row says Added by" is copy;
`order-form-sizes.r205:95` keeps `not.toContainText(/added by/)`). They are
checked by eye from `snap.mjs` screenshots at review, as `CLAUDE.md` says.
**If JCC says keep (option B):** leave the four pixel/layout tests and tag them
`@pinned-375` where they qualify. `size-chips:121` goes either way, because
it's copy.

**Pin (`@pinned-375`, 10 tests).** Tests whose every page runs at 375 whatever
the project, so mobile only repeats them (rule in `sidestep-sdet`, PROC-01 §4):
`proxy-gate.u02:73`, `stored-preview.img03:64`, `stored-preview.img03:110`,
`image-previews.0004:38`, `captain-image-presets.img01:102`,
`design-files.b09:56`, `design-files.b09:91`, `public-form.0004:88`,
`public-form.0004:147`, `public-form.0004:223`, `retire-flat-fields.r203:103`.
The SDET confirms each one against the rule before tagging it. Any test that
sets a viewport at the project's size is **not** pinned. TA-06 marks 8 of
these. The other 3 (`img03:110`, `b09:91`, `public-form:88`) survive until
TS-06 merges them, so they get pinned too if they pass the rule.

**Slim.** `proxy-gate.u02:24`: drop its make-a-form setup and open `/run/<id>`
on a seeded order form. Five other kept tests drive the form-making step.

**Global setup.** `e2e/support/global-setup.ts` calls `attachBigPng` twice
on an E2E-tagged design and throws unless the second call returns
`reused: true`. Clean up with the existing tag, so `sweepStale` still owns
the leftovers. That keeps IMG-02's quota guard ("the print file is uploaded
at most once per deployment") as a run-level precondition and not a test.

## Done when
1. A dev runs `npm run e2e:full` on the branch and it passes: about 33 tests, about 50 executions, 0 flaky, with test time summed from the JSON report at or under 9.5 min (baseline 14.1). Evidence: the receipt line and the summed minutes in the handoff.
2. A captain still walks every core workflow in the suite: sign in, upload a picture and see the preview, add a player and paste a list, make the order form and have a player submit through it, open the form as a player and enlarge the picture, admin confirms and exports. Evidence: `npx playwright test --list` before and after, attached to the handoff, with every removed test mapped to its row in this issue.

## Logic
- `playerLabel` (`lib/orderItem/label.ts`): a player with no name and no number → "Blank jerseys"; a name and number → `<Name> #<Number>`; whitespace-only name and number → "Blank jerseys".
- E2E project scoping (`lib/e2eProjects.test.ts`): update the existing pinned-count test from 20 to the new count, stated once as a constant the SDET sets from the final tag list. Keep "mobile = desktop − pinned" as is.

## Dependencies
- Blocked by: none. It should land **first** in slice 1: every later card's full run is about 6 min cheaper once it's in.
- JCC decision 7 (delete the 4 pixel/layout tests) changes 4 lines of scope. If it's still open when the SDET card starts, the SDET takes option B.

## Notes

**Who does what.** This is a test-only card, so the usual split changes:
- **SDET (acceptance-tests card) does the cut:** the deletes, the pins, the
  slim, the `playerLabel` case, and the `e2eProjects` count. Specs are SDET's
  (`sidestep-sdet` Rules). Commit on `test/TS-01-e2e-cut`.
- **Dev (build card):** the global-setup reuse check (harness code), then the
  full run for Done-when 1, and the `--list` diff for Done-when 2. No app code.
  If the `playerLabel` case is red, the label is wrong. Say so in
  `needs_decision`: don't change app code on this card.
- SDET reviews the dev's diff as usual.

**Review checks (read the diff, not tests)**
- Nothing under `app/`, `components/` or `convex/` changes. In `lib/`, only
  `lib/orderItem/label.test.ts` and `lib/e2eProjects.test.ts` change.
- `playwright.config.ts` is unchanged (`retries: 0`, `workers: 1`).
- Every deleted test has a row in this issue's table. Nothing else is deleted.
- No surviving assertion is loosened.
- `@smoke` membership after the cut: 9 tests, minus none (no smoke test is
  deleted; `proxy-gate.u02:24` keeps its tag after the slim).

**Files likely touched (~19)**
- deleted: `e2e/paste-not-columns.0004.spec.ts`, `e2e/paste-ordered-by.0004.spec.ts`,
  `e2e/preview-only.img04.spec.ts`, `e2e/image-egress.img02.spec.ts`
- changed: `e2e/public-form.0004.spec.ts`, `e2e/size-chips.0004.spec.ts`,
  `e2e/paste-grouped.r204.spec.ts`, `e2e/paste-blank-cells.0004.spec.ts`,
  `e2e/original-download.img05.spec.ts`, `e2e/order-form-sizes.r205.spec.ts`,
  `e2e/proxy-gate.u02.spec.ts`, `e2e/stored-preview.img03.spec.ts`,
  `e2e/image-previews.0004.spec.ts`, `e2e/captain-image-presets.img01.spec.ts`,
  `e2e/design-files.b09.spec.ts`, `e2e/retire-flat-fields.r203.spec.ts`,
  `e2e/support/global-setup.ts`, `lib/orderItem/label.test.ts`,
  `lib/e2eProjects.test.ts`

### Breaks on purpose
| File:line | Encodes the old rule | Update to |
|---|---|---|
| `lib/e2eProjects.test.ts:34-35,43,46-47` | exactly 20 `@pinned-375` tests | the new pinned count (one constant) |
| `e2e/support/global-teardown.ts` egress report | counts `image-egress.img02` among the tests | check it still prints with the test gone; no change expected |

Grepped `pinned-375`, `image-egress`, `img02`, `toHaveLength(20)` in `e2e/`,
`lib/*.test.ts`, `convex/*.test.ts`, `scripts/`.

**Hotspot:** `e2e/public-form.0004.spec.ts` is touched by TS-01, TS-03 and
slice 2's TS-06. Land in that order.

**Branch:** `test/TS-01-e2e-cut` (SDET), then the dev builds on it.
