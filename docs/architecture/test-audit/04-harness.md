# TA-04: Test harness and reuse

2026-10-27, tree at `cd2e618`. This is an audit only: no test, config or app file was changed, and no vitest or
Playwright run was made. Input is the TA-01 index (`01-inventory.csv`, `01-inventory.md`).

## How the numbers were made

Scripts are in the session scratchpad `ta04/`, which is not in the repo:

- `helpers.cjs`: walks the TypeScript AST and lists every **top-level** helper (function, arrow-function const,
  or `UPPER_CASE` const) in each test file, with its start line and line count. Output files:
  `convex_helpers.tsv` (126 rows), `lib_helpers.tsv` (103), `e2e_helpers.tsv` (79). Helpers declared inside a
  `describe` are missed, for example `intakes.test.ts:146`. So the line totals are a floor.
- `cat.py`: sorts the convex helpers into the categories below by name.
- `inline.cjs`: AST pass that finds `ctx.db.insert` / `t.run` / `withIdentity` / `convexTest` **inside**
  `it()`/`test()` bodies, kept apart from those in helpers.
- `e2e.py`: regex counts per spec (imports, waits, selectors, contexts).
- Plain counts: `/usr/bin/grep -o PATTERN convex/*.test.ts | wc -l` (hits) and `grep -l … | wc -l` (files).

"Lines" means lines of source spent on the pattern, counted from the helper's first line to its last.

---

## 1. Convex tests (32 files, 12,642 lines, 431 cases)

### 1.1 Every file builds its own harness

| Boilerplate | Files | Hits | Note |
|---|---|---|---|
| `const modules = import.meta.glob("./**/*.*s")` | 32 | 32 | identical everywhere |
| `convexTest(schema, modules)` | 32 | 363 (+5 with `legacySchema`) | 354 inside `it()` bodies, the rest inside a file's `seed()`/`setup()` |
| `// @vitest-environment edge-runtime` | 29 | 29 | `node` in the 3 `imagePreviews*` files (sharp). `admin.test.ts:1` starts with a BOM |
| `import { convexTest }…schema…api…Id…` header | 32 | ~6 lines each | ~190 lines |
| test-handle type alias | 24 | | 3 spellings, see §1.3 #6 |

### 1.2 Pattern catalogue (file-private helpers)

From `convex_helpers.tsv` + `cat.py`. 126 top-level helpers in 31 of the 32 files, **~2,420 lines** in total
(19% of all convex test lines). Only `users.test.ts` has none.

| Pattern | Files | Helpers | Lines | Raw call sites in whole suite |
|---|---|---|---|---|
| **Identity / persona** (`seedUser`, `seedCaptain`, `seedOwner`, `seedAdmin`, `identity`, `_e2e` `setup`) | 13 | 14 | ~235 | `ctx.db.insert("users"` 45 hits / 32 files; `withIdentity(` 43 / 21 files; `isAdmin: true` 57 / 7 files |
| **Scenario / "world"** (`seedWorld`, `seed`, `seedOrder`, `seedRun`, `seedForm`, `seedCaptainWithOrder`, `seedPublicRun`, `seedDesign`…) | 23 | 30 | ~1,280 | `insert("designs"` 40 / 26; `insert("orders"` 26 / 20; `insert("orderForms"` 17 / 14 |
| of which legacy-schema seeds (`_migrations.r201/r203`, `retireLegacy.l06`) | 3 | 5 | ~190 | these should **not** move into a shared harness |
| **Roster / items** (`seedItem`, `seedPlayer`, `insertPlayer`, `insertItem`, `insertFanItem`, `seedEntry`, `insertEntry`) | 8 | 11 | ~390 | `insert("rosterEntries"` 13 / 11; `insert("orderItems"` 12 / 11 |
| **Assets / storage** (`seedAsset`, `seedDesignAsset`, `insertAsset`, `attach`, `fakeFile`, `blob`…) | 7 | 10 | ~180 | `insert("designAssets"` 15 / 13; `ctx.storage.store` 20 / 14 |
| **Confirm / lock stage** (`confirmOrderSize`, `confirmDirectly`, `lock`, `stages`, `fullStages`, `isConfirmed`, `CONFIRMED`) | 8 | 12 | ~85 | `"Order Size Confirmed"` literal 11 / 7 |
| **Read-back** (`allItems`, `allEntries`, `liveItems`, `entriesOf`, `itemsOf`, `roster`, `getEntry`, `assetsOf`, `scheduledGenerates`…) | 11 | 25 | ~180 | |
| **Error assertion** (`expectUserError`, `userError`, `rejection`, `expectCustomerCopy`) | 5 | 6 | ~60 | `.rejects` 201 / 19 files; `toThrow` 113 / 18 |
| **Time constants** (`ONE_DAY = 24*60*60*1000`) | 7 | 7 | 7 | `Date.now()` 170 / 32 files |
| **Clock / scheduler** | 2 | 2 | ~12 | `vi.useFakeTimers` 2 files (`imagePreviews.test.ts:21`, `imagePreviews.previewOnly.test.ts:21`); `_scheduled_functions` read by hand in the same 2; `finishAllScheduledFunctions` 0 |

