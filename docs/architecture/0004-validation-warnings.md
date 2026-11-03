# 0004 Phase 2 slice 1: validation warnings (architecture)

Card: `[0004] Technical design + issues: Phase 2 slice 1` (t_f59dfb6c). UX input:
`docs/ux/0004-validation-warnings.md` (t_d482fb12). Next: GATE 1 t_e9322502.

## Decision

Both warnings are **computed in the client from data it already has**. Nothing is
stored, no schema change, no new Convex function, and `lib/orderItem/checks.ts` is not
touched. The one server change is that `rosterEntries.addMany` returns one more count.

```
                     lib/orderItem/numbers.ts  (NEW, pure)
                     sharedNumbers(players) ──► { byPlayer, numbers }
                        ▲            ▲             ▲
 summarizeRoster ─► OrderList.DesignGroup     PlayerSheet        PasteList
 (live players       │ useMemo per design      (typed name+no.   (existing players
  per design)        ├─► PlayerRow chip         vs design)        + preview items)
                     └─► design count line      └─► hint          └─► preview chip

 lib/orderItem/checks.ts  PLAYER_RULES = [needsSizes]   ◄── unchanged. Dup is NOT a Problem.

 lib/orderItem/paste.ts   row.unknownSize kept on the row ─► unknownSizesOf(result) ─► banner
                          (V-03, if Q4 = yes) first-row heading ─► invalid row "skipped"
 convex/rosterEntries.ts  addMany returns { added, updated, jerseys, needSizes } ─► toast
```

Issues (all Phase 2, prefix `V-`, serial because V-02 and V-03 share `paste.ts`):

| Id | Title | Blocked by | Size | Claude (dev) | SDET |
|---|---|---|---|---|---|
| V-01 | Duplicate-number marker: rule, list chip, design line, sheet hint | none | M (~8 files) | ~$4 | ~$3 |
| V-02 | Paste polish: preview dup chip, unknown-size banner, row note, toast count | V-01 | S–M (~8 files) | ~$3 | ~$2.5 |
| V-03 | Paste skips a heading row (only if JCC answers Q4 = yes) | V-02 | S (~4 files) | ~$1.5 | ~$1.5 |

Build estimate: **~$8.5 Claude dev + ~$7 SDET ≈ $15.5** for all three; ~$13 without V-03.

## 1. Duplicate number (V-01, V-02 preview)

### Options

| Option | Verdict |
|---|---|
| **A. Pure `sharedNumbers()` in `lib/orderItem/numbers.ts`, called by each surface over the players it already holds** | **Picked.** Zero server work: `OrderList` already receives every live player per design from `summarizeRoster`, the sheet already receives `players`, and the paste sheet already receives them for its match notes. One function, three callers, one idea of "same number". |
| B. Compute it in `summarizeRoster` and put `sameNumberAs` on `PlayerView` | Rejected. `summarizeRoster` is the server read model shared by exports, the closure email and the confirm gate. Putting a warning on it invites the next person to read it in the gate, which JCC has ruled out. It also doesn't help the sheet or the paste preview, which check *candidate* players that aren't in the read model yet. |
| C. Add a rule to `PLAYER_RULES` with a "warning" severity | Rejected by JCC's decision: `listPlayerProblems` feeds `confirmBlocker`. A severity flag on a blocker list is one missed filter away from blocking. Keeping it a separate module makes "never blocks" structural, not a convention. |
| D. Store it (a flag or a dismissal per pair) | Rejected (UX §5.5). It's derivable, and a stored flag goes stale on every rename. |

### The rule (contract for `sharedNumbers`)

```ts
// lib/orderItem/numbers.ts
export type SharedNumbers = {
  // playerKey → the *other* players on this design with the same number,
  // in input order. Only players that share a number are in the map.
  byPlayer: Map<string, { name?: string; number?: string }[]>;
  // One per shared number, for the design line: { number: "8", players: 2 }.
  numbers: { number: string; players: number }[];
};
export function sharedNumbers(
  players: readonly { name?: string; number?: string }[],
): SharedNumbers;
```

Input is the players of **one design** (the caller filters). Then:

1. A player with no number (after trim) is ignored. That covers the coach with no number
   and the `Blank jerseys` entry.
2. Players are identified by `playerKey` (`lib/rosterEntry/rules.ts`). Two inputs with
   the same `playerKey` are **one** player. This is what lets the paste preview pass
   "existing players + preview items" without an `updated` item flagging the player it
   matched, and lets the sheet pass "design players + what's typed" without the existing
   teal "already on" case also raising the amber hint.
