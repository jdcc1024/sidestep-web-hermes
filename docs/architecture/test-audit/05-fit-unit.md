# TA-05: Fit audit of the `.ts` tests

2026-10-27, tree at `d6755c6`. Audit only. Scope: the 91 `.ts` test files that run in `npm run verify`
(lib-unit 56, convex-integration 32, other 3: `app/page.test.ts`, `content/faq.test.ts`,
`content/faq.approved.test.ts`). File list and case counts come from `01-inventory.csv` (TA-01). Case
counts are static (an `.each` over a variable counts as 1). The 37 frozen `.tsx` files get a short
recommendation at the end. `scripts/check-reduced-motion.mjs` is out of scope because it is not in verify.

Scratch scripts are in the session scratchpad `ta05/`: `churn.py` (commits per test file, co-change with
its source), `churn2.py` (commits by type), `static.py` (long-literal and big-`toEqual` scan). Every
other number below comes from the `grep` / `git` command named next to it.

## Summary

| Verdict | Files | Static cases removed or moved |
|---|---|---|
| keep | 49 | 0 |
| keep (rename only) | 4 | 0 |
| merge into a module file | 22 | ~21 duplicate cases dropped |
| rewrite as behaviour (whole file or some cases) | 8 | ~18 cases dropped or moved to lint |
| delete | 5 | 35 (about 62 once `.each` rows are counted) |
| delete if migrations have run in prod (NEEDS DECISION) | 3 | 22 |
| **Total** | **91** | **~74 of 1,269 gated cases (6%), +22 conditional** |

After the merges and deletes, 91 files become **62** (59 with the migration files gone). `orderEntries.l04` and `orderFormDeadline.captainEmail` fold into other files as well. Almost nothing
the suite guards is lost. Most of the cut is pinned copy, source scans, and the same case written twice
under two ticket names.

**The suite is not over-fitted overall.** Lib is mostly pure rules with derived expectations, for
example `pricing.test.ts:13-53` walks `PRICING_TIERS` instead of pinning prices. Convex tests drive real
functions through convex-test. The problems sit in a few clusters:

1. **Copy locks on content JCC edits** (`content/faq.approved.test.ts`, parts of `content/faq.test.ts`
   and `lib/faq.test.ts`). These are the one place with a measured maintenance cost (see Churn).
2. **Source scans and export-absence checks** left behind by finished tickets (L-05, L-06, L-07, F-02).
3. **Ticket-split files** that cover one module across 2 to 5 files, with cases repeated between them
   (paste ×5, imagePreviews ×3, getPublic image ×3, listMyResponses ×2, originalUrl ×2).
4. **Fixture churn in convex**: when the data model changes, every file that seeds its own world has to
   be edited. That is a harness problem (no shared seed module, TA-01), not over-fitting of assertions.

## Churn

Method: `/usr/bin/git log --follow --format='%h\t%s' -- <test>` for each file. A commit counts as
**non-behaviour** when its subject starts with `refactor:`/`chore:`/`style:` or contains copy, rename,
wording or reword. **Fixture sweep** means a `test:` commit that touched 2 or more test files and is not
an acceptance-test commit ("acceptance", "proposed for SDET", "smoke tests" excluded). **Co-change** means
the same commit also touched the file's source at its current path. Renamed sources (`jerseyRuns.ts` →
`orderForms.ts`) are not followed, so co-change undercounts for `orderForms`.

Top 15 by (non-behaviour + fixture sweep):