Seeding also happens **inside test bodies** (`inline.cjs`): 31 `t.run(...)` blocks with `ctx.db.insert`, ~394 lines,
in 12 files. Most are in `orderForms.test.ts` (16 inserts, 159 lines), `_e2e.test.ts` (55 lines) and
`orders.test.ts` (33 lines).

The same fixture literals are copied across files: `hasOwnDesign: false` 29 hits / 21 files,
`estimatedQuantity: 12` 20 / 16, `teamName: "Falcons"` 16 / 12,
`internalStages: [{ name: "Inquiry"…` 13 / 13, `sizeOptions: [` 18 / 14, `namesMode:` 44 / 14,
`overviewBlocks(` 54 / 23, and the two-design `["Home", "Away"]` world 7 / 6.

### 1.3 Inconsistencies: the same thing done differently

1. **The user/persona helper has 5 signatures and 6 return names.**
   - `seedUser(t, subject, overrides{email,name,isAdmin})` returning `{ userId, asUser }`: `admin.test.ts:14`.
   - The same body with `opts` returning `{ userId, as }`: `orderItems.test.ts:28`, `orderLock.l06.test.ts:33`.
   - `seedUser(t, subject, isAdmin = false)` returning `{ userId, as }`: `rosterEntries.r201.test.ts:28`, `rosterEntries.r304.test.ts:22`.
   - Fixed default subject and fixed email `captain@example.com`, returning `asUser`: `orders.test.ts:15` (`seedCaptain`).
     `designs.test.ts:16` (`seedOwner`, `owner@example.com`) does the same.
   - `seedAdmin` returns **only the identity, with no userId**: `designs.test.ts:38`.
   - An inline `mkUser` inside `seed()`, with identities made later through an `as(subject)` closure: `designs.b09.test.ts:16,72`.
     `designs.removeAssetPreview.img03.test.ts:59` and `rosterEntries.copy.test.ts:56` do the same.
   - Persona objects are named `captain`/`admin`/`fan`/`otherFan` (`readers.r203.test.ts:79-94`,
     `orderPlayers.r202.test.ts:98`), `asCaptain` (`submitOrder.test.ts:103`), or
     `asOwner`/`asStranger`/`asStaff` (`designs.originalUrl.img05.test.ts:94`).
2. **The admin persona has no single shape.** Subjects in use: `"admin"` (`orderLock.l06.test.ts:59`,
   `intakes.test.ts:157`), `"user_staff_clerk"` (`designs.test.ts:38`), `"user_admin_clerk"`, `"staff"`.
   `intakes.test.ts:157` makes the identity with a subject only and no email or name, while every other file
   passes all three. All of them set the `users.isAdmin` cache by hand. That matches `_auth.ts:43`, but nothing
   names this as "the cache the Clerk sync writes" (see the CLAUDE.md admin rule).
3. **"Confirm the order size" is written 4 ways, and they behave differently.**
   - *Append* a stage, even when one is already there: `orders.test.ts:68`, `orderForms.test.ts:54`,
     `orderItems.test.ts:105`, `rosterEntries.r201.test.ts:90` (`lock`, which also asserts
     `INTERNAL_STAGES` contains the name on every call).
   - *Replace* the stage: `orderLock.l06.test.ts:177` (`confirmDirectly` filters it out first).
   - Build the *full* stages array: `orderLock.l06.test.ts:167` (`stages()`), `admin.test.ts:57` (`fullStages`).
   - *Inline*: `submitOrder.test.ts:78`.
   The name is a string literal in 4 files, a local `CONFIRMED` const in 3 (`orderLock.l06:27`, `orderPlayers.r202:24`,
   `rosterEntries.r201:22`), and never imported from `lib/orderStages.ts:13`. An append can leave two
   "Order Size Confirmed" stages on one order, which the real `admin.ts` gate never does.
