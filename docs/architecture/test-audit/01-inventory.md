# TA-01: Test inventory and pyramid

2026-10-27, tree at `8f7d3eb`. Audit only. One row per test file is in
`01-inventory.csv` (154 rows). TA-04, TA-05 and TA-06 read that CSV, so keep its columns stable:
`path,layer,cases,subject,protects,ticket_named`.

## How the numbers were made

- **Files:** `find . -path ./node_modules -prune -o -path ./convex/_generated -prune -o \( -name '*.test.ts' -o -name '*.test.tsx' -o -name '*.spec.ts' \) -print`,
  plus `scripts/check-reduced-motion.mjs` added by hand as the one ad hoc test script.
- **Cases:** a static count from the TypeScript AST (`typescript` from `node_modules`), not a test run.
  I did not run vitest or Playwright for this. A case is a call to `it(...)` or `test(...)`, including
  `.skip`/`.only`/`.each` forms, that has a title and a function argument. `describe` is not a case, and
  neither are hooks or Playwright `test.skip(condition)`. `it.each([...])` with an inline array counts one
  case per row. An `.each` over a variable (8 call sites, in `content/faq.approved.test.ts`,
  `lib/designAsset.test.ts`, `lib/images.img01.test.ts`, `lib/orderItem/paste.test.ts`,
  `components/marketing/FaqSection.content.test.tsx`) counts as 1, so those files run more cases than listed.
  Counting call sites only (every `.each` = 1) gives lib 772 and tsx 305. The seed facts in the backlog file
  said lib ~766 and 38 tsx files. The real numbers are 803 (with rows expanded) and 37 files.
  `check-reduced-motion.mjs` counts as 4, one per animation it checks.
- **layer:** chosen from the path. `lib/**` is lib-unit, `convex/**` is convex-integration, `**/*.test.tsx` is
  tsx-frozen, `e2e/**` is e2e. `app/page.test.ts`, `content/*.test.ts` and the motion script are other.
- **ticket_named:** `y` when the file's basename carries a ticket id (`.r201.`, `.img03.`, `.0004.`,
  `.0004-lightbox.`, `.b09.`, `.u01.`, `.l06.`). A ticket id that only shows up in test titles does not count.
- **protects:** my call, made from each file's `it`/`test` titles (scratch dump of every title:
  scratchpad `ta01/out.json`). Where one file mixes ownership checks with rules, it is `mixed`.

## The pyramid

```
                    ┌──────────────────────┐
                    │ e2e  25 files  54    │  on demand: npm run e2e / e2e:full
                    │ (x2 projects = 88)   │  dev Convex + Clerk, ~13 min wall
                 ┌──┴──────────────────────┴──┐
                 │ tsx-frozen 37 files 312    │  on demand only: npm run test:frozen
                 │ (not maintained, not gated)│
             ┌───┴────────────────────────────┴───┐
             │ convex-integration 32 files 431    │  verify (npm test)
         ┌───┴────────────────────────────────────┴───┐
         │ lib-unit 56 files 803                      │  verify (npm test)
     ┌───┴────────────────────────────────────────────┴───┐
     │ other 4 files 39: app/page.test.ts, content/ x2    │  3 in verify, check-reduced-motion
     │ (35 in verify), check-reduced-motion.mjs (4)       │  on demand
 ┌───┴────────────────────────────────────────────────────┴───┐
 │ static: tsc --noEmit + eslint                              │  verify
 └────────────────────────────────────────────────────────────┘
```

| Layer | Files | Cases | Ticket-named files (cases) | Runs in |
|---|---|---|---|---|
| lib-unit | 56 | 803 | 14 (102) | `npm run verify` → `npm test` (`vitest.config.ts` excludes `e2e/**`, `**/*.test.tsx`) |
| convex-integration | 32 | 431 | 15 (127) | `npm run verify` → `npm test` |
| other (`.ts`) | 3 | 35 | 0 | `npm run verify` → `npm test` |
| other (script) | 1 | 4 | 0 | on demand, `node scripts/check-reduced-motion.mjs` |
| tsx-frozen | 37 | 312 | 0 | on demand, `npm run test:frozen` (`vitest.frozen.config.ts`) |
| e2e | 25 | 54 | 21 (49) | on demand, `npm run e2e` / `e2e:full` (`playwright.config.ts`) |
| **Total** | **154** | **1,639** | **50 (278)** | |

The verify gate (`scripts/verify.mjs`) runs typecheck, lint and `npm test`. That covers **91 files and
1,269 cases**. Everything else runs only when someone asks for it.