| Test file | Commits | Non-behaviour | Fixture sweeps | feat/fix/wip | Co-change w/ source (of which non-behaviour) |
|---|---|---|---|---|---|
| convex/admin.test.ts | 15 | 2 | 1 | 9 | 10 (2) |
| convex/orderForms.test.ts | 15 | 2 | 1 | 9 | 1 (1) |
| convex/submitOrder.test.ts | 10 | 1 | 2 | 5 | n/a (source is `orderEntries.ts`) |
| convex/orderLock.l06.test.ts | 5 | 1 | 2 | 0 | n/a |
| convex/retireLegacy.l06.test.ts | 5 | 1 | 2 | 0 | n/a |
| convex/orders.test.ts | 13 | 2 | 0 | 9 | 8 (0) |
| convex/_devSeed.test.ts | 6 | 1 | 1 | 3 | 4 (1) |
| convex/orderItems.test.ts | 6 | 1 | 1 | 2 | 2 (1) |
| lib/rosterExport.test.ts | 4 | 0 | 2 | 2 | 2 (0) |
| convex/_e2e.test.ts | 3 | 1 | 1 | 0 | 2 (1) |
| convex/_migrations.r201.test.ts | 3 | 0 | 2 | 0 | 0 |
| lib/orderItem.test.ts | 3 | 1 | 1 | 0 | 0 |
| convex/imagePreviews.previewOnly.test.ts | 2 | 0 | 2 | 0 | 0 |
| convex/designs.test.ts | 11 | 1 | 0 | 8 | 7 (1) |
| lib/rosterEntry.test.ts | 7 | 0 | 1 | 5 | 4 (0) |

What it shows:

- **No test file gets edited much on non-behaviour commits.** The maximum is 2. Every non-behaviour
  hit is one of four commits: the L-07 mechanical rename (`04084d4` touched 15 `.ts` test files, `7b98bb7`
  touched 9), and two helper extractions (`529312b` A-06, `fb7f064` A-08) that *added* tests rather than
  fixing broken ones. A rename that changes identifiers has to touch tests, so that is not a brittleness signal.
- **The real churn is fixture reshaping after a data-model change.** R2-02/R2-03 needed
  `a8ef0f5` (8 convex files, +137/−39), `0c9dcb8` (3 files, +169/−93), `2f3f25a` (2 files, +337/−330) and
  `fc2b6d2` (lib, −372 in `orderItem.test.ts`), all from `git show --stat`. Each file seeds orders,
  designs and items inline, so the one schema change was paid for once per file. This belongs to the
  harness finding in TA-01 and TA-06 (a shared `convex/test/seed.ts`), not to this file's verdicts.
- **Copy churn is measured in one place.** JCC's FAQ wording fix `c8b72ff` changed only `content/faq.ts`
  (+17/−24). It then needed the follow-up `bb7d455` "test: follow JCC's FAQ edits": `faq-approved.ts`
  +77 lines changed, `faq.approved.test.ts` 44, `FaqSection.content.test.tsx` 136 (stats from
  `git show --stat bb7d455 c8b72ff`). A 41-line copy edit cost about 250 lines of test edits. CLAUDE.md
  lists `content/` as "editable site copy", so this cost comes back every time JCC edits.

## Static signals (file:line)

**Source-reading tests** (`grep -n readFileSync|readdirSync|existsSync` over in-scope tests):

| File:line | What it reads | Verdict |
|---|---|---|
| lib/orderFormRename.l07.test.ts:59-101 | greps app/components/convex/lib/scripts for `jerseyRun`, `runId`, old export names and file names | delete: L-07 is done, and tsc already catches a stale import |
| lib/responsesRetired.guard.test.ts:22-41 | the route dir no longer exists; no `/run/responses` string; regex on `convex/orderFormActions.ts` source | delete. The URL is built at `orderFormActions.ts:28`. If it is worth keeping, extract the builder and assert its output |
| lib/userMessage.guard.test.ts:44-54 | regex `\b(err\|error\|e)\.message\b` over 4 UI trees | rewrite as an ESLint `no-restricted-syntax` rule. The rule is real (no raw error text reaches a captain), but a lint rule says it at the line, in the editor |
| app/page.test.ts:30-62 | regex over `app/page.tsx` JSX and comments, and over `check-reduced-motion.mjs` source | delete. Its own header says the behaviour is proven in the browser by `check-reduced-motion.mjs`. Add an assertion there that `#faq` has no reveal |
| content/faq.test.ts:113, content/faq.approved.test.ts:104 | `/\$\d/` over `content/faq.ts` source | keep one copy (in `content/faq.test.ts`). It guards "prices come only from lib/pricing.ts" |
| content/faq.approved.test.ts:256-258 | `HeroSection.tsx` source contains "20+ years" | delete (copy pin on another component) |
| convex/_migrations.r201.test.ts:289-295, _migrations.r203.test.ts:270-276, orderLock.l06.test.ts:668-673 | regex over source for `internalMutation(` or for no `export const lock` | rewrite with the `exportArgs`/`isPublic` reflection that `convex/orderItems.test.ts:514-536` already uses. It checks the real export instead of the source text |
| convex/_migrations.r203.test.ts:305-316, retireLegacy.l06.test.ts:121-125 | regex over the `schema.ts` source | delete with the migrations (see NEEDS DECISION). `retireLegacy.l06.test.ts:116` already does it the better way, by reading `schema.tables` |
| convex/retireLegacy.l06.test.ts:142-162 | greps the repo for `orderEntries\|lockSnapshot` | delete (residue guard) |