4. **Rejections are asserted 3 ways.**
   - `expectUserError` (`orderItems.test.ts:178`, `submitOrder.test.ts:182`) and `userError`
     (`orderLock.l06.test.ts:195`) are byte-for-byte the same 12 lines under two names.
   - `rejection` (`orderPlayers.r202.test.ts:166`, `rosterEntries.r201.test.ts:183`) returns the error and not its data.
   - The other 15 files use `await expect(...).rejects.toThrow(...)` inline. **21 of those are a bare `.toThrow()`** in
     10 files (`rosterEntries.r304` 6, `orderLock.l06` 3, `b09`, `_e2e`, `orderForms`, `readers.r203` 2 each, and others).
     A bare `.toThrow()` passes on *any* error, including an argument-validator failure, so an auth test can pass
     without auth ever running.
   - Auth failures are matched with five different regexes: `/access/i` ×12, `/Admin access required/` ×9,
     `/Not authenticated/` ×5, `/don't have access/` ×3, `/not yours/` ×2.
5. **The test handle is created in two places.** In about 19 files the test makes `t` and passes it to helpers.
   In 13 files (`b09`, `img05`, `removeAssetPreview.img03`, the 3 `imagePreviews*`, `originalAccess`,
   `orderForms.previewImage.img03`, `orderEntries.l04`, `retireLegacy.l06`, the 3 `_e2e*`), `seed()`/`setup()`
   makes `t` itself and returns `{ t, ... }`. The second style is already a small harness per file.
6. **The handle type is spelled 3 ways.** Inline `ReturnType<typeof convexTest>` appears 31 times in 11 files
   (`orders.test.ts:16`). `type T = TestConvex<typeof schema>` is in 10 files (`orderItems.test.ts:24`).
   `type Test = …` is in 3 (`designs.test.ts:14`).
7. **Design fixtures don't match production.** 4 files insert `blocks: []`
   (`designs.originalUrl.img05.test.ts:33`, among others), 23 use `overviewBlocks(...)`, and `_e2e.ts:69` uses
   `prepareBlocks(overviewBlocks(...))` plus silhouette fields. So each layer seeds a different "valid design".
8. **Scheduler handling is ad hoc.** Only 2 files fake timers. Both copy the same `scheduledGenerates` reader
   (`imagePreviews.test.ts:87`, `imagePreviews.previewOnly.test.ts:103`). The suite never uses convex-test's
   `finishAllScheduledFunctions`, so scheduled work that other mutations queue is never run or asserted.
9. **The "two captains" world is built twice in different shapes.** `rosterEntries.r201.test.ts:44` makes a
   captain, an `other` captain with their own order, and an admin. `orderLock.l06.test.ts:54` makes a captain
   and an admin, with an optional run. Their return shapes differ (`otherOrderId`, `awayId` vs `orderFormId`).

## 2. Lib tests (56 lib + 3 other `.ts` files)

Lib is close to clean. Its tests are pure functions with fixed inputs, so they need no harness.

- `Date.now()` hits: 0. Fake timers: 1 file. Time comes in through a `NOW` const in 6 files, which uses two
  different epochs: `1_800_000_000_000` (`lib/adminRecords.test.ts:14`, `lib/orderForm/lock.l06.test.ts:6`)
  and `Date.parse("2026-05-22T12:00:00.000Z")` in the other 4. This is harmless, but it is two conventions.
- Helper names repeated across files (`lib_helpers.tsv`): `validInput` ×4 (47 lines; a different domain each
  time, so not real duplication), `line` ×3 (21 lines, different `Line` types), `item` ×2, and `ROOT` +
  `sourceFiles` in the 3 source-scan guards (`responsesRetired.guard`, `userMessage.guard` share 19 lines).
- Shared domain sample data (`"Falcons"`, size lists `["S","M","L"…`) shows up in only 3 files.

**Recommendation: no lib harness.** At most, add one shared `NOW` and drop the source-scan helper
duplication when TA-06 rules on the guards.

## 3. E2E specs (25 specs) against `e2e/support/*`

### 3.1 Support use

