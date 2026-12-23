# Issue: Paste a list: duplicate marker in the preview, unknown-size banner, truthful note and toast

## Phase: 2

## Type: improvement

## Size: S–M (~8 files; Claude ~$3; SDET ~$2.5)

## Description

Initiative 0004 Phase 2 slice 1. UX: `docs/ux/0004-validation-warnings.md` §3, §5.3
(paste row), §6 S1–S4. Design: `docs/architecture/0004-validation-warnings.md` §1, §2.
The parser's behaviour stays: an unknown size still adds the player with no size line.

1. **Preview duplicate chip.** `PasteList.tsx` calls `sharedNumbers` (from V-01) over
   the design's existing players **plus** the preview's `kind: "player"` items, and
   `PreviewItem` shows the same outline chip as the list row when `byPlayer.get(item.key)`
   has others. An `updated` item and the existing player it matched share a
   `playerKey`, so they never flag each other.
2. **Keep the unread value.** `lib/orderItem/paste.ts`: `RosterPasteRow` gains
   `unknownSize?: string` (today it's stripped at `paste.ts:435`). New
   `unknownSizesOf(result): string[]`: the distinct unread values across valid rows,
   case-insensitive, first spelling kept, in paste order. A sibling of
   `looksLikeNotColumns`, not a field on the result.
3. **Banner (S1, S4).** A text helper builds the banner from `unknownSizesOf` and
   `SIZE_OPTIONS` (never a typed list): names up to 3 values, then `and N more`.
   `PasteList` shows it as `role="note"` above the count line in the existing
   `notColumns` amber style, only when there's at least one value and the `notColumns`
   banner isn't showing.
4. **Row note (S2).** `paste.ts:424` becomes
   `Row N: "<value>" isn't on our size list, so this row adds no jersey.`
5. **Toast (S3).** `convex/rosterEntries.ts` `addMany` also returns `needSizes`: entries
   this call **created** that got no size line. `PasteList` `addedMessage` appends
   `· N need sizes` (`needs` for 1) when it's above 0, after any `already on the list`
   part.

Copy (pending JCC's Q1 at Gate 1): UX §10 items 4 and 5.

## Done when
1. A captain pastes rows including sizes "youth L" and "2T" into a design, sees a banner above the count line naming both values and listing our sizes, adds anyway, and the toast says how many players still need sizes.
2. A captain pastes a row "Brennan,8,M" onto a design that already has Abbott #8, sees the same-number marker on Brennan in the preview, and adds the paste.

## Logic
- `unknownSizesOf` + banner text (`lib/orderItem/paste.v02.test.ts`): `youth L` and `2T` rows → both values, in paste order; `youth L` twice with different case → one value; 5 distinct values → first 3 named and "2 more"; only blank sizes or only known sizes → `[]` (no banner); the size list in the text equals `SIZE_OPTIONS` joined, so a change to the constant changes the banner.
- Row note: an unknown size row's `note` is the new wording and the row is still `new` with no `size`. **Update** the three regexes that pin the old wording at `lib/orderItem/paste.test.ts:236, 245, 330` to the new text; don't delete or loosen those tests.
- `rosterEntries.addMany` (`convex/rosterEntries.v02.test.ts`): a paste of 2 sized + 1 unsized new player returns `needSizes: 1`; a matched existing player with no sizes added doesn't count; a captain who doesn't own the order is still refused and nothing is written.

## Dependencies
- Blocked by: V-01-duplicate-number-marker.md (`sharedNumbers`, the chip).
- V-03 is blocked by this card (same file, `lib/orderItem/paste.ts`).

## Notes
- Files likely touched: `lib/orderItem/paste.ts`, `lib/orderItem/index.ts`,
  `components/orderList/PasteList.tsx`, `convex/rosterEntries.ts`; tests (SDET):
  `lib/orderItem/paste.test.ts` (3 regex updates), `lib/orderItem/paste.v02.test.ts`
  (new), `convex/rosterEntries.v02.test.ts` (new), one new `e2e/*.v02.spec.ts` or an
  extension of `e2e/paste-grouped.r204.spec.ts`.
- `addMany` args and auth (`requireListWriter`, `requireDesignOnOrder`) are unchanged;
  only the return object widens. The client is the only caller besides tests.
- Review checks (read the diff):
  - `parseRosterPaste` reads rows the same way: no change to `sizeOf`, `splitSize`,
    `readRow` or the counts.
  - The `Add to <design>` button's `disabled` condition is unchanged
    (`busy || toSend.length === 0`).
  - The banner's size list comes from `SIZE_OPTIONS`, not a string literal.
  - The three old-wording tests at `paste.test.ts:236/245/330` still exist.
  - Amber classes reuse the `notColumns` banner's classes; the chip reuses V-01's.
