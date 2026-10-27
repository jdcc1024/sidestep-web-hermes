# TA-06: E2E suite against the core workflows

Audit only, 2026-10-27, tree at `f40a5b7`. No tests, config, app code or agent profiles were changed, and no
test runner was started: no playwright, no vitest, no `npm run verify`. I read every test body in `e2e/*.spec.ts`
and `e2e/support/{fixtures,convex}.ts`, the PRDs in `docs/prd/`, and the `.ts` tests named below. Inputs:
`01-inventory.md`/`.csv` (TA-01), `03-timing-e2e.md` (TA-03), and `process-e2e-audit.md` §5 (the 20-test shrink
list).

Scripts are in the session scratchpad
`/tmp/claude-1000/-home-jdcc-sidestep-web-hermes/681c1701-8b03-4f9e-bcbe-0bf88b8ea12a/scratchpad/ta06/`:

| Script | Reads | Gives |
|---|---|---|
| `pertest.py` → `pertest.tsv` | `.e2e-logs/{20261024T224142Z-bfcf754b7c90, 20261025T192803Z-c252a4001d19, 20261025T200849Z-63876c3f7e07, 20261026T044438Z-63876c3f7e07}-full.json` (the 4 receipt runs that already include b09/b10) | per-test median seconds, desktop and mobile. Sum: **14.13 min** of test time per full run (TA-03's wall median is 14.3) |
| `verdicts.py` → `verdicts.tsv` | `pertest.tsv` plus the verdicts below | minutes saved per test and per verdict, the @core time, the suite after the cut |

Minutes are always **both projects added together**, per full run. Merge savings are net: they subtract my estimate
of the seconds the merge adds to the surviving test (column "adds" in `verdicts.py`). Those additions are
estimates. Every other number comes from the logs.

## Verdict

- **Of 55 test entries (54 tests; the `public-form.0004:184` loop makes 2), 21 keep, 12 merge into a workflow test,
  17 push down to an existing (or one new) `.ts` test, and 5 delete.** That saves **9.6 of 14.1 min per full run**.
  The suite drops to **about 4.6 min** of test time in 21 tests across 6 workflow-named specs, and no ticket-named files.
- **The suite guards the workflows, but mostly by accident.** 9 of the 13 core workflows have at least one running
  test. But most of the suite is single-ticket edges (paste variants, chip copy, pixel geometry, harness
  plumbing). 22 of the 55 (17 push + 5 delete) check a rule that a `.ts` test already holds, or a pixel. 12 more repeat
  a workflow step another test already walks. "Make a form → copy link" is driven by hand in **21 test entries
  across 12 specs**, and most specs carry their own copy of `makeOrderForm`.
- **Gaps (core steps no running E2E covers):** a captain **creating an order or a design through the UI**
  (every test calls `seedOrder`), **copy a roster from another design**, a fan sending **several jerseys in one
  submission**, the **captain's locked list**, and the whole **non-admin captain view**. That last one has a test,
  but it skips on every run: no `E2E_CAPTAIN_*` account, and every test that does run signs in as an admin.
  Also uncovered: the **admin dashboard lists and stage checklist**, and the **visitor intake form and pricing
  calculator**. Details in §5.
- **Proposed `@core` tier: 14 tests on the desktop project only, about 2.35 min of test time (≈2.6 min wall).** It
  would be the per-handoff gate, in place of the acceptance-spec re-runs that cost B-09 14.2 min (TA-03 R3). It adds
  the 2 captain-gated tests (+≈20 s) once a captain account exists.
- **Root cause of the ticket-named pile:** an acceptance spec is written per ticket and nothing removes it when the
  ticket lands. §8 proposes a "fold or retire" step at post-merge.

---

## 1. Core workflows (confirmed against `docs/prd/`)

The task's starting chain is: sign in → create order → build roster via paste/CSV → players fill public form →
lock/submit → admin views and downloads, plus image previews/downloads. The PRDs confirm it and add four steps.
"CSV" means pasting comma-separated rows: there is no CSV file import (`grep -rli csv components lib` finds only
export code, `lib/csv.ts`, `lib/rosterExport.ts`, `lib/orderExport.ts`).

| ID | Workflow | PRD source | Core? |
|---|---|---|---|
| W1 | Sign in and reach the portal; signed-out visitors bounced; invite link; a non-admin can't open `/admin` | phase1 §4 captain P0 (invite, self-register), §7 "admin flag server-side only" | core |
| W2 | Captain creates an order and a design, uploads files, sets the main picture, makes galleries | phase1 §4 P0; new-edit-order-page P0; design-assets P0; design-page-blocks P0 | core |
| W3 | Captain builds the roster: add/edit/remove a player, paste a list (tab or comma rows), copy from another design | roster-on-design-cards P0 (add, paste with preview, copy) | core |
| W4 | Captain opens collection: makes the order form with a deadline, copies the link, sets names mode | phase1 P0 (run, deadline, open/fixed); roster-on-design-cards P1 ("start collecting") | core |
| W5 | Player fills the public form without an account: open mode, pick-your-name, design choice, several jerseys | phase1 P0 (fan form); roster-manager-and-lock P0 (multiple jerseys across designs) | core |
| W6 | Captain reviews the list: rows, sizes, totals, who added what, downloads the roster CSV | phase1 P0 ("see who has submitted"); roster-manager-and-lock P0 (live total) | core |
| W7 | Confirm / lock: admin confirms (refused while a player needs sizes), captain sees a read-only list | roster-manager-and-lock P0 (lock); new-edit-order-page P0 (read-only once locked) | core |
| W8 | Admin opens an order and exports it for the supplier | phase1 P0 admin (see all, export) | core |
| W9 | Pictures: captain/admin pages and the public form show previews (never the print file); tap to enlarge | design-assets P0 (render inline); roster-manager-and-lock P2 (image picker); ADR 0007 egress | core |
| W10 | Original file download: owner or admin gets the print file; a missing file is labelled | design-assets P0 ("typed cards with download") | core |
| W11 | A player signs in and sees the jerseys they ordered | phase1 P1 | edge (P1) |
| W12 | Visitor: home page, pricing calculator, intake form | phase1 P0 visitor stories | core (marketing) |
| W13 | Admin dashboard: all orders/designs, 14-stage checklist, leads, customers, record edits | phase1 P0 admin | core (staff) |

---

## 2. Coverage matrix (workflow × spec)

`●` = the spec asserts this workflow. `○` = it only walks through it as setup. `⊘` = it covers this, but the test
always skips today. Run-time columns are from `pertest.tsv`.

| Spec | Tests | Min/run | W1 | W2 | W3 | W4 | W5 | W6 | W7 | W8 | W9 | W10 | W11 | W12 | W13 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| portal.smoke | 1 | 0.22 | ● | | | | | ○ | | | | | | | |
| proxy-gate.u02 | 2 | 0.43 | ● | | | ○ | ○ | | | | | | | | |
| admin-gate.b10 | 1 | 0.00 | ⊘ | | | | | | | | | | | | |
| home-carousel-image.u01 | 1 | 0.03 | | | | | | | | | ○ | | | ● | |
| stored-preview.img03 | 2 | 0.90 | | ● | | ○ | ○ | | | | ● | | | | |
| preview-only.img04 | 2 | 0.59 | | ○ | | ○ | ○ | | | | ● | | | | |
| captain-image-presets.img01 | 2 | 0.88 | | ○ | | | | | | | ● | ● | | | |
| image-egress.img02 | 1 | 0.78 | | | | ○ | ○ | | | | ● | | | | |
| design-files.b09 | 3 | 1.20 | | ○ | | | | | | | | ● | | | |
| original-download.img05 | 2 | 0.36 | | | | | | | | ○ | | ●/⊘ | | | |
| order-list-players.r202 | 3 | 0.41 | | | ● | | | ● | | | | | | | |
| paste-grouped.r204 | 2 | 0.23 | | | ● | | | ○ | | | | | | | |
| paste-blank-cells.0004 | 2 | 0.21 | | | ● | | | ○ | | | | | | | |
| paste-not-columns.0004 | 2 | 0.18 | | | ● | | | | | | | | | | |
| paste-ordered-by.0004 | 3 | 0.37 | | | ● | | | ○ | | ● | | | | | |
| roster-entries-legacy.r201 | 1 | 0.22 | | | | | | ● | | | | | | | |
| size-chips.0004 | 7 | 0.89 | | | ○ | ○ | ○ | ● | | | | | | | |
| order-form | 1 | 0.29 | | | | ● | ○ | | | | | | | | |
| order-form-player | 1 | 0.34 | | | | ○ | ● | ● | | | | | | | |
| order-form-sizes.r205 | 2 | 0.82 | | | | ○ | ● | ● | | | | | | | |
| public-form.0004 | 6 (7 runs) | 2.87 | | | | ○ | ● | ○ | | | ● | | | | |
| image-previews.0004 | 1 | 0.48 | | | | ○ | ○ | | | | ● | | | | |
| public-form.0004-lightbox | 2 | 0.48 | | | | ○ | ○ | | | | ● | | | | |
| order-lock | 2 | 0.30 | | | ○ | | | ⊘ | ●/⊘ | ○ | | | | | |
| retire-flat-fields.r203 | 2 | 0.66 | | | | ○ | ○ | ○ | | ● | | | ● | | |
| **Specs with a running test that asserts it (●)** | | | 2 | 1 | 5 | 1 | 3 | 5 | 1 | 2 | 7 | 3 | 1 | 1 | **0** |

What the matrix shows:
- **W4 → W5 is driven 21 times.** Making a form and copying its link is written out in 21 test entries across 12
  specs (`order-form`, `order-form-player`, `r205`, `size-chips`, `public-form.0004`, `lightbox`, `image-previews`,
  `img02`, `img03`, `img04`, `u02`, `r203`). Only `order-form` asserts it.
- **W3 and W9 are over-covered.** W3 has 13 tests over 6 specs, and 8 of them re-test parser rules that
  `lib/orderItem/paste*.test.ts` already holds. W9 has 7 specs, and 6 tests in them check one rule, "the player's picture
  is the preview, never the original". The IMG-02 egress guard in `e2e/support/fixtures.ts` already fails *every*
  test that pulls more than 1 MB straight from `/api/storage/`.
- **W2, W7 and W13 are thin or empty.** See §5.

---

## 3. Per-test verdicts

Verdicts: **keep** = stays as a workflow test. **merge** = its unique assertions become extra steps in the named
survivor, then the test goes. **push** = the rule is already in a `.ts` test (named), so the E2E goes. **delete** =
a pixel, layout or copy check, which CLAUDE.md says is reviewed by eye from screenshots. "pin" = tag
`@pinned-375` (or run desktop-only) because the test sets its own 375 viewport, so the mobile project only repeats
it (process-e2e-audit §5, "strict/near duplicate"). "Saved" is net minutes per full run.

### W1 sign-in, auth gate, visitor

| Test | Min | Asserts (from the body) | Verdict | Saved | Why / where |
|---|---|---|---|---|---|
| portal.smoke:6 | 0.22 | portal lists the order; order page opens; no h-scroll | **keep** @core | 0 | The baseline workflow |
| proxy-gate.u02:24 | 0.33 | signed-out `/portal` → `/sign-in`; anonymous `/run/<id>` renders | **keep, slim** @core | 0.23 | Drop its make-a-form setup (~7 s/project): 5 other kept tests open `/run` anonymously |
| proxy-gate.u02:73 | 0.10 | `/invite?token=` → sign-up, HTTP-only cookie | **keep**, pin, @core | 0.05 | The only check on the invite path (phase1 P0) |
| admin-gate.b10:16 | 0.00 | non-admin sees 403 on `/admin/orders/<id>` | **keep** (@core once a captain account exists) | 0 | Always skips (`captainConfigured()` false). The server side is `convex/admin.test.ts:961` "rejects a non-admin caller even for their own order". See NEEDS DECISION 1 |
| home-carousel-image.u01:21 | 0.03 | visitor home: first jersey via `/_next/image` as WebP | **keep** @core | 0 | 2 s; the only visitor-page test |

### W2/W9/W10 designs, pictures, downloads

| Test | Min | Asserts | Verdict | Saved | Why / where |
|---|---|---|---|---|---|
| stored-preview.img03:64 | 0.43 | real "Add files" upload of a 3 MB PNG; tile switches to the preview; dashboard + design page < 1 MB of images, none from the original | **keep**, pin, @core | 0.16 | The real upload → preview → display workflow (W2+W9). Absorbs img01:59 |
| captain-image-presets.img01:59 | 0.45 | dashboard + design page with a seeded preview: every picture decodes, < 1 MB, through `/_next/image` | **merge** → img03:64 | 0.45 | Same assertion as img03:64 on seeded data. Move its "every `<img>` decodes" loop into img03:64 (+3 s) |
| preview-only.img04:47 | 0.23 | an SVG upload gets a rasterised preview; no `<img>` is the original | **push** | 0.23 | `convex/imagePreviews.img03.test.ts:154` "an SVG asset gets a rasterised WebP preview…", `convex/imagePreviews.previewOnly.test.ts:111` "should schedule generate for a GIF and an SVG upload…" |
| preview-only.img04:94 | 0.36 | form with no preview yet: placeholder; the original's id is in no request, frame or body | **push** | 0.36 | `convex/orderForms.previewImage.img03.test.ts:103` "without one… the payload never contains the original's URL (IMG-04)", `convex/orderForms.mainImage.test.ts:188`. Caveat: the E2E scanned every websocket frame, the `.ts` checks `getPublic` only |
| image-previews.0004:38 | 0.48 | player form at 375: picture decodes; < 300 KB images; tap-to-enlarge via optimizer, ≤ 2048w; no direct storage | **keep**, pin, @core | 0.14 | Becomes **the** player-picture workflow. Absorbs public-form:88, img03:110, lightbox:133/:154 (+6 s) |
| public-form.0004:88 | 0.38 | picture sits above "Your name"; tap opens the dialog | **merge** → previews:38 | 0.38 | previews:38 already taps; add the one bounding-box line |
| stored-preview.img03:110 | 0.47 | player form: the page HTML and image URLs never name the original | **merge** → previews:38 | 0.47 | Add the `page.content()` check to previews:38. The egress guard covers fetches |
| public-form.0004-lightbox:133 | 0.24 | lightbox opens at 1280, picture decoded, ✕ closes, no Next overlay | **merge** → previews:38 | 0.24 | Close with ✕ as previews:38's last step |
| public-form.0004-lightbox:154 | 0.24 | Esc closes, focus returns to the trigger, reopens | **merge** → previews:38 | 0.24 | Esc + focus as 2 more lines. The width rule is already `lib/images.lightbox.test.ts` |
| public-form.0004:116 | 0.49 | no picture / PDF-only form: no picture block, "Design: <title>" | **push** | 0.49 | `convex/orderForms.mainImage.test.ts:139` "no files, a PDF only… return mainImage null", `lib/orderEntry/publicForm.test.ts:92` |
| image-egress.img02:69 | 0.78 | the fixture blob is reused across designs; a second form visit is all optimizer cache HITs | **push** | 0.78 | This tests the harness and Next's cache, not the product. Blob reuse: `convex/_e2e.img02.test.ts:47`. Cache HIT/MISS is already logged per test by the fixture. Move `expect(b.reused)` into global setup (NEEDS DECISION 7) |
| captain-image-presets.img01:102 | 0.43 | design page: make a gallery, open full size (≤ 2048w via optimizer), Download gives the original bytes | **keep**, pin, @core | 0.07 | Becomes the design-files workflow (W2 gallery + W10). Absorbs b09:28 and img05:35 (+8 s) |
| design-files.b09:28 | 0.34 | every tile (PNG + PDF) has Download; the PDF opens the original | **merge** → img01:102 | 0.34 | Add a PDF to img01:102's design and download it |
| original-download.img05:35 | 0.31 | Download is a button; the popup opens `/api/storage/`; no Convex frame carried the URL before the click | **merge** → img01:102 | 0.31 | Use this click-and-popup form as img01:102's download step (the security rule: the URL only leaves on click) |
| original-download.img05:84 | 0.05 | admin downloads a design they don't own | **push** | 0.05 | Always skips. `convex/designs.originalUrl.img05.test.ts:109` "should give an admin who doesn't own the design the original's URL" |
| design-files.b09:56 | 0.43 | a missing original: labelled, no Download/Set main; Remove works; the other file keeps Download | **keep**, pin (full suite only) | 0.22 | A real customer bug (B-09). The read-side "missing" flag has no `.ts` test (`convex/designs.b09.test.ts` covers only remove/set-main). Absorbs :91 (+5 s) |
| design-files.b09:91 | 0.43 | a gallery card for a missing PDF: label, no Download | **merge** → b09:56 | 0.43 | Same rule on a second surface. Put the PDF in a gallery in :56 |

### W3/W6 roster and list

| Test | Min | Asserts | Verdict | Saved | Why / where |
|---|---|---|---|---|---|
| order-list-players.r202:53 | 0.12 | add Sidestep #72 with S, M×3, XL in one sheet → one row, 5 jerseys | **keep** @core | 0 | Manual roster entry (already desktop-only) |
| order-list-players.r202:74 | 0.15 | re-add " sidestep " joins; lower M live; row, design line, footer agree | **keep** (full) | −0.07 | Edit workflow. Absorbs :112 (+4 s) |
| order-list-players.r202:112 | 0.14 | remove → Undo restores the same sizes | **merge** → r202:74 | 0.14 | Remove + Undo at the end of :74. It saves the repeated `addSidestep` |
| paste-blank-cells.0004:57 | 0.11 | 19 comma rows (the real "Light" block) → 11 players / 19 jerseys; coach with no number; Add | **keep** @core | −0.03 | The realistic paste/CSV workflow: grouping, blank cells and comma rows in one go. Absorbs r204:72 (+2 s) |
| paste-grouped.r204:72 | 0.13 | paste a player already on the list → "already on" note, one row with M and L | **merge** → blank-cells:57 | 0.13 | Seed Abbott #8 first and expect "already on". Rule: `lib/orderItem/paste.test.ts:261` |
| paste-grouped.r204:39 | 0.10 | 3 rows for one player → one preview item S, M×3, XL | **push** | 0.10 | `lib/orderItem/paste.r204.test.ts:27` (the same case) |
| paste-blank-cells.0004:98 | 0.10 | `Name⇥⇥S⇥1` → no number, S | **push** | 0.10 | `lib/orderItem/paste.0004.test.ts:27`, `paste.r304.test.ts:63` "works with tabs too" |
| paste-not-columns.0004:78 | 0.09 | raw message → "not columns" notice, Add enabled | **push** | 0.09 | `lib/orderItem/paste.r305.test.ts:17` |
| paste-not-columns.0004:94 | 0.09 | Light block → no notice | **push** | 0.09 | `lib/orderItem/paste.r305.test.ts:21` |
| paste-ordered-by.0004:66 | 0.11 | 5th column "Ordered by" in the preview; sheet says "from a pasted list" | **push** | 0.11 | `lib/orderItem/paste.r304.test.ts:8`, `convex/rosterEntries.r304.test.ts:78` (stores `submitterName`, source captain, no email). The wording is a screenshot check |
| paste-ordered-by.0004:113 | 0.11 | mixed 4- and 5-column rows | **push** | 0.11 | `lib/orderItem/paste.r304.test.ts:34` |
| paste-ordered-by.0004:182 | 0.15 | admin export "Submitted by" = pasted owner, blank for a 4-col row, never an email | **push** | 0.15 | `lib/orderExport.test.ts:128` (one row per line, `submitterName` → "Submitted by"), `convex/rosterEntries.r304.test.ts:78`. The export download itself stays in r203:47 |
| size-chips.0004:287 | 0.09 | paste preview chips read S×1, M×3 | **push** | 0.09 | `lib/orderItem/paste.r204.test.ts:27`, `lib/orderItem/label.test.ts:65` |
| size-chips.0004:98 | 0.10 | row chip text exactly "M×3", no "Added by" | **push** | 0.10 | `lib/orderItem/label.test.ts:65` "…no space around the ×" |
| size-chips.0004:152 | 0.11 | the blank entry reads "Blank jerseys", not "Nothing printed" | **push (new case)** | 0.11 | Lives in `lib/orderItem/label.ts:52` (`playerLabel`), which has **no** `.ts` case today. Add one to `lib/orderItem/label.test.ts` |
| size-chips.0004:235 | 0.11 | total "47 jerseys" + one list item per size | **push** | 0.11 | `lib/orderItem/summarizeRoster.r201.test.ts:62` (`summary.bySize`). The "·" separator is copy |
| size-chips.0004:121 | 0.18 | no row says "Added by" (copy) | **delete** | 0.18 | A copy check. r205:95 keeps `not.toContainText(/added by/)` |
| size-chips.0004:257 | 0.11 | 7 size chips don't wrap at 375 | **delete** | 0.11 | Layout, by eye. The fixture's no-h-scroll check still runs |
| size-chips.0004:174 | 0.20 | edit sheet "Sizes added by" lists the captain's S×1 and a player's M×1 | **merge** → r205:95 | 0.20 | Open the edit sheet at the end of r205:95 |
| roster-entries-legacy.r201:14 | 0.22 | seeded list shows players, "3 jerseys", "1 needs"; **captain CSV by name** has one row per jersey | **keep** @core (rename) | 0 | No longer "legacy": `_e2e:seedItems` now writes roster entries (`convex/_e2e.ts:99`). It is the only *running* test of the captain's CSV download (order-lock:27 skips) |

### W4/W5 collection and the public form

| Test | Min | Asserts | Verdict | Saved | Why / where |
|---|---|---|---|---|---|
| order-form:15 | 0.29 | make the form (deadline only in the dialog), copy link, link opens, Form settings names mode | **keep** @core | 0 | The only test that asserts W4 |
| order-form-sizes.r205:95 | 0.35 | player fills one card S, M×3, XL via `/run`; captain sees one row, 5 jerseys, no "Added by" | **keep** @core (rename) | −0.27 | Becomes **the** collection workflow. Absorbs order-form-player and size-chips:174 (+8 s/project; it runs both projects because the captain half runs at the project width) |
| order-form-player:15 | 0.34 | player submits one M via `/run`; captain sees it | **merge** → r205:95 | 0.34 | A strict subset of r205:95 |
| order-form-sizes.r205:126 | 0.47 | a second email with the same name + number joins the same row; the sheet lists both | **push** | 0.47 | `convex/submitOrder.test.ts:312` "joins a different fan's same name + number to one player…", `convex/orderPlayers.r202.test.ts:213`. The two-people sheet is kept via size-chips:174 → r205:95 |
| public-form.0004:147 | 0.52 | two designs: a tile each, picking "Away Kit" shows its title, not an id | **keep**, pin (full) | 0.26 | Multi-design order (roster-manager P0). The best base for gap G4 (2 jerseys) |
| public-form.0004:223 | 0.50 | pick-your-name: rows expand, chips, 4 jerseys submitted, captain sees them | **keep**, pin (full) | 0.25 | Fixed-mode workflow (phase1 P0) |
| public-form.0004:184 ×2 | 0.53 | Name/Number share a row; size buttons the same width (375 and 1280) | **delete** | 0.53 | Pixel layout (§5 shrink list "layout loops") |
| public-form.0004:283 | 0.42 | numbers share a right edge; a 29-character name truncates | **delete** | 0.42 | Pixel layout (§5) |
| retire-flat-fields.r203:103 | 0.36 | player signs in and sees their jersey on `/portal` | **keep**, pin (full) | 0.17 | W11 (P1), its only test |

### W7/W8 lock and admin export

| Test | Min | Asserts | Verdict | Saved | Why / where |
|---|---|---|---|---|---|
| order-lock:110 | 0.30 | admin confirm refused while Jordan needs a size, no raw error text; fix in the sheet; confirm; badge + controls kept | **keep** @core | 0 | The lock workflow, staff side |
| order-lock:27 | 0.00 | captain: list locks live, no edit controls, CSV still works, mailto, unlock restores | **keep** (@core once a captain account exists) | 0 | **Always skips**. The core step "captain sees a locked list" never runs. NEEDS DECISION 1 |
| retire-flat-fields.r203:47 | 0.30 | admin Export CSV: sizes S1 M3 XL1 = the captain's footer; a sizeless player is left out | **keep** @core (rename) | 0 | The admin download workflow |

### Totals (`verdicts.py`)

| Verdict | Entries | Saved min/run |
|---|---|---|
| keep (incl. pin + slim) | 21 | 1.10 |
| merge | 12 | 3.67 |
| push down | 17 | 3.55 |
| delete | 5 | 1.25 |
| **Total** | **55** | **9.56** (14.13 → 4.57) |

Push-downs need **one** new `.ts` case (`playerLabel` → "Blank jerseys"). The other 16 name existing tests.

### Against the §5 shrink list (process-e2e-audit, written on the 10-20 suite)

| §5 group | Then | Now | This audit |
|---|---|---|---|
| Lightbox pixel geometry | 9 tests | P7 already cut it to 2 (`lightbox` spec header) | Merge the last 2 into image-previews:38 |
| Paste parsing variants (keep r204:39) | 8 | the same 8 + size-chips:287 | Agree with the cut, but keep **blank-cells:57**, not r204:39. The comma-row "Light" block also covers the CSV step and blank cells. r204:39 is literally `paste.r204.test.ts:27` |
| public-form layout loops | 2 (+:283) | unchanged | Delete, agree |
| Admin CSV content (keep r203:47) | 1 | ordered-by:182 | Push, agree |
| "player form shows preview, never original" ×3 | 2 | img03:110, img04:94, 0004 previews | Merge/push, agree. The egress guard covers the rest |
| Mobile strict duplicates | 21 per project | P3 tagged 20 `@pinned-375` | 10 more pin candidates remain (marked "pin" above, ≈1.1 min) |

---

## 4. The suite after the cut

21 tests in 6 workflow-named specs. Ticket ids go into comments, not file names.

| Spec (new name) | Tests (from) | Projects | Min/run (est.) |
|---|---|---|---|
| `auth.spec.ts` | portal.smoke:6; u02:24 (slim); u02:73; b10:16 ⊘; u01:21 | both / desktop | 0.6 |
| `designs.spec.ts` | img03:64 (+img01:59); img01:102 (+b09:28, img05:35); b09:56 (+b09:91) | desktop | 0.8 |
| `roster.spec.ts` | r202:53; r202:74 (+:112); blank-cells:57 (+r204:72); r201:14 | desktop / both | 0.7 |
| `collect.spec.ts` | order-form:15; r205:95 (+order-form-player, size-chips:174); public-form:147; public-form:223; r203:103 | both / desktop | 1.6 |
| `player-pictures.spec.ts` | image-previews:38 (+public-form:88, img03:110, lightbox:133, :154) | desktop | 0.3 |
| `lock-export.spec.ts` | order-lock:110; order-lock:27 ⊘; r203:47 | both | 0.6 |
| **Total** | **21** (2 skip without a captain account) | | **≈4.6 test-min, ≈5 min wall** (was 14.3) |

Seed calls fall with it. The 10-24 timing put 50 `convex run` calls in `public-form.0004` alone, and 5.1 of 13 min
in seed and cleanup (TA-03 §1). That cost scales with the test count, which goes from 88 executions to about 30.

---

## 5. Gaps: core steps with no running E2E

| # | Workflow step | Today | Suggested home | Cost |
|---|---|---|---|---|
| G1 | **Captain creates an order through `/portal/orders/new`** (team, designs) | Every test uses `seedOrder`. `convex/orders.test.ts` covers the mutation. The form and redirect are never driven | `roster.spec` first step, or `auth.spec` after portal.smoke. @core | ~10 s |
| G2 | **Captain creates a design** (`/portal/designs/new`), sets the main picture, edits brief blocks | Uploads are covered (img03:64). Create, set-main and blocks are not | `designs.spec`: extend img03:64 to start from New design and end with Set as main | ~8 s |
| G3 | **Copy a roster from another design** (`CopyFromDesign`, roster-on-design-cards P0) | none (`convex/rosterEntries.copy.test.ts` only) | `roster.spec`, one step on r202:74 | ~6 s |
| G4 | **A fan sends several jerseys in one submission**, across designs (roster-manager-and-lock P0 and its first success metric) | r205 asserts there is *no* "Jersey 2". public-form:147 picks a design for jersey 1 only | `collect.spec`: extend public-form:147 to add Jersey 2 on Away Kit | ~5 s |
| G5 | **The captain's locked list** and **any non-admin captain view** | order-lock:27, b10:16 and img05:84 always skip. Every running test signs in as SNAP_UID, an admin, so captain-only rendering (no admin controls) is never seen in a browser | Needs `E2E_CAPTAIN_*` (NEEDS DECISION 1) | 0 new tests |
| G6 | **Admin dashboard lists and stages** (`/admin/orders`, designs, leads, customers, the 14-stage checklist) | Only `/admin/orders/<id>`'s Confirmed box and Export are driven | `lock-export.spec`: admin opens `/admin/orders`, finds the order, opens it (before r203:47) | ~5 s |
| G7 | **Visitor intake form, pricing calculator** (phase1 P0) | none (`convex/intakes.test.ts`, `lib/pricing.test.ts`, `lib/intake.test.ts` cover the logic) | `auth.spec` → a visitor test, if JCC calls it core (NEEDS DECISION 6) | ~8 s |
| G8 | A closed form (deadline passed) seen by a player | none (`convex/orderLock.l06.test.ts:268`, `:675`) | leave in `.ts`: a server rule, little UI | – |

G1–G4 and G6 add about 35 s to the full suite and about 25 s to @core if G1, G4 and G6 go into it.

---

## 6. Proposed `@core` tier (per-handoff gate)

Run: `npx playwright test --project=desktop --grep @core`. Desktop only, because the land full run keeps mobile.
Times are desktop medians from `pertest.tsv`, plus the merge additions.

| # | Test (after the cut) | Workflow | Sec |
|---|---|---|---|
| 1 | portal.smoke:6 | W1 | 6.7 |
| 2 | u02:24 signed-out → sign-in (slim) | W1 | 3.2 |
| 3 | u02:73 invite cookie | W1 | 3.0 |
| 4 | u01:21 home carousel | W12 | 1.8 |
| 5 | img03:64 upload → preview → dashboard/design (+img01:59) | W2, W9 | 16.6 |
| 6 | img01:102 gallery, full size, Download original (+b09:28, img05:35) | W2, W10 | 21.4 |
| 7 | r202:53 add a player in the sheet | W3 | 6.9 |
| 8 | blank-cells:57 paste the Light block (+"already on") | W3 | 8.5 |
| 9 | r201:14 list counts + captain CSV | W6 | 6.7 |
| 10 | order-form:15 make the form, copy link, settings | W4 | 9.1 |
| 11 | r205:95 player submits via `/run`; captain sees the row and the sheet (+order-form-player, size-chips:174) | W5, W6 | 18.6 |
| 12 | image-previews:38 player picture + lightbox (+public-form:88, img03:110, lightbox ×2) | W9 | 20.1 |
| 13 | order-lock:110 admin confirm/lock | W7 | 9.5 |
| 14 | r203:47 admin export CSV | W8 | 9.1 |
| | **Total** | 11 of 13 workflows | **141 s = 2.35 min** |
| (15–16) | order-lock:27 captain locked list; b10:16 non-admin 403, once `E2E_CAPTAIN_*` exists | W7, W1 | +≈20 s |

Global setup and teardown add about 0.1–0.3 min (the 9 `@smoke` tests sum to 2.30 min, `pertest.tsv`, and smoke wall
is 2.4–2.6 min, TA-03 §2). That makes **@core ≈ 2.6 min wall, ≈ 2.9 min with the captain tests**, under the ~4 min
target. With G1, G4 and G6 added it is ≈ 3.0–3.3 min.

**How it would be used** (the run frequency comes from TA-03 §2):
- **Per handoff** (dev build → review, review → rework): `@core` + the open ticket's acceptance spec. Today
  each step re-runs the acceptance spec on its own (B-09: 11 runs, 14.2 min) and nothing guards the workflows
  between full runs.
- **Land:** `e2e:full` (about 5 min after the cut, both projects). The receipt rule from TA-03 R1 still applies.
- **Post-merge:** `@core` replaces `@smoke` (NEEDS DECISION 4). Today's `@smoke` is 9 tests on both projects,
  2.3 min. 8 of those 9 are in @core (portal, order-form, order-form-player→r205, order-lock:110, r202:53, r201,
  img01, u01, u02:24).

---

## 7. The suite's shape after the cut

| | Today | After |
|---|---|---|
| Spec files | 25 (21 ticket-named) | 6 workflow-named + 0–1 open acceptance spec |
| Tests / executions per full run | 54 / 88 | 21 / ≈30 |
| Full run, test minutes | 14.13 (wall 14.3) | ≈4.6 (wall ≈5) |
| Per-handoff gate | none (acceptance spec only) | @core ≈2.6 min |
| Workflows asserted by a running test | 9 of 13 (W2 thin, W7 admin only, W13 none) | 11 of 13 (+G1–G4, G6 if adopted). W7 captain and W1 non-admin wait on the captain account |
| `.ts` tests to add | – | 1 (`playerLabel` "Blank jerseys"). Optional: the `getMyDesign` missing-file flag, if b09:56 is ever cut |

---

## 8. The per-ticket acceptance spec after its ticket lands

**Root cause.** The SDET's acceptance card writes `e2e/<area>.<ticket>.spec.ts` from the ticket's Done-when lines.
CLAUDE.md turns each Done-when line into an E2E step, and no step anywhere removes the spec once the ticket lands.
So every ticket leaves its acceptance spec behind as a permanent full-suite cost. 21 of 25 specs are such leftovers
(TA-01). Several of them even say so in their header: "regression guard… may already pass on main" (`u01`,
`r201`, `u02`).

**Proposal: fold or retire at post-merge.** It stays a separate step, and it doesn't change what the SDET
writes up front.

1. **While the ticket is open**, the spec lives as `e2e/<ticket>.accept.spec.ts` (or carries the tag
   `@accept-<ticket>`). It runs at every step of that ticket, as today.
2. **At post-merge (SDET)**, each test in it gets exactly one of these:
   - **Fold** if it walks a core workflow (§1) further than the workflow spec already does. Its *new assertions*
     become extra `expect`s or steps in the existing workflow test, and only become a new test if it is a new
     workflow at PRD level. Example: B-09's tile-missing label folds into `designs.spec`'s download test.
   - **Retire to `.ts`** if it checks a rule. Name the `.ts` test that holds the rule, or write it, then delete the E2E.
     Example: all the paste variants.
   - **Retire to screenshots** if it checks copy or layout. It is already reviewed from `docs/review/<ticket>/`
     (CLAUDE.md "Screenshots"). Example: the alignment tests.
   - The default is **retire**. Fold needs one sentence of reason in the commit.
3. The `<ticket>.accept.spec.ts` file is deleted in that same post-merge commit. A ticket isn't done while its
   accept file exists. The PM's board can check that from the file list, so the repo needs no source-scan test.
4. **Budget:** a workflow spec should not grow past about 5 tests. If it does, the PM looks at that spec next.

The full suite then grows only when the product gains a workflow, not each time a ticket lands.

---

## NEEDS DECISION

1. **A non-admin captain account for E2E (`E2E_CAPTAIN_UID` / `_PWD`).** Without one, order-lock:27 (the captain
   sees a locked list), b10:16 (403) and img05:84 always skip. Every running test signs in as an admin, so no
   browser ever renders the captain-only view. JCC chose to keep skipping for B-10 (card t_c925ef22).
   - A) Make a dev Clerk captain account and add it to `.env.local`. The two tests join @core (+≈20 s).
   - B) Keep skipping, and accept `convex/orderLock.l06.test.ts` and `convex/admin.test.ts` as the only guard.

   **Recommend A.** "Captain sees a read-only list after lock" is a P0 story in two PRDs, and the UI half of it has
   no gated test of any kind (the `.tsx` tests are frozen).