| Check | Files | Hits | Verdict |
|---|---|---|---|
| import `test` from `./support/fixtures` | 25 / 25 | | good |
| import seeds from `./support/convex` | 24 / 25 | `seedOrder(` 52 | good; `portal.smoke` seeds via `seedOrder` too |
| raw `execSync` / `npx convex run` in a spec | 0 | 0 | no bypass |
| own login (Clerk `signIn` in a spec) | 0 | 0 | the 2 hits in `proxy-gate.u02.spec.ts:5,11` are comments; login is only in `global-setup.ts` |
| `import type … from "@playwright/test"` | 16 | 16 | types only, fine |
| `waitForTimeout` / `setTimeout` sleeps | 0 / 0 | | good (`setTimeout` hits are `test.setTimeout`) |
| `waitForLoadState("networkidle")` | 7 | 12 | discouraged by Playwright; most are waiting for a preview image |
| `test.setTimeout(120_000–180_000)` | 5 | 10 | preview generation; `PREVIEW_WAIT_MS` is defined twice (`preview-only.img04:19`, `stored-preview.img03:23`) |
| `{ timeout: 30_000 }` on one expect | 4 | 5 | same cause |

### 3.2 Helper code duplicated across specs

From `e2e_helpers.tsv`. 79 top-level helpers, 677 lines in total.

| Helper | Specs | Lines | Variants |
|---|---|---|---|
| `isoDate(daysAhead)` | 11 (12 copies) | 35 | a 2-line arrow (`image-egress.img02:16`), a 4-line function (`order-form-player:10`), a 3-line one (`proxy-gate.u02:20`) |
| `makeOrderForm(page, orderId)` | 6 | 98 | `size-chips.0004:40` and `public-form.0004:28` assert the link matches `/run/<id>`. `image-egress.img02:19` does not |
| the same "make an order form + copy link" UI flow written **inline** | 6 more | ~60 | `order-form-player:26`, `proxy-gate.u02`, `retire-flat-fields.r203`, `stored-preview.img03:126`, `preview-only.img04`, `order-form` |
| `copyLink` | 2 | 10 | |
| `openAsPlayer` / `submitAsPlayer` | 2 + 2 | 46 + 78 | `public-form.0004:60`, `public-form.0004-lightbox:44`; `order-form-sizes.r205:50`, `size-chips.0004:58` |
| `sheet` / `rows` / `paste` (roster sheet page helpers) | 5–6 | 45 | the 4 `paste-*` specs plus `order-list-players.r202`, `size-chips` |
| `parseCsv` | 2 | 50 | `paste-ordered-by.0004:156`, `retire-flat-fields.r203:21` |
| `LIGHT` roster fixture text | 2 | 42 | `paste-blank-cells.0004:35`, `paste-not-columns.0004:56` |
| `STORAGE_ID` / `storageIdOf` | 3 | 7 | |
| Next error-overlay check | 2 | 12 | `design-files.b09:22` `noOverlay`, `public-form.0004-lightbox:99` `expectNoNextErrorOverlay` |
| **Duplicated in total** | | **~485** | |

**The anonymous "player" context bypasses the fixture's error guard.** 11 specs call `browser.newContext({
storageState: { cookies: [], origins: [] } })`. The literal is copied 12 times; only `proxy-gate.u02:18` names
it (`SIGNED_OUT`). `fixtures.ts` wires its console/pageerror collector to `page` only. So:

- 6 specs copy the listener and the ignore list `/React DevTools|Clerk has been loaded|Fast Refresh|HMR/`
  by hand (`image-previews.0004:57`, `order-form-player:41`, `order-form-sizes.r205:62`,
  `public-form.0004-lightbox:55`, `public-form.0004:71`, `size-chips.0004:71`). That is a second copy of
  `fixtures.ts`'s `IGNORED`, and it will drift.
- `proxy-gate.u02:54` collects `pageerror` only, not console errors.
- **4 specs collect nothing on the player page**: `image-egress.img02:87`, `preview-only.img04:119`,
  `retire-flat-fields.r203:140`, `stored-preview.img03:134`. The "every step checks for no console errors"
  rule does not hold for those pages.
- Contexts are closed inline (`ctx.close()`), not in a `finally`, so a failing assertion leaks the context.

### 3.3 Selector strategy

All 25 specs together, from `e2e.py`: `getByRole` 260 (61%), `getByText` 82 (19%), `getByLabel` 51 (12%),
`.locator(css)` 20 (5%), `getByTestId` 13 (3%; only `pool-asset` and `lightbox-image`). The suite is role-first,
which is good. The CSS outliers:

- `img[alt*="main image" i]` appears 9 times in 6 specs (`public-form.0004:84`, `stored-preview.img03:82,145`, …).
  `getByRole("img", { name: /main image/i })` says the same thing.
- **The one brittle selector:** `design-files.b09.spec.ts:116`, `xpath=ancestor::div[contains(@class,'rounded-lg')][1]`.
  It is tied to a Tailwind class.
- `form button[aria-expanded]` at `public-form.0004:239,302`. This could be `getByRole("button", { expanded: … })`.

---

## 4. Proposal

### 4.1 One scenario builder for both layers (ties to P4)

Audit P4 (`docs/architecture/process-e2e-audit.md`, §P4) wants one composite `_e2e:seedScenario` per test
instead of 2–4 `npx convex run` spawns. The convex harness needs the same thing in memory. Both should call
**one** builder, so that unit tests, E2E and `_devSeed` all seed the same "valid order":

```
convex/_scenario.ts            deployed (single dot); plain functions over MutationCtx, no registered functions
  buildScenario(ctx, owner: Id<"users">, spec: ScenarioSpec, opts?: { tag?: string }): Promise<Scenario>
