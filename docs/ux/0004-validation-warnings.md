# 0004 Phase 2 slice 1: validation warnings (UX)

Card: `[0004] UX discovery: Phase 2 slice 1` (t_d482fb12). Next: architect t_f59dfb6c, then
GATE 1 t_e9322502.
Mockup: `docs/ux/0004-validation-warnings/mockup.html` (`?frame=list|sheet|paste|admin&theme=light|dark`),
rendered at 375px by `render.mjs` next to it. Today's paste sheet, as measured:
`today-paste-preview-375.png`, `today-paste-preview-bottom-375.png`.
Names are pseudonyms (the same ones as `0004-roster-import.md`). Numbers, sizes and line
shapes match the real sample.

## TL;DR

Two warnings, two weights, and only one of them ever stops anything.

```
 Needs sizes            filled amber chip, semibold   blocks "Order Size Confirmed" (unchanged)
 Same number as Abbott  amber OUTLINE chip, regular   blocks nothing, ever (new)
```

1. **Duplicate number.** Two players on the same design whose numbers are the same text
   both get an outline chip, `Same number as Brennan`, on the order list row (captain and
   admin share it), in the paste preview, and as a hint in the add/edit sheet. `01` and `1`
   are different numbers. It can't be dismissed, and it goes away as soon as the numbers
   differ. It does not show on the public form.
2. **Bad-paste size polish.** The behaviour stays: an unknown size still lands as "Needs
   sizes". Four copy and layout fixes: a banner that names the sizes we couldn't read and
   lists the ones we can, a truthful row note, a toast that says how many still need sizes,
   and (optional, Q4) skipping a header row so `Name,Number,Size` stops becoming a player.

Build: 2 cards, plus 1 optional (§9). Nothing touches `lib/orderItem/checks.ts`.

---

## 1. Problem and who it's for

Register 0004 `done_when`: *"A customer submits their roster once and it arrives in a
validated, order-ready format — no manual copying, no chasing for missing fields."* The
initiative note says why validation matters: "a wrong size or a duplicate number is a
physical reprint, not an edit."