2. **Adopt the verdict table, and in what order.** The changes are a follow-up ticket, not this audit.
   - A) One ticket for everything.
   - B) Two tickets: (i) deletes, push-downs and pin tags (≈5.9 min saved, plus 1 new `.ts` case), then
     (ii) merges, renames and the 6 workflow specs (≈3.7 min).
   - C) Only the deletes and push-downs.

   **Recommend B.** (i) is mechanical and low-risk. (ii) rewrites tests and should run once with `--repeat-each=2`.
3. **Does @core run desktop only?**
   - A) Desktop only, ≈2.6 min.
   - B) Both projects, ≈4.3 min.

   **Recommend A.** Mobile still runs at land, and the player halves already pin 375.
4. **Should `@core` replace `@smoke`?**
   - A) Fold `@smoke` into `@core`: post-merge runs `@core` too, so there is one tier.
   - B) Keep both.

   **Recommend A.** 8 of the 9 smoke tests are in @core, and two tags with nearly the same lists cause drift.
5. **The acceptance-spec lifecycle (§8).** Who runs fold or retire?
   - A) SDET at post-merge.
   - B) The dev on the land card.

   **Recommend A.** SDET wrote the spec and already has a post-merge card. This needs a line in the SDET role skill,
   and that ties to TA-03's open decision 2 (the skill diffs are still unapplied).
6. **Which gaps get E2E coverage?**
   - G1 create order, G3 copy roster, G4 several jerseys and G6 admin list are workflow steps. **Recommend adding
     them** (≈35 s full, ≈25 s core for G1/G4/G6).
   - G7 (intake form, pricing calculator) is a product call: is the marketing site part of the "80%" the gate
     protects? **Recommend** one visitor test in the full suite, not in @core.
7. **Deleting `image-egress.img02`.** Its real value is the egress quota: the big-PNG fixture is uploaded once per
   deployment.
   - A) Move `expect(reused)` into `global-setup.ts` and delete the test.
   - B) Keep it in the full suite (0.78 min).

   **Recommend A.**
8. **The pixel/layout tests** (public-form:184 ×2, :283, size-chips:257) were Done-when lines JCC accepted.
   Deleting them means those rules are only checked by eye from screenshots. **Recommend delete**, in line with
   CLAUDE.md ("No criteria that pin exact copy, snapshots…"), but it is JCC's call.