3. Numbers compare by the **same normalisation as the number half of `playerKey`**:
   trim, collapse inner spaces, lowercase. Leading zeros are kept, so `01` ≠ `1` and
   `0` ≠ `00` (UX §5.2, JCC-approved text storage). Implement it by exporting a
   `numberKey(number)` from `lib/rosterEntry/rules.ts` that calls the existing private
   `normalizeKeyPart`, so there is one normaliser, not two.
4. A number held by 2+ distinct players is shared. Each of them maps to the others.

Copy helpers live next to it (`sameNumberText(others)`, `sharedNumbersText(numbers)`)
in the same way `needsSizesMessage` lives in `checks.ts`, so the three surfaces can't
word it differently. Tests assert structure, not the strings.

Complexity: O(n) per design with a `Map`, n ≤ a few hundred. Computed in a `useMemo`
keyed on the design's `players` array, so a Convex update re-runs it once per design.

### Where it renders

| Surface | File | Input to `sharedNumbers` | Output used |
|---|---|---|---|
| List row (captain + admin, locked or not) | `components/orderList/PlayerRow.tsx` | — (gets `sameNumberAs` prop) | outline chip after size chips |
| Design count line | `components/orderList/OrderList.tsx` `DesignGroup` | the design's `players` | `byPlayer` → rows, `numbers` → count line |
| Add/edit sheet hint | `components/orderList/PlayerSheet.tsx` | design `players` minus the player being edited, plus the typed `{name, number}` | `byPlayer.get(playerKey(typed))` → `role="note"` hint |
| Paste preview (V-02) | `components/orderList/PasteList.tsx` | design `players` + preview `kind: "player"` items | `byPlayer.get(item.key)` → chip on `PreviewItem` |
| Public form, footer, confirm gate, CSV | — | not called | nothing |

Nothing about the warning reaches the server, so there is no new auth surface.
`OrderList` on `/admin/orders/[id]` and `/portal/orders/[id]` already gets its players
from queries that enforce admin / list-ownership; this slice only reads what those
already return.

## 2. Bad-paste size polish (V-02)

The parser's behaviour doesn't change (an unknown size still adds the player with no
size line). Changes:

| UX # | Change | Where |
|---|---|---|
| S1 + S4 | Keep the unread value on the row: `RosterPasteRow.unknownSize?: string` (today it's read, then stripped at `paste.ts:435`). Add `unknownSizesOf(result): string[]`, the distinct values (case-insensitive, first spelling kept) across valid rows, in paste order, plus a banner text helper that names up to 3 then `and N more` and lists `SIZE_OPTIONS` itself. A sibling of `looksLikeNotColumns`: presentation-only, outside the parse result's meaning. Banner hidden when `notColumns` shows. | `lib/orderItem/paste.ts`, `PasteList.tsx` |
| S2 | New row note text (`isn't on our size list, so this row adds no jersey.`). **Update** the three regexes that pin the old text at `lib/orderItem/paste.test.ts:236, 245, 330`; don't delete those tests. | `paste.ts:424`, `paste.test.ts` |
| S3 | Toast count of players still needing sizes, from the **server**: `addMany` returns `needSizes`, the players this call created with no size line. | `convex/rosterEntries.ts` `addMany`, `PasteList.tsx` `addedMessage` |

### Toast count: options

| Option | Verdict |
|---|---|
| **A. `addMany` returns `needSizes`** | **Picked.** The toast already reports the server's `added`/`jerseys` (`PasteList.tsx:257`, "The server's counts"). Mixing in a client number would let one sentence disagree with itself when the server re-resolves a "new" player as a match (another tab added them between preview and commit, R2-01). ~5 lines; auth and args unchanged, return type widens. |
| B. Use the preview's `counts.needSize` | Rejected. Zero server change, but it's the advisory number, and the toast exists to say what actually happened. |

`needSizes` definition: count of entries this call **created** (`matched === false`)
that received no size line. A matched player that had no sizes and got none isn't sent
by the client at all (`paste.ts:478`), so this equals the preview's `needSize` whenever
nothing raced.

## 3. Heading-row skip (V-03, only if Q4 = yes)

`parseRosterPaste` marks **line 1 only** as an invalid row with the problem
`Looks like column headings. Skipped.` when no cell in it is all digits and at least
one cell, trimmed and lowercased, is one of `name`, `number`, `#`, `no`, `no.`,
`size`, `how many`, `qty`, `ordered by`. Reusing the `invalid` status means the
preview, the `N skipped` count and `addMany` all handle it with no new branch.

Rejected: skipping heading-looking rows anywhere in the paste (a player called "Size"
on line 9 is real data; only line 1 is where a copied heading lands), and a separate
`"header"` status (a new union member that every consumer must handle, for a row that
behaves exactly like a skipped one).

False positive risk: a real first player whose name *is* a heading word with no number
(`Size,,M`). Acceptable: the row shows as skipped in the preview, and the captain can
add them by hand. A row with a number is never skipped.

## 4. Per-cut size list: the answer (no build issue in this slice)

**Confirmed: no per-cut size list exists today**, with one correction to the card body.

- One global list: `SIZE_OPTIONS` in `lib/orderForm/rules.ts` (XS–4XL). The paste
  parser (`paste.ts:140`), the add/edit sheet (`PlayerSheet.tsx:200`) and
  `orderForms.create` all read it.
- `orderForms.sizeOptions` is **not captain-chosen** (UX found this; I confirmed it).
  `orderForms.create` copies `[...SIZE_OPTIONS]` (`convex/orderForms.ts:199`) and takes
  no size argument; the public form's server check reads it (`convex/orderEntries.ts:111`).
  The schema comment at `convex/schema.ts:76` ("so captains can scope size options") is
  stale. Old forms keep the list they were made with (the dev seed's has 6 sizes).
- `designs.jerseyStyle` is optional free text, edited by the **captain** (portal design
  page, `DesignForm.tsx`) and by admin. It can't key a size list.

### Smallest model (proposed follow-up, for JCC)

| Option | Verdict |
|---|---|
| **A. A TS constant catalogue `lib/cuts.ts` (`CUTS: Record<CutId, { label; sizes }>`) and `designs.cutId: v.optional(v.string())`, validated against the catalogue keys** | **Recommend.** JCC is the only editor of the catalogue, so a code constant (one PR per new cut) beats a table + admin UI. No migration: absent `cutId` = today's adult list, so nothing changes until a cut is picked. |
| B. A `cuts` Convex table with an admin editor | Later, only if JCC wants to add cuts without a deploy. More surface (CRUD, auth, a page) for a list that changes a few times a year. |
| C. Parse `jerseyStyle` text | Rejected. Captain-typed free text can't select a size list reliably. |

What would change in that ticket:

```
lib/cuts.ts  CUTS + sizesFor(cutId?) ── default = today's SIZE_OPTIONS
      │
      ├─► paste.ts sizeOf(cell, sizes)           (parser takes the design's list)
      ├─► PlayerSheet size buttons                (design's list + legacy sizes, as today)
      ├─► sortSizes                               (order comes from the cut, so YS/YM/YL slot in)
      ├─► orderEntries.ts:111 server check        (design's cut, not run.sizeOptions)
      └─► public form size grid per design        (two designs can show two grids)
designs.cutId  set by: setCut mutation — admin-only or captain-from-list (JCC decides)
orderForms.sizeOptions  stop reading; make optional, drop later (no data migration needed)
```

Changing a cut after sizes exist keeps the existing lines (today's legacy-size rule,
`PlayerSheet.tsx:198`) and should warn. Estimated 2 issues (M + M), ~$8 Claude.

Open for that ticket: which cuts and size ranges Sidestep offers; who sets a design's
cut; whether words like `Medium`/`XXXL` are read as sizes; and whether an unread size
should be kept on the player (`askedSize` text on the entry) so JCC sees "youth L"
instead of chasing it. That last one is the only part that needs a schema field.

## 5. Risks and what to test

| Risk | Mitigation / test |
|---|---|
| Someone later wires the dup marker into the gate | Separate module; V-01 Logic + Done-when 3 prove Order Size Confirmed succeeds with a shared number. Review check: `checks.ts` and `convex/_orderItems.ts` unchanged. |
| `01`/`1` treated as equal by a future "helpful" normaliser | Logic test pins `01` ≠ `1` and `0` ≠ `00`, via `numberKey`. |
| The preview flags a player against itself (updated item + existing row) | Rule 2 (dedupe by `playerKey`); Logic test. |
| Re-render cost on big lists | One `Map` pass per design per data change, memoised; n is small. Not measured, not a concern at ≤ 200 players. |
| Old paste tests deleted instead of updated | V-02 review check names the three lines. |
| Row height grows at 375px | Chips already wrap (`flex-wrap`); E2E's 375 no-horizontal-scroll check covers width; height is checked by eye from screenshots. |

Not in this slice (JCC, 2026-11-03): name spelling, roster item validation, roster
count vs order qty, factory export, per-cut sizes.

Side note for a later card, not this slice (UX §5.4): `orderForms.getPublic` returns
each design's named players in **both** names modes (`pickerFor`, `convex/orderForms.ts:76`).
In open mode the form doesn't need them. Low sensitivity (teammates' names and numbers
behind an unlisted link), but it's more than the page uses.