E2E runs every test in a `desktop` project and a `mobile` project. `mobile` uses
`grepInvert: /@pinned-375/`, and 20 tests carry that tag (asserted by `lib/e2eProjects.test.ts`). So
54 tests make 54 + 34 = **88 executions** per full run. The 2026-10-24 timed run had 82 executions
(76 passed, 6 skipped) at 13.1 min wall (`docs/architecture/process-e2e-timed-run.md`). Four specs have
conditional `test.skip(...)` (`order-lock`, `admin-gate.b10`, `original-download.img05`,
`public-form.0004-lightbox`). None of the vitest files has `.skip` or `.only`.

## What each layer protects (files / cases)

| protects | lib-unit | convex-integration | tsx-frozen | e2e | other |
|---|---|---|---|---|---|
| business-rule | 46 / 743 | 7 / 70 | – | 1 / 1 | 2 / 32 |
| auth-ownership | 2 / 14 | 3 / 36 | – | 3 / 5 | – |
| data-invariant | 1 / 5 | 10 / 59 | – | 2 / 3 | – |
| ui-wiring | 1 / 11 | – | 37 / 312 | 14 / 36 | 1 / 4 |
| ticket-regression | 5 / 16 | 1 / 4 | – | 4 / 7 | 1 / 3 |
| mixed | 1 / 14 | 11 / 262 | – | 1 / 2 | – |

Notes on the table:
- Most of convex's "mixed" files are the per-module suites (`designs` 82, `admin` 47, `orderForms` 29,
  `orders` 23, `rosterEntries.r201` 20, `orderLock.l06` 20). Each one interleaves happy paths with
  reject-the-wrong-caller cases. Matching titles against
  `/different captain|another captain|someone else|non-admin|unauthenticated|signed[- ]out|anonymous|only an admin|not expose|another user/`
  finds about **49 authorisation cases in convex**, 2 in e2e, 2 in tsx and 1 in lib. Auth is tested,
  but almost all of it sits inside mixed files and not in dedicated ones.
- 4 of lib's business-rule files test tooling and not the product: `e2eEgress`, `e2eProjects`,
  `e2eReceipt`, `treeHash` (37 cases together). Convex's data-invariant row is mostly test and
  migration plumbing: `_devSeed`, `_e2e*`, `_migrations.r201/r203`, `retireLegacy.l06` (42 cases).
- Four files are **source scans**, which grep the repo and don't exercise behaviour:
  `lib/orderFormRename.l07`, `lib/responsesRetired.guard`, `lib/userMessage.guard`, `app/page.test.ts`,
  plus single cases in `_migrations.r201/r203` and `retireLegacy.l06`. CLAUDE.md asks for no new
  word-ban source scans. These ones were written before that rule or were exempted from it.

## Shape analysis

**The base is wide and healthy.** 1,234 of the 1,269 gated cases (97%) are fast `.ts` tests:
803 pure lib and 431 convex-test. Lib is almost all business rules: validators, the roster paste
parser (5 files, 81 cases), pricing, stages, CSV exports. That is the right place for them.

**Convex is a real integration layer, but every file builds its own harness.** All 32 files call
`convexTest(...)` themselves, 368 times in total (`grep -c "convexTest(" convex/*.test.ts`). There is no
shared module for seeding or identities. Auth and ownership checks are spread through the big mixed
suites. A missing ownership test on a new function is hard to spot, because no single file lists who
may call what.

**The middle is hollow on purpose.** The 312 `.tsx` cases are all UI wiring, and since 2026-10-02 none of
them is gated or maintained (`vitest.config.ts` comment). Component behaviour therefore has no gated test
between a lib function and a real browser. The only things in that gap are the lib helpers that were
pulled out of components (`orderEntry/publicForm`, `theme-transition`, `ownedResource`).

**The top is expensive and mostly tied to tickets.** 21 of 25 specs (49 of 54 tests) carry a ticket
id. 36 of 54 tests are UI-wiring walkthroughs, and most are pinned to 375px. Each one costs a dev
Convex seed and cleanup (232 `npx convex run` calls, 5.1 min of a 13 min run, per the timed-run doc).
Only 4 specs (`order-form`, `order-form-player`, `order-lock`, `portal.smoke`) describe a lasting
workflow and not a single ticket's acceptance step. E2E is a pile of acceptance tests, not a designed
set of journeys.

**Ticket naming reaches every layer.** 50 of 154 files (278 cases) are named after a ticket. In lib and
convex most of those files hold lasting rules under a ticket's name. For example `paste.r204` is the
grouped-paste rule and `rosterEntries.r201` is the roster API. Finding the tests for one module means
globbing `paste*.test.ts` across 5 files, or `imagePreviews*` across 3.

## Blocked / not done

- Case counts are static. A vitest `--reporter=json` run would give exact `.each` expansion, but this
  run was told not to add test load.
- No `## NEEDS DECISION` items.