JCC decided on 2026-11-03 (Discord #office-hours): duplicate numbers are **allowed**, with a
gentle warning only. Rec teams do share numbers (two goalies on #1, a sub wearing a
departed player's number), so blocking would be wrong. But a duplicate nobody meant is the
reprint JCC is worried about, so it should be visible to the captain while they can still
fix it, and to JCC before he sends the order.

- **Captain**, on a phone, building the list: "did I just type 8 twice?" They need to see
  it on the row at the moment they type it, and they need to be told it's OK if they meant it.
- **JCC (admin)**, before confirming the order size: "is anything odd on this list?" He
  needs to see the same marker with no extra click, and to confirm anyway.
- **Player** on the public form: not involved (§5.4).

## 2. What exists today (measured)

Seeded an order and drove it with a throwaway Playwright probe at 375×812 (not
committed). Pasted:

```
Abbott,8,M  /  Brennan,8,L  /  Carver,1,XL  /  Dhillon,01,youth L  /  Evans,23,2T  /  Fraser,43,M,2  /  Gill,21,
```

| Step | What happened |
|---|---|
| Paste preview | Count line `7 new players · 5 jerseys · 3 need sizes`. Abbott #8 and Brennan #8 look like any other rows. Dhillon and Evans show `Needs sizes` plus a 12px grey note: `Row 4: "youth L" isn't a size we make. Nothing added for this row.` Gill (sizes left blank on purpose) shows the same `Needs sizes` chip with no note. |
| Where the size note sits | First unknown-size item at y=647 of 812. The sticky footer starts at about y=743. In a 20-row paste it's below the fold, and the only hint above the fold is "3 need sizes", which mixes "sizes later" (Gill) with "we couldn't read it" (Dhillon). |
| Add | Toast: `Added 7 players and 5 jerseys`. It doesn't mention that 3 still need sizes. |
| Order list (captain) | `Dhillon #01 · Needs sizes`. What the captain typed ("youth L") is gone. Every row is 62px. No duplicate marker on #8. |
| Admin order page | Same `OrderList`, same rows, scrollWidth 375. "Order Size Confirmed" refuses with `3 players need sizes: Dhillon #01, Evans #23, Gill #21` (`convex/_orderItems.ts:250` → `needsSizesMessage`). |

Parser behaviour, from a vitest probe against `lib/orderItem/paste.ts`:

| Pasted size | Read as |
|---|---|
| `2xl`, `XXL` | 2XL (case-insensitive, XXL alias at `paste.ts:140`) |
| `youth L`, `Youth M`, `2T`, `XXXL`, `ML`, `Medium`, `Large` | unknown → Needs sizes + note |
| Header row `Name,Number,Size` | A player called **Name #Number**, Needs sizes, note `"Size" isn't a size we make`. That junk player then **blocks Order Size Confirmed** until someone removes it. |
| Header row with tabs and a 4th column | Skipped row: `"How many" should be a whole number from 1 to 500, not "How many".` |

Components involved: `components/orderList/PlayerRow.tsx` (row chips),
`OrderList.tsx` (`DesignGroup` count line, footer), `PlayerSheet.tsx` (add/edit; already
has a teal `role="status"` notice when the typed name + number match a player,
`PlayerSheet.tsx:388`), `PasteList.tsx` (preview, `notColumns` amber banner at line 182,
count line, toast), `lib/orderItem/paste.ts` (`unknownNote` at line 421).

## 3. Journeys

### Captain: types a number that's taken

```
Order list ─► [+ Add player] ─► Name "Brennan", Number "8"
                 │
                 ▼  (as they type; no submit needed)
           hint: "Abbott already has #8. You can still save, and both jerseys will say 8."
                 │
     ┌───────────┴─────────────┐
     ▼                         ▼
 Meant it: tap Add          Typo: change to 9
 (button unchanged,         hint goes away
  still enabled)
     │
     ▼
 List: Abbott #8   M×1  (Same number as Brennan)
       Brennan #8  L×1  (Same number as Abbott)
 Design line: "7 players · 5 jerseys · #8 on 2 players"
```

### Captain: pastes a team from a spreadsheet

```
[Paste a list] ─► paste rows
   │
   ▼
Banner (only if a size wasn't readable):
  '"youth L" and "2T" aren't on our size list. We have XS, S, M, L, XL, 2XL, 3XL and 4XL.
   Fix them in the box above, or add these players now and pick their sizes later.'
Count line: 7 new players · 5 jerseys · 3 need sizes
Preview: Abbott #8  M×1 (Same number as Brennan)     ← same marker as the list
         Dhillon #01  Needs sizes
           Row 5: "youth L" isn't on our size list, so this row adds no jersey.
   │
   ├─ fix in the box ─► preview updates live
   ▼
[Add to Light] (never disabled by either warning)
   ▼
Toast: "Added 7 players and 5 jerseys · 3 need sizes"
```

### JCC (admin): reviewing before confirming

```
Admin order page ─► same Order list (shared component)
   │  sees: Abbott #8 / Brennan #8 with the outline chip
   │        Dhillon #01 / Evans #23 / Gill #21 with "Needs sizes"
   ▼
Decides about #8: fine as is, or text the captain. Nothing to click on the chip.
   ▼
Picks sizes for the 3 (or the captain does)
   ▼
[✓] Order Size Confirmed  ─► succeeds. #8 shared does not stop it.
```

### Player on the public form

Unchanged. No duplicate marker (§5.4).

## 4. Mockup

`mockup.html`, 4 frames, light and dark, 375px. The render logs scrollWidth = 375 on every
frame, and adding the chip keeps every row at 62px.

| Frame | File | Shows |
|---|---|---|
| 1 list | `list-375-{light,dark}.png` | Captain's order list. #8 shared, #1 and #01 not flagged, Needs sizes unchanged. |
| 2 sheet | `sheet-375-{light,dark}.png` | Add a player with a taken number: the hint, button unchanged. |
| 3 paste | `paste-375-{light,dark}.png` | Size banner, header row skipped (if Q4 = yes), duplicate chips, new row note, `#8` grey like the list (S6). |
| 4 admin | `admin-375-{light,dark}.png` | Locked list, #8 still marked, Order Size Confirmed checked. |

## 5. Duplicate-number warning

### 5.1 It never blocks (stated plainly for the build)

- It is **not** a rule in `PLAYER_RULES` (`lib/orderItem/checks.ts`), and `confirmBlocker`
  doesn't change. "Order Size Confirmed" can be checked with shared numbers on the list.
- No button is disabled or relabelled because of it: `Add`, `Save`, `Add to <design>`,
  `Add another` behave as they do today.
- No confirm dialog, no error toast, no red, no `role="alert"`.
- CSV exports don't change.
- It is not stored anywhere. It's computed from the players already loaded, so it appears
  and disappears with the data.

### 5.2 The rule

Two players are flagged when all of these hold:

1. They're on the **same design**. Numbers print per design. A team with a home and an away
   kit has #8 on both, and that's the same person, not a duplicate. Flagging across the
   whole order would mark every player on every two-kit team.
2. Both have a number. A coach with no number, or the `Blank jerseys` entry, is never flagged.
3. The numbers are **the same text** after trimming and collapsing spaces (the number half
   of `playerKey`'s normalisation in `lib/rosterEntry/rules.ts`, so there's one idea of
   "same number" in the codebase). Leading zeros are **not** stripped.
4. They are different players. The same name + number is already one player (`playerKey`),
   so a player can't duplicate itself. Removed players don't count.

**`01` vs `1`: not a duplicate.** The shirt prints the text, and `01` and `1` look different
on a back. Teams pick `0` and `00`, or `1` and `01`, on purpose. Numbers are stored as text
for exactly this reason (`paste.ts:132`: "01 and 0 are both real"). The cost is a missed
warning when a captain meant `1` and typed `01`. That's rare, and the list shows `#01`
plainly, so JCC still sees it at review. Rejected: treating them as equal. That would flag a
deliberate `0`/`00` pair on every hockey team that has one, and a warning that's often wrong
gets ignored.

### 5.3 Where it shows

| Surface | Who sees it | What |
|---|---|---|
| Order list row (`PlayerRow`) | Captain (portal) and JCC (admin). Same component. Also on a locked list. | Outline chip after the size chips: `Same number as Brennan`. With 3 or more on one number: `Same number as 2 others`. |
| Design count line (`DesignGroup`) | Both | `7 players · 5 jerseys · 3 need sizes · #8 on 2 players` in amber-800 text. With more than one shared number: `· 2 shared numbers`. Lets a 20-row list be scanned from the top. |
| Add / edit sheet (`PlayerSheet`) | Both | Hint under the name/number fields, as they type: `Abbott already has #8. You can still save, and both jerseys will say 8.` Not shown when the typed name + number match a player (the existing teal "already on" notice covers that). |
| Paste preview (`PasteList`) | Both | Same outline chip on each preview item, checked against the rest of the paste **and** the players already on the design. |
| Order footer | – | Nothing. The footer is order-wide and duplicates are per design. |
| Public order form | – | Nothing (§5.4). |
| Admin confirm gate | – | Nothing. |

### 5.4 Not on the public form

The player filling in the form can't fix someone else's number, and it isn't their call:
the captain decides who wears what. In fixed mode the player picks a row that already has
its number, so there's nothing to warn about. In "type your own" mode the captain sees the
marker as soon as the order lands on the list. Rejected: a soft "someone already has 8"
note on the form. It would put the captain's decision on a player who can't make it, and it
would lean on the roster `getPublic` already sends (`convex/orderForms.ts:120`, names and
numbers in both modes) to tell strangers who has which number. Whether open mode needs that
roster at all is worth a look by the architect, but it's out of scope here.

### 5.5 Not dismissible

The chip is quiet (an outline, no banner), it disappears as soon as the numbers differ, and
it shows JCC the same thing the captain saw. A "that's fine" button would need stored state
per pair of players, plus a rule for when a dismissal stops applying (a rename, a third #8),
which is a schema change for a chip. Rejected for this slice. If shared numbers turn out to
be common and the chip becomes noise, a dismiss can be a later ticket.

### 5.6 Look and accessibility

- Chip: `rounded-full border border-amber-300 px-2 py-0.5 text-xs font-medium text-amber-800`,
  dark `border-amber-500/40 text-amber-200`, no fill. `Needs sizes` keeps its fill, so the
  two levels can't be confused. amber-800 on white is about 7:1, and amber-200 on the dark
  card passes AA.
- It's text, not an icon, so there's no colour-only meaning. A screen reader reads the row as
  "Abbott #8, M×1, Same number as Brennan".
- The sheet hint is `role="note"` (not `status`, which would announce on every keystroke) and
  uses the same outline amber look.
- Chips wrap, so a long name makes the row taller, never wider. The row's ⋯ button stays the
  same size and keeps its focus ring.
- Rejected: grey text (reads as "2 jerseys", easy to miss, and a missed duplicate is a
  reprint), and red or destructive (reads as an error, which contradicts "allowed").

## 6. Bad-paste size warning: polish

The behaviour stays: an unknown size adds the player with no size line ("Needs sizes"), and
the paste is never rejected for it.

| # | Today | Proposed | Why |
|---|---|---|---|
| S1 | Nothing above the fold separates "couldn't read the size" from "no size given". | When at least one row has an unknown size, an amber `role="note"` banner above the count line, in the existing `notColumns` banner style: `"youth L" and "2T" aren't on our size list. We have XS, S, M, L, XL, 2XL, 3XL and 4XL. Fix them in the box above, or add these players now and pick their sizes later.` It names up to 3 distinct values, then `and 2 more`. If the `notColumns` banner shows, this one doesn't (that problem comes first). | The captain is looking at the box they just pasted into. Naming the value and the valid list lets them fix it there in seconds. Real cases: youth sizes, `Medium`, `XXXL`. |
| S2 | Row note `Row 4: "youth L" isn't a size we make. Nothing added for this row.` | `Row 4: "youth L" isn't on our size list, so this row adds no jersey.` The quoted value is in foreground colour, medium weight. | "Nothing added" is wrong: the player **is** added (the chip right above says Needs sizes). Only the jersey isn't. And "a size we make" turns into a business claim once lists are per cut (§7), while "our size list" stays true. |
| S3 | Toast `Added 7 players and 5 jerseys` | `Added 7 players and 5 jerseys · 3 need sizes` (that last part only when it's more than 0). | Otherwise the captain closes the sheet thinking they're done. |
| S4 | The banner's size list is hard to keep correct. | The banner reads its list from the same constant the parser uses (`SIZE_OPTIONS` today), never typed into copy. | When the per-cut ticket lands, the banner follows it without a copy change. |
| S5 (optional, Q4) | Header row `Name,Number,Size` becomes a player `Name #Number` that blocks confirm. | The **first** row is skipped when no cell in it is a number and it has a cell that reads as a heading (`name`, `number`, `#`, `no`, `size`, `how many`, `qty`, `ordered by`, case-insensitive). The preview shows it as a skipped row: `Looks like column headings. Skipped.` | Copying a whole sheet with the heading row is the most common way to trigger the size warning, and today it leaves a junk player that blocks confirm. This one is a behaviour change, so it's Q4 for JCC. |

**S6. Number colour (JCC, Gate 1 review, 2026-12-07).** Paste preview rows show the number
like the order list: name `font-medium text-foreground`, then `#8` in
`font-normal text-muted-foreground`, the exact span in `PlayerRow.tsx` (lines 86–94). Today
`PasteList.tsx:297` prints `jerseyLabel(name, number)` as one black string. Render name and
number as two parts and reuse PlayerRow's span (lifting it into a shared piece is the dev's
call). Don't pick a grey: `text-muted-foreground` is the token. A row with no number shows the
name alone, a row with neither keeps today's label, and the preview keeps wrapping
(`break-words`) rather than truncating like the list row.

Not changed: the `Needs sizes` chip, the counts, the admin confirm gate message, and the
fact that the typed value is not kept after Add (see §7, last point).

## 7. Per-cut size list (question for the architect, no design here)

**What happens today:**

```
lib/orderForm/rules.ts  SIZE_OPTIONS = XS S M L XL 2XL 3XL 4XL   (one global list)
        │
        ├─► captain's Add/Edit sheet buttons  (SIZE_OPTIONS + any legacy size the player has)
        ├─► Paste a list reads sizes from it  (+ "XXL" alias)
        └─► orderForms.create copies it into orderForms.sizeOptions   (convex/orderForms.ts:199)
                    │
                    └─► public form buttons + server check (convex/orderEntries.ts:111)
```

- **Correction to the card body:** captains don't pick `sizeOptions` today. Since M-05,
  "Make an order form" asks only for a deadline and copies the full list
  (`StartCollecting.tsx:24`, `OrderFormSettings.tsx:43`: "sizes are a fixed catalog nobody is
  asked about"). So "captains never define sizes" is already true in the UI. The schema
  comment at `convex/schema.ts:76` ("so captains can scope size options") is stale.
- Older forms keep the list they were made with. The dev seed's form has 6 sizes (no
  3XL/4XL), so the captain's sheet (8) and that form (6) can already disagree.
- The list is per order form, which means per **order**, and an order spans designs. There's
  no per-design list.
- `designs.jerseyStyle` is free text (≤120 chars), typed by the captain, optional, with the
  placeholder "Soccer jersey". It isn't a pick from anything Sidestep owns.

**What the customer would see if sizes came from the cut:**

- Each design's Add sheet, paste reader and banner would show **that cut's** sizes (for
  example a youth kit with youth sizes), with the message `isn't on the size list for this
  jersey`.
- The public form would need sizes **per design**, not per form: a player ordering on two
  designs might see two different size grids.
- A design with no cut chosen yet would need a fallback. Recommend today's 8 sizes, so
  nothing changes until a cut is picked.
- Changing a design's cut after players have sizes leaves sizes the new cut doesn't have.
  Today's "legacy size stays on the player" rule (`PlayerSheet.tsx:200`) is the obvious
  model, plus a warning.
- The captain wouldn't pick sizes in any of this. They'd pick the cut, or JCC would.

**Questions for the architect (own ticket, not built in this slice):**

1. Can `designs.jerseyStyle` carry the list, or does a cut need to be a Sidestep-owned record
   (a cut table, or a constant keyed by an id) that a design points at? Free text typed by
   the captain can't key a size list.
2. Who sets a design's cut: the captain from a list, JCC only, or both?
3. Does `orderForms.sizeOptions` go away, or stay as a snapshot for old forms?
4. Should the typed value survive an unknown-size paste (for example a "sizes asked for:
   youth L" note on the player), so JCC can see what the captain meant instead of chasing
   it? Today it's lost on Add.

**Questions for JCC for that ticket** (not asked in this slice): which cuts Sidestep offers
and each one's sizes `[CONFIRM: cuts and their size ranges, e.g. youth, women's, sleeveless]`,
and whether words like `Medium` and `XXXL` should be read as sizes.

## 8. Acceptance criteria (UX)

Duplicate number:

1. On the same design, Abbott #8 and Brennan #8 both show `Same number as …` naming the
   other. The design line shows `#8 on 2 players`.
2. Carver #1 and Dhillon #01 on the same design: no marker.
3. #8 on two different designs of one order: no marker.
4. A player with no number and the `Blank jerseys` entry are never marked.
5. Changing Brennan to #9 removes both markers with no reload.
6. With three #8s, each row reads `Same number as 2 others`.
7. With shared numbers on the list, JCC can check Order Size Confirmed, and it succeeds.
8. In the Add sheet, typing a taken number shows the hint. The Add button's label and enabled
   state are the same as without it.
9. In the paste preview, a pasted #8 next to an existing Abbott #8 shows the marker, and so do
   two pasted rows with #8 and different names. `Add to <design>` stays enabled.
10. The public order form shows no duplicate marker in either names mode.
11. At 375px: no horizontal scroll, and a marked row is no taller than an unmarked one unless
    the name wraps.
12. The marker is visible text (no icon-only meaning) and passes AA contrast in light and dark.

Bad-paste size:

13. A paste with `youth L` and `2T` shows the banner naming both values and the full size
    list above the count line. A paste with only blank sizes shows no banner.
14. The banner's size list is the same list the parser reads.
15. The row note reads `Row N: "<value>" isn't on our size list, so this row adds no jersey.`
16. After Add, the toast ends with `· 3 need sizes` when 3 do, and has no such part when
    none do.
17. If Q4 = yes: a first row `Name,Number,Size` (comma or tab) is shown as skipped and adds
    no player. A first row `Abbott,8,M` is never skipped.
18. In the paste preview, `#8` has the same computed colour and weight as `#8` on the order
    list row (`text-muted-foreground`, normal weight), in light and dark. The name stays
    `text-foreground`, medium.

## 9. Proposed build cards (≤3)

| Card | Scope | Tests (current protocol) |
|---|---|---|
| V-01 Duplicate-number marker | A pure rule in `lib/` (same-design shared numbers, §5.2). The chip on `PlayerRow`, the design count line, the hint in `PlayerSheet`. Not in `checks.ts`. | `.ts` for the rule (AC 2–6). E2E at 375: captain adds two #8s, sees both markers, renames one, markers go; admin confirms with #8 shared (AC 1, 5, 7, 8). |
| V-02 Paste polish | Duplicate chip in the preview (AC 9). Banner S1, row note S2, toast S3, list from one source S4, number colour S6 (AC 18). | `.ts`: the unknown-size summary and note text. **The existing `paste.test.ts` lines 236, 245 and 330 pin the old wording** (`isn't a size we make`) and must be updated, not deleted. E2E at 375: paste with `youth L` shows the banner; Add; toast. |
| V-03 Header row skip (only if Q4 = yes) | S5. | `.ts` for the detection (AC 17). Extends the existing paste E2E with a header row. |

If the cap is tight, V-03 can fold into V-02 (same file, same tests). Done-when sentences
for these are in the card handoff.

## 10. Copy for JCC sign-off

Reply template: `1 ok, 2 ok, 3 ok, 4 ok, 5 ok` (or replace any number with your wording).

1. Row chip: **Same number as Brennan** (3 or more: **Same number as 2 others**)
   Alternatives: "Also #8: Brennan", "#8 twice".
2. Design line: **#8 on 2 players** (several: **2 shared numbers**)
3. Add/edit sheet hint: **Abbott already has #8. You can still save, and both jerseys will say 8.**
4. Paste banner: **"youth L" and "2T" aren't on our size list. We have XS, S, M, L, XL, 2XL,
   3XL and 4XL. Fix them in the box above, or add these players now and pick their sizes later.**
5. Paste row note: **Row 4: "youth L" isn't on our size list, so this row adds no jersey.**
   Toast: **Added 7 players and 5 jerseys · 3 need sizes**
   Skipped header (if Q4 = yes): **Looks like column headings. Skipped.**

## 11. Open questions (→ needs_decision)

| # | Question | Options | Recommend |
|---|---|---|---|
| Q1 | Warning wording (§10) | As written. Your edits. | As written |
| Q2 | Sheet hint: say it's allowed, or just state the fact? | A) "…You can still save, and both jerseys will say 8." B) "Abbott already has #8." | **A**. Without it, the amber reads as "not allowed". |
| Q3 | Customer roster examples. `artifacts/examples/customer/` has only the three empty templates (01–03.md) as of 2026-11-03. **Non-blocking for this slice.** | Paste 1–3 real formats. Later. | Paste them when you can. Phase 2's factory export and name checks need them. |
| Q4 | Skip a header row in paste (S5)? It's a small behaviour change. | Yes, in this slice as V-03. No, later. | **Yes**. It's the most common way the size warning fires, and today it leaves a player that blocks confirm. |
| Q5 | Two other screens print `Abbott #8` as one black string: the player's own order card on `/portal` (`app/portal/page.tsx:257`, `JerseyResponseCard`) and the admin jersey-run table (`app/admin/jersey-runs/[id]/page.tsx:253`, `JerseyCell`). Match them to the order list? | A) Yes, one small follow-up card after V-02, reusing the same span. B) Fold into V-02. C) Leave. | **A**. Same look everywhere a name + number is a label, but V-02 stays about paste. |
| Q6 | Places that deliberately differ: the public form's pick-your-name row (number first, only the `#` grey, per `0004-public-form.md` §4.4), and name + number inside sentences or buttons in the Add/Edit sheet (`Add Brennan #8 · 1 jersey`, the teal "already on" notice, the duplicate hint). | A) Keep as they are. B) Grey the number there too. | **A**. On the form the number is how a player finds their row, so it stays strong. In a sentence or on a teal button, a grey number is just lower contrast, not a label. |

Scan for S6 (2026-12-07): the order list row (`PlayerRow`) is the reference, and the admin
order page and portal order page both use it, so they already match. CSV is out of scope.

## Decisions (ss-ux, this card)

- Per design, not per order. Numbers print per design, and two-kit teams would light up.
- `01` ≠ `1`. Exact text after trimming, the same normalisation as `playerKey`.
- Not dismissible. It's quiet, it's computed, and storing dismissals would be a schema change.
- Not on the public form. The player can't fix someone else's number, and the captain sees
  it on the list straight away.
- Outline chip for "allowed, have a look", filled chip for "must fix". No grey, no red.
- "our size list", not "a size we make", so the copy stays true once lists are per cut.
- Paste preview number is `text-muted-foreground`, normal weight, the order list's span
  (S6, JCC's Gate 1 review). Reuse the token, never a new grey.