convex/_e2e.ts                 + seedScenario = internalMutation → buildScenario(ctx, userByEmail(email), spec, { tag })
convex/harness.testkit.ts      test-only. The second dot makes the Convex bundler skip it (it skips any file
                               with more than one dot), and vitest's include doesn't match it
e2e/support/convex.ts          + seedScenario(tag, spec, as?) → one `npx convex run`
```

```ts
type ScenarioSpec = {
  designs?: number | string[];                       // default ["Kit"]; real overviewBlocks + silhouette fields
  run?: false | { deadlineDays?: number; status?: "open" | "closed";
                  namesMode?: "open" | "pick"; sizeOptions?: string[] };   // default: no run
  players?: SeedItem[];                              // through resolveEntry, as _e2e:seedItems does today
  confirmed?: boolean;                               // sets the stage the way admin.ts does (replace, never append)
  files?: { kind: "png" | "pdf"; isMain?: boolean; preview?: boolean }[];  // E2E only for preview: true
};
type Scenario = { orderId; designId; designIds; orderFormId: Id<"orderForms"> | null;
                  runPath: string | null; entryIds; assetIds };
```

### 4.2 Convex harness: `setup()`

Most of the interface is one function. Everything else hangs off the object it returns.

```ts
// convex/harness.testkit.ts
/// <reference types="vite/client" />          // it calls import.meta.glob (guidelines §Testing)
export function setup(opts?: {
  schema?: "current" | "legacy";               // legacy for _migrations / retireLegacy
  fakeTimers?: boolean;                        // vi.useFakeTimers + scheduled.finish()
}): Promise<Harness>;

type Persona = { userId: Id<"users">; query; mutation; action };   // a users row + t.withIdentity, made together
type Harness = {
  t: TestConvex<typeof schema>;                // the escape hatch: t.run, t.query as anonymous
  captain: Persona; stranger: Persona; admin: Persona;   // made lazily on first access, one subject scheme
  user(name: string, o?: { admin?: boolean }): Promise<Persona>;
  seed: {
    order(spec?: ScenarioSpec & { owner?: Persona }): Promise<Scenario>;   // → buildScenario
    asset(designId, o?): Promise<Id<"designAssets">>;
  };
  confirm(orderId, on?: boolean): Promise<void>;   // the one place the stage is written
  read: { order(id); entries(orderId); items(orderId, o?: { live?: boolean }); assets(designId) };
  rejects(fn: () => Promise<unknown>, kind?: "auth" | "admin" | "owner" | RegExp): Promise<string>;
  scheduled: { list(): Promise<…>; finish(): Promise<void> };            // only with fakeTimers
  days(n: number): number;                     // Date.now() + n·ONE_DAY
};
```

The defaults hide the internals. Personas use one subject and email scheme (`captain@example.com` …), and the
admin persona sets `users.isAdmin` with a comment that it stands in for the Clerk-synced cache. `rejects()`
always asserts `ConvexError` (`_auth.ts` throws it for every auth failure), so it cannot pass on a validator
error the way a bare `.toThrow()` can. `kind` maps to the canonical `_auth.ts` messages in one table, so tests
match a category and do not pin copy. `seed.order()` returns every id a test needs.

Not in the harness: the legacy-schema seeds (about 190 lines, which stay in their migration files) and
`users.test.ts`'s Clerk `fetch` stubs. Each file keeps its own `@vitest-environment` line.

### 4.3 Before / after: convex

`rosterEntries.r201.test.ts:291`. **Before**: the test body is 17 lines, and it depends on 93 lines of
file-private setup: `seedUser` 13, `seedWorld` 44, `lock` 12, `rejection` 10, `allEntries` 7, `allItems` 7.
Some of the same helpers are copied in `rosterEntries.r304`, `orderLock.l06` and `orderPlayers.r202`.

```ts
it("a captain on a locked order is rejected, an admin succeeds", async () => {
  const t = convexTest(schema, modules);
  const w = await seedWorld(t);
  await lock(t, w.orderId);
  const args = { orderId: w.orderId, designId: w.designId, name: "Sidestep", number: "72", sizes: SIDESTEP_SIZES };
  await rejection(() => w.captain.as.mutation(api.rosterEntries.add, args));
  expect(await allEntries(t, w.orderId)).toHaveLength(0);
  const res = await w.admin.as.mutation(api.rosterEntries.add, args);
  expect(res.matched).toBe(false);
  expect((await allItems(t, w.orderId)).length).toBe(3);
});
```

**After**: the body is the same size, with no file-private setup.

```ts
import { setup } from "./harness.testkit";

