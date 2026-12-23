# Issue: Duplicate-number marker on the order list and in the add/edit sheet

## Phase: 2

## Type: feature

## Size: M (~8 files; Claude ~$4; SDET ~$3)

## Description

Initiative 0004 Phase 2 slice 1. UX: `docs/ux/0004-validation-warnings.md` §3, §5.
Design: `docs/architecture/0004-validation-warnings.md` §1. JCC, 2026-11-03:
duplicate numbers are **allowed**; gentle warning only, **never blocking**.

Two players on the same design with the same number text both get a quiet outline chip
(`Same number as Brennan`, or `Same number as 2 others` with 3+). The design's count line
adds `#8 on 2 players` (or `2 shared numbers`). The add/edit sheet shows a hint while
typing a number another player on the design already has. Nothing is stored and nothing
is blocked.

1. **Rule.** New `lib/orderItem/numbers.ts`, exported through `lib/orderItem/index.ts`:
   `sharedNumbers(players)` over the players of **one** design, returning
   `{ byPlayer: Map<playerKey, others[]>, numbers: { number, players }[] }`, plus copy
   helpers for the chip, the count-line part and the sheet hint. Contract and the four
   rules (no number → ignored; same `playerKey` = one player; compare by the number
   half of `playerKey`, leading zeros kept; 2+ distinct players = shared) are in the
   design note §1. Add `numberKey(number)` to `lib/rosterEntry/rules.ts` that reuses
   the private `normalizeKeyPart`, so there's still one normaliser.
2. **List.** `OrderList.tsx` `DesignGroup` calls `sharedNumbers(players)` in a
   `useMemo`, passes each row its others (`sameNumberAs`) and appends the count-line
   part in amber-800 text. `PlayerRow.tsx` renders the outline chip after the size
   chips / `Needs sizes`, on both the editable and the locked list. Chip classes from
   UX §5.6: `rounded-full border border-amber-300 px-2 py-0.5 text-xs font-medium
   text-amber-800 dark:border-amber-500/40 dark:text-amber-200`, no fill.
3. **Sheet.** `PlayerSheet.tsx`: `sharedNumbers` over the design's players minus the
   one being edited, plus the typed `{name, number}`; when the typed player has others
   **and there is no `match`**, show the hint (`role="note"`, same outline amber look)
   under the name/number fields. The Add/Save buttons' labels and `canAdd` don't change.

Copy (pending JCC's Q1/Q2 at Gate 1; use UX §10 wording, then whatever Gate 1 says):
chip `Same number as Brennan` / `Same number as 2 others`; count line `#8 on 2 players` /
`2 shared numbers`; hint `Abbott already has #8. You can still save, and both jerseys
will say 8.`

## Done when
1. A captain adds Abbott #8 and then Brennan #8 to the same design, sees a "Same number as …" marker on both rows and "#8 on 2 players" in the design line, edits Brennan to #9, and both markers are gone without a reload.
2. A captain opens Add player on a design that has Abbott #8, types Brennan and 8, sees the "already has #8" hint, and the Add button keeps its label and saves the player.
3. JCC, on the admin order page of an order whose list has two players sharing #8 and every player sized, checks Order Size Confirmed, it succeeds, and the shared-number marker is still on both rows.

## Logic
- `sharedNumbers` (`lib/orderItem/numbers.test.ts`): Abbott #8 + Brennan #8 → each maps to the other and `numbers` is `[{ number: "8", players: 2 }]`; three #8s → each maps to the other two; `1` vs `01` and `0` vs `00` → not shared; ` 8 ` vs `8` → shared; players with no number and the blank entry → never in `byPlayer`; the same player passed twice (same `playerKey`, different case/spacing) → not shared with itself; empty input → empty result.
- `listPlayerProblems` (`lib/orderItem/checks.test.ts`): two fully-sized players sharing #8 → `[]` (the duplicate never becomes a `Problem`).

## Dependencies
- Blocked by: none.
- V-02 is blocked by this card (it reuses `sharedNumbers` in the paste preview).

## Notes
- Files likely touched: `lib/orderItem/numbers.ts` (new), `lib/orderItem/index.ts`,
  `lib/rosterEntry/rules.ts` (`numberKey`), `components/orderList/OrderList.tsx`,
  `components/orderList/PlayerRow.tsx`, `components/orderList/PlayerSheet.tsx`;
  tests (SDET): `lib/orderItem/numbers.test.ts` (new), `lib/orderItem/checks.test.ts`,
  one new `e2e/*.v01.spec.ts`.
- No Convex change, so no auth line: the marker is computed from players the list's
  existing queries already return to that viewer.
- E2E data: seed the order with `seedOrder(tag)` and add players through the UI (Done
  when 1, 2) or through the existing `_e2e` helpers (Done when 3). Admin path: the
  `order-lock.spec.ts` / `admin-gate.b10.spec.ts` pattern for Order Size Confirmed.
- Review checks (read the diff):
  - `lib/orderItem/checks.ts`, `convex/_orderItems.ts` and the confirm gate are
    **unchanged**. No import of `numbers.ts` from `convex/`.
  - Not rendered on the public order form (`components/` under the form route is
    untouched).
  - `PlayerSheet` `canAdd`, `addLabel` and button `disabled` conditions are unchanged.
  - The hint is `role="note"`, not `status`/`alert`. No red or destructive classes.
  - `normalizeKeyPart` is reused, not copied.
  - The CSV export (`lib/rosterExport.ts`) is unchanged.