**Export-absence checks** (assert that something is *not* exported): `lib/orderForm/lock.l06.test.ts:24-28`,
`convex/orderEntries.l04.test.ts:17-25`. Each one guards a deletion that is already finished. Delete them.

**Copy and word-ban assertions:**

- `content/faq.approved.test.ts:114-138`: four `it.each` over 8 entries pin every question, answer and
  fine print verbatim (32 run cases). Lines 147-245 pin more verbatim text, including the full
  design-tips answer at 189-197.
- `content/faq.test.ts:59-70` (exact FAQ order), `:120-132` (colour heading copy), `:134-145`
  (`FAQ_SECTION` eyebrow/heading/subtitle/CTA copy).
- `lib/faq.test.ts:169-174`: pins today's tier prices as a sentence. The comment at 166-168 admits it,
  and the mocked-tiers case at 183-205 proves derivation without the pin.
- Word bans: `convex/orderLock.l06.test.ts:210-211` (`not.toMatch(/jersey run/i)`, `/roster/i` in
  error copy) and `lib/orderFormDeadline.captainEmail.test.ts:21`. The `CONVEX|Request ID` checks at
  `orderLock.l06:212`, `lib/userMessage.test.ts:35` and `lib/orderItem/paste.test.ts:391` are **behaviour**
  (no leaked internals). Keep those.
- Minor single pins: `lib/orderFormDeadline.test.ts:98` (ops email subject; its fixture at :93 still uses
  the retired `/run/responses` URL), `lib/orderItem/paste.test.ts:255` (note text). Loosen them to
  `toMatch` on the key fact when you next touch these files. No verdict change.
- Convex error regexes: 113 `toThrow` calls (`grep -c toThrow convex/*.test.ts`). Almost all use short
  fragments (`/access/` ×12, `/Admin access required/` ×9, `/Not authenticated/` ×5). The 125
  `new ConvexError(...)` throws carry only a message and no code, so a fragment is the only handle the
  tests have. That is acceptable. If JCC wants error copy free to change, the fix is error codes, not
  test edits.

**Mirror tests** (the expected value is computed the way the code computes it):

- `content/__fixtures__/faq-approved.ts:42-46` builds the expected `cost` answer from `priceRange`,
  `formatTierPriceList` and `DESIGN_FEE`, the same calls `content/faq.ts` makes. So
  `faq.approved.test.ts:124` and `:242-245` compare the code with itself.
- `lib/faq.test.ts:185-186`: `priceRange()` vs `Math.min/max(PRICING_TIERS)`. This is harmless because the
  next block mocks the tiers.
- No `expect(f(x)).toBe(f(y))` pattern elsewhere (`grep -nE 'expect\((\w+)\(.*\)\)\.(toBe|toEqual)\(\1\('`).

**Count pins:** `lib/e2eProjects.test.ts:34,43,46` assert exactly 20 `@pinned-375` tests. That breaks
whenever an E2E test is tagged or untagged, and CLAUDE.md says no test counts. The file also spawns
`npx playwright test --list` twice inside verify (timeout 120 s). Rewrite it as set relations: no pinned
test in mobile, all pinned tests in desktop, and mobile = desktop − pinned, using the computed count.

**Large literal `toEqual`** (`static.py`, 8 or more lines): `lib/orderStages.test.ts:23,44` (14 internal
and 8 customer stage names), `lib/orderExport.test.ts:108,131,170,187` (CSV header and rows),
`convex/orderForms.test.ts:192`. These stay. Stage names are stored data and display order is part of
the contract. The CSV column order is the contract with the supplier. They are tables that are *meant*
to be pinned.

## Duplicate coverage

Cases that repeat across files (titles from `grep -nE '^\s*(it|test)\('`):