it("a captain on a locked order is rejected, an admin succeeds", async () => {
  const h = await setup();
  const o = await h.seed.order({ designs: ["Home", "Away"], confirmed: true });
  const args = { orderId: o.orderId, designId: o.designId, name: "Sidestep", number: "72", sizes: SIDESTEP_SIZES };
  await h.rejects(() => h.captain.mutation(api.rosterEntries.add, args), "owner");
  expect(await h.read.entries(o.orderId)).toHaveLength(0);
  const res = await h.admin.mutation(api.rosterEntries.add, args);
  expect(res.matched).toBe(false);
  expect(await h.read.items(o.orderId)).toHaveLength(3);
});
```

The "someone else's order" case at `:275` becomes `h.seed.order({ owner: h.stranger })`. The test no longer
needs `otherOrderId`/`otherDesignId` fields on a shared world.

### 4.4 E2E: a `player` fixture, a `seed` path, and `support/pages.ts`

```ts
// e2e/support/fixtures.ts (extends the existing test)
player: Page;                 // anonymous 375×812 context, SAME collector + IGNORED list as `page`,
                              // closed in fixture teardown; egress is already watched via browser.newContext
// e2e/support/convex.ts
seedScenario(tag, spec: ScenarioSpec, as?: As): Scenario     // one spawn, see §4.1
// e2e/support/pages.ts (new)
orderPage(page).makeOrderForm(orderId, { deadlineDays = 14 }): Promise<string>   // asserts /run/<id>
rosterSheet(page).open(orderId) / .paste(text) / .rows()
publicForm(player).open(link) / .submit({ name, email, jersey, number, size }) / .pictures()
isoDate(days), SIGNED_OUT, expectNoNextErrorOverlay(page)
```

**Before**: `e2e/order-form-player.spec.ts`, 70 lines. It has its own `isoDate`, an inline form-making flow,
an inline anonymous context with a hand-copied console listener, and its own `copyLink`.

**After**: about 20 lines.

```ts
import { expect, expectNoHorizontalScroll, test } from "./support/fixtures";
import { seedScenario } from "./support/convex";
import { orderPage, publicForm } from "./support/pages";

