# Issue: Paste a list skips a copied heading row

## Phase: 2

## Type: improvement

## Size: S (~4 files; Claude ~$1.5; SDET ~$1.5)

## Description

**Build only if JCC answers UX Q4 = yes at Gate 1.** Otherwise park it.

Initiative 0004 Phase 2 slice 1. UX: `docs/ux/0004-validation-warnings.md` §2 (header
row probe), §6 S5. Design: `docs/architecture/0004-validation-warnings.md` §3.

Today a pasted `Name,Number,Size` heading becomes a player called "Name #Number" with
"Needs sizes", and that junk player then blocks Order Size Confirmed until someone
removes it.

`parseRosterPaste` (`lib/orderItem/paste.ts`) treats **line 1 only** as a skipped row
(status `invalid`, problem `Looks like column headings. Skipped.`) when no cell in it is
all digits and at least one cell, trimmed and lowercased, is one of `name`, `number`,
`#`, `no`, `no.`, `size`, `how many`, `qty`, `ordered by`. Reusing `invalid` means the
preview, the `N skipped` count and the `addMany` payload need no new branch. The word
list is a module constant.

## Done when
1. A captain pastes a sheet whose first row is "Name,Number,Size" followed by player rows, sees the heading shown as a skipped row and the count line counting only the players, adds them, and no "Name" player appears on the list.

## Logic
- `parseRosterPaste` heading detection (`lib/orderItem/paste.v03.test.ts`): `Name,Number,Size` and `name⇥#⇥size⇥qty` on line 1 → that row `invalid` with the headings problem, no player for it; the same heading on line 3 → read as today (not skipped); `Abbott,8,M` on line 1 → never skipped; `Size,,M` on line 1 (a heading word, no number) → skipped; a first row with a heading word and a digits-only cell (`Name,8,M`) → not skipped.

## Dependencies
- Blocked by: V-02-paste-size-warning-polish.md (same file, `lib/orderItem/paste.ts`).

## Notes
- Files likely touched: `lib/orderItem/paste.ts`; tests (SDET):
  `lib/orderItem/paste.v03.test.ts` (new), and the V-02 paste E2E spec extended with a
  heading row.
- Existing tests that may change: any `paste*.test.ts` case whose **first** line is a
  heading-word row with no digits. SDET lists them on the acceptance-tests card; update
  rather than delete.
- Pure function: no Convex change, no auth line.
- Review checks (read the diff):
  - Only line 1 is ever checked.
  - No new `RosterPasteStatus` member.
  - `looksLikeNotColumns` still counts only valid rows, so a skipped heading doesn't
    change it.