| Rule | Copies |
|---|---|
| paste: same name, different number = two players | `paste.r204:59`, `paste.r204:172`, `paste.test:302` |
| paste: a 6-cell row is invalid | `paste.r204:84`, `paste.r304:69` |
| paste: match ignores case and spacing | `paste.r204:148`, `paste.test:261` |
| paste: over the row bound parses nothing | `paste.r204:188`, `paste.test:140` |
| paste: a row with no size means the player needs sizes | `paste.r204:74`, `paste.test:202` |
| preview is WebP and at most 2048 px | `imagePreviews.img03:89`, `imagePreviews:170` |
| asset gone before generate leaves no blob | `imagePreviews.img03:109`, `imagePreviews:151` |
| undecodable file leaves no preview | `imagePreviews.img03:168`, `imagePreviews:193` |
| generate is scheduled per type | `imagePreviews:214` (PNG/PDF), `imagePreviews.previewOnly:111` (GIF/SVG/PDF) |
| getPublic mainImage is the preview, never the original | `orderForms.previewImage.img03:95,103`, `orderForms.mainImage:112,188`, `imagePreviews.previewOnly:205,228` |
| listMyResponses: own lines only, [] signed out, removed lines left out | `orderForms.test:927,975,1010`, `readers.r203:161,203,221,231` |
| two emails, same name + number = one entry, two items | `orderPlayers.r202:213`, `submitOrder:769` (same title) |
| submit to a confirmed list is refused | `submitOrder:958`, `orderLock.l06:456`, `orderPlayers.r202:346` |
| confirm gate blocks a named player with no sizes | `orderLock.l06:337-380`, `orderPlayers.r202:442-499` |
| original URL: owner yes, admin yes, other captain no | `designs.originalUrl.img05:101-124` (query), `originalAccess:60-84` (gate) |
| removeAsset deletes the preview blob; refuses a non-owner; keeps the last file | `designs.removeAssetPreview.img03:64,71`, `designs.b09:78,99`, `designs.test:1454,1499,1549` |
| lapsed form reads closed, never locked | `lib/orderForm/lock.l06:11,19`, `convex/orderLock.l06:675`, `convex/orders.test:611` |

The lib-vs-convex overlaps (for example `lib/orderEntry.r205` `cardToLines` vs `submitOrder`, and
`playerKey` vs convex matching) test the rule in lib and the wiring in convex. That is the right split,
so I did not mark them as duplicates.

## Verdict table (non-keep files)