test("a player submits through the captain's /run link and the captain sees the item", { tag: "@smoke" },
  async ({ page, player, tag }) => {
    const { orderId } = seedScenario(tag, {});
    const link = await orderPage(page).makeOrderForm(orderId);  // this spec keeps the UI path: it tests the link
    await publicForm(player).submit(link, {
      name: `Pat ${tag.slice(-6)}`, email: `${tag}@example.com`, jersey: "Zephyr", number: "72", size: "M",
    });                                                         // checks scroll before submitting, as today
    await page.goto(`/portal/orders/${orderId}`);
    await expect(page.getByText("Zephyr").first()).toBeVisible();
    await expect(page.getByText("72").first()).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
```

`order-form.spec.ts` and `order-form-player.spec.ts` keep making the form through the UI. The other 10 specs
only need *a* run to exist. They switch to `seedScenario(tag, { run: {} })` and `scenario.runPath`, which
removes one Clerk-bound UI flow from each of them.

### 4.5 Lines saved (estimate)

| Area | Removed | Added | Net |
|---|---|---|---|
| Convex file-private helpers (~2,420 lines, minus ~190 legacy, about 70% replaceable) | ~1,550 | | |
| Convex inline seeding in test bodies (394 lines, about 60%) | ~240 | | |
| Convex per-file headers / type aliases | ~130 | | |
| `harness.testkit.ts` + `_scenario.ts` | | ~450 | |
| **Convex total** | | | **≈ −1,450 (about 11% of 12,642)** |
| E2E duplicated helpers (~485) + inline make-form in 10 specs (~120) + player listeners (~60) | ~650 | | |
| `support/pages.ts` + `player` fixture + `seedScenario` | | ~180 | |
| **E2E total** | | | **≈ −470 (about 14% of 3,364 spec lines, `cat e2e/*.spec.ts | wc -l`)** |

Run time: P4 already estimates 4–5 min per run from cutting spawns (not yet validated). Seeding the run
instead of driving the UI in 10 specs saves more, but that has not been measured.

### 4.6 Migration order: recommend incremental, with a seeded start

1. **One PR (ss-dev):** add `_scenario.ts` and `harness.testkit.ts` with their own convex-test
   (`_scenario.test.ts`), plus `_e2e:seedScenario`. Migrate the three files that copy the most:
   `rosterEntries.r201`, `orderLock.l06`, `orders`. This proves the interface on real tests.
2. **Rule in the TA-08 protocol:** new convex tests use `setup()`. New E2E specs use `player`,
   `seedScenario` and `pages.ts`. A file that is touched for any reason migrates in the same commit.
3. **Mechanical one-shot sweep (cheap, low risk):** change every bare `.rejects.toThrow()` (21) to `h.rejects`,
   and move the 6 hand-copied player listeners onto the `player` fixture. Both fix a real gap (§1.3 #4, §3.2),
   so they should not wait for files to be touched.
4. **E2E (with P4):** switch the 10 run-only specs to `seedScenario`, and measure with one timed
   `--reporter=json` run, as P4 asks.

A full one-shot sweep of all 32 convex files is not recommended. It is about 1,500 lines of churn with no
behaviour change, and it would collide with the TA-03/05/06 renames and merges of ticket-named files. Migrating
when a file is touched lines up with those merges.

## 5. Hypothesis for TA-02 (not measured)

Per-test setup is **unlikely** to be what vitest reports as *setup/import* time. `convexTest()` runs inside each
test, so its cost lands in test duration. 368 handles at a few ms each plus their `t.run` seeding is real, but it
shows up as `tests`. Three plausible file-level contributors for TA-02 to confirm:

1. `vitest.setup.ts` imports `@testing-library/jest-dom/vitest` and `@testing-library/react` (with react-dom)
   for **every** gated file, including the 91 `.ts` files that render nothing.
2. `server.deps.inline: ["convex-test"]` makes Vite transform convex-test again in every isolated file
   (32 times), along with `schema` + `_generated/api`.
3. `import.meta.glob("./**/*.*s")` is lazy, but the first call into each module imports it (and its `lib/`
   graph) once per file, under isolation.

The harness would neither help nor hurt (1)–(3). If TA-02 confirms (1), the fix is a config change: scope the
setup file to the frozen tsx config.

## NEEDS DECISION

1. **Migration strategy.** A) incremental: 3 reference files, then migrate on touch, plus the mechanical sweep
   of §4.6.3. B) one-shot sweep of all 32 convex files and 25 specs. C) harness for new tests only, never
   migrate. **Recommend A.**
2. **Should the 10 run-only E2E specs seed the order form instead of making it through the UI?** This drops
   UI coverage of "make an order form" from 10 specs and keeps it in 2 (`order-form`, `order-form-player`).
   **Recommend yes.** It is the same trade P4 makes, and form-making stays covered end to end.
3. **Should `_scenario.ts` be shared by `_e2e` and `_devSeed:seedPortalFixtures`?** Using one builder in the
   dev seed too means snap fixtures and tests can't drift. Doing so changes a deployed internal function's
   output shape for `snap.mjs` users. **Recommend yes, but in a later task** and not in the harness PR.