| File | Cases | Verdict | Signal / action |
|---|---|---|---|
| content/faq.approved.test.ts | 22 | **delete** | Verbatim copy lock on JCC-editable content, with a mirror fixture. `c8b72ff`→`bb7d455` cost about 250 test lines for a 41-line edit. Its rules (published set, no `[CONFIRM`, no `$\d`) are already in `content/faq.test.ts`. Delete `content/__fixtures__/faq-approved.ts` with it |
| lib/orderFormRename.l07.test.ts | 4 | **delete** | Residue source scan of a finished rename |
| lib/responsesRetired.guard.test.ts | 3 | **delete** | Source scan for a retired route |
| app/page.test.ts | 3 | **delete** | Regex over JSX. Move the "FAQ not revealed" check into `check-reduced-motion.mjs` (browser) |
| lib/images.img01.test.ts | 3 (15 run) | **delete** | Fully covered by `images.0004.test.ts:50-77`, which loops over every non-original preset |
| convex/_migrations.r201.test.ts | 10 | delete if run in prod | One-shot migration. There is precedent: `renameOrderForms.l07.test.ts` was deleted in `04084d4`, and `backfillDesignBlocks`/`dropFixedRoster` have no tests |
| convex/_migrations.r203.test.ts | 7 | delete if run in prod | Same, plus schema source scan :305 |
| convex/retireLegacy.l06.test.ts | 5 | delete if run in prod | Same, plus repo grep :142 |
| lib/userMessage.guard.test.ts | 5 | **rewrite** (→ ESLint rule) | Durable rule written as a source scan. Keep it until the lint rule lands |
| lib/e2eProjects.test.ts | 4 | **rewrite** | Count pin "exactly 20" (:34,:43,:46). Use set relations; :43 duplicates :34 |
| content/faq.test.ts | 10 | **rewrite** (3 cases) | Drop :59 order pin, :120 heading copy, :134 `FAQ_SECTION` copy. Keep the lint and the PERMANENT_IDS rule |
| lib/faq.test.ts | 12 | **rewrite** (2 cases) | Drop the :169 price pin. Rewrite :175 (drops tiers below 10) on mocked tiers |
| convex/orderLock.l06.test.ts | 20 | **rewrite** (partial) + rename `orderLock.test.ts` | Word ban :210-211. Source read :668 → `isPublic` reflection. Fold the confirmed-list submit case into `submitOrder` |
| convex/orderEntries.l04.test.ts | 4 | **rewrite** → merge | Delete the export-absence cases :17,:23. Move :72,:94 into `orderItems.test.ts` |
| lib/orderForm/lock.l06.test.ts | 4 | **rewrite** + rename `lock.test.ts` | Delete the absence check :24 and the type-level "never locked" :19 |
| lib/orderFormDeadline.captainEmail.test.ts | 2 | **rewrite** → merge | Drop the word ban :21. Move the link case into `orderFormDeadline.test.ts` |
| lib/orderItem/paste.0004.test.ts | 10 | merge → `paste.test.ts` (describe "blank cells") | Ticket split |
| lib/orderItem/paste.r204.test.ts | 21 | merge → `paste.test.ts` ("grouping") | Ticket split; 5 duplicates (see table above) |
| lib/orderItem/paste.r304.test.ts | 9 | merge → `paste.test.ts` ("ordered-by") | Ticket split; 6-cell duplicate |
| lib/orderItem/paste.r305.test.ts | 7 | merge → `paste.test.ts` ("not columns") | Ticket split |
| lib/images.lightbox.test.ts | 4 | merge → `images.test.ts` | Same module |
| lib/publicImage.0004.test.ts | 8 | merge → `designAsset.test.ts` | Tests `toPublicImage` from `designAsset.ts` |
| lib/previewOnly.img04.test.ts | 8 | merge → `images.test.ts` + `designAsset.test.ts` | Tests functions from 2 modules under a ticket name |
| lib/orderItem/label.r304.test.ts | 5 | merge → `label.test.ts` | Same module |
| lib/orderEntry.r205.test.ts | 3 | merge → `orderEntry/form.test.ts` | `cardToLines` lives in `form.ts` |
| convex/imagePreviews.img03.test.ts | 6 | merge → `imagePreviews.test.ts` | 3 duplicates |
| convex/imagePreviews.previewOnly.test.ts | 6 | merge → `imagePreviews.test.ts` | 1 duplicate, plus getPublic overlap |
| convex/orderForms.mainImage.test.ts | 4 | merge → `orderForms.test.ts` (getPublic) | Ticket split |
| convex/orderForms.previewImage.img03.test.ts | 2 | merge → `orderForms.test.ts` | Both cases duplicate `mainImage:112,188` |
| convex/readers.r203.test.ts | 8 | merge → `orderForms.test.ts` (listMyResponses) + `admin.test.ts` (exportOrder) | About 3 duplicates |
| convex/orderPlayers.r202.test.ts | 16 | merge → `submitOrder.test.ts` + confirm-gate describe | 2 duplicates |
| convex/designs.originalUrl.img05.test.ts | 11 | merge → `originalAccess.test.ts` | About 3 gate/query duplicates |
| convex/designs.b09.test.ts | 6 | merge → `designs.test.ts` removeAsset/setMainAsset | 1 duplicate (last file, :99 vs :1499) |
| convex/designs.removeAssetPreview.img03.test.ts | 2 | merge → `designs.test.ts` removeAsset | Keep the preview-blob assertion; :71 duplicates :1549 |
| convex/_e2e.img02.test.ts | 2 | merge → `_e2e.test.ts` | Same module |
| convex/_e2e.keep.test.ts | 2 | merge → `_e2e.test.ts` | Same module |
| convex/rosterEntries.r304.test.ts | 8 | merge → `rosterEntries.test.ts` | Same module |
| convex/rosterEntries.copy.test.ts | 4 | merge → `rosterEntries.test.ts` | Same module |
| convex/rosterEntries.r201.test.ts | 20 | keep (rename → `rosterEntries.test.ts`) | Durable roster API; the merge target |
| lib/images.0004.test.ts | 8 | keep (rename → `images.test.ts`) | Durable optimiser rules; the merge target |
| lib/orderItem/summarizeRoster.r201.test.ts | 7 | keep (rename → `summarizeRoster.test.ts`) | Durable read model |
| lib/rosterEntry/playerKey.r201.test.ts | 5 | keep (rename → `playerKey.test.ts`) | Durable identity invariant |

**Keep (49 files, no flagged signal):** every other lib-unit and convex-integration file. That
includes the big module suites (`designs`, `admin`, `orderForms`, `orders`, `submitOrder`, `users`,
`designBlock`, `intake`, `orderStages`, `rosterExport`, `pricing`) and the tooling tests (`e2eEgress`,
`e2eReceipt`, `treeHash`). `convex/users.test.ts:297,304` (no public `syncUser`, no public function
takes `isAdmin`) are reflection checks on the CLAUDE.md admin rule and should stay.

## Frozen `.tsx` (37 files, 312 cases): recommendation

**Delete all 37, after one extraction.**

- They are outside verify (`vitest.config.ts` excludes `**/*.test.tsx` since `f8cfeef`, 2026-10-03).
  They still cost work: 16 commits after the freeze touched `.tsx` tests
  (`git log --after=2026-10-03 -- '*.test.tsx'`), mostly sweeps (R2-02, R2-03, R2-05, L-07) that kept
  frozen files compiling. A frozen layer that sweeps keep editing still costs, and guards nothing.
- `071193f` (2026-10-08) already retired one frozen suite, so deleting them has precedent.
- Most of their logic already lives in lib with gated tests: block rules in `lib/designBlock`
  (`availableTextFields`, `hasPalette`; 90 cases), the public form in `lib/orderEntry/publicForm`,
  theme in `lib/theme-transition`, image routing in `lib/images` / `lib/designAsset`. The rest is
  UI wiring that E2E walks.
- Several are copy or word-ban tests anyway: `FaqSection.content` (verbatim FAQ),
  `DesignRemoval.test.tsx:113` ("no word from the retired list").
- **Extract before deleting: `components/layout/UserSync.test.tsx` (9 cases).** This is the only
  frozen file guarding security-relevant logic that lives nowhere else. It decides when to refresh the
  Convex admin cache from Clerk (grant at :111, revoke at :120, no-op at :128). The decision is inline in
  `UserSync.tsx` (75 lines, imports only Clerk/Convex hooks). Pull it into a pure
  `lib/userSync.ts` (`shouldRefresh(...)`) with lib-unit tests, then delete the `.tsx`.
- Do not unfreeze any of them as render tests. Each one that carries logic is better served by
  extracting that logic to lib, which is the pattern already used for publicForm and theme-transition.

## NEEDS DECISION

1. **Have `groupOrderItemsIntoRosterEntries`, `stripFlatItemFields` and `retireLegacyRosterTables` run on
   the production deployment?** If yes, delete the 3 test files (22 cases) and, if you like, the three
   migration functions in `convex/_migrations.ts`. The older `backfillDesignBlocks`/`dropFixedRoster`
   already have no tests. If no, keep the files but replace their source scans with `isPublic`
   reflection. *Recommendation: delete after you confirm.* Nothing in `docs/` or `backlog/` records a
   prod run (`grep -rniE` for the three names with prod/ran/deployed found nothing).
2. **Is the FAQ wording locked, or free for you to edit?** CLAUDE.md calls `content/` "editable site
   copy", and `c8b72ff` shows you editing it. But `faq.approved.test.ts` makes every edit a red build.
   *Recommendation: delete the approved-copy lock, keep the content lint (unique ids, permanent ids
   published, no `[CONFIRM`, no typed prices), and review wording from screenshots.*
3. **`userMessage.guard` as a lint rule?** The rule "no raw `err.message` in portal UI" is worth
   keeping. *Recommendation: an ESLint `no-restricted-syntax` rule scoped to the 4 trees, then delete
   the vitest scan.* This touches `eslint.config`, which is a technical choice, but it changes what
   `npm run lint` fails on, so I am flagging it.
4. **Delete the frozen `.tsx` layer** (with the UserSync extraction first)? It reverses the 2026-10-02
   "keep them in the repo" choice. *Recommendation: yes.*
