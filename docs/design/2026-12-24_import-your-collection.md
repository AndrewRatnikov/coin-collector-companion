# Import your collection: one review page, from any list (2026-12-24)

Design brief for the "Import your collection" flow: where the list comes from, columns checked by their values, one review page that puts decisions first, and a Done screen that shows which checklists the coins already start. It builds on [`2026-12-10_import-own-coins.md`](2026-12-10_import-own-coins.md) (step 2 and the Done counts, unchanged) and [`2026-12-12_price-quantity-note.md`](2026-12-12_price-quantity-note.md) (detail columns, R30–R40, unchanged). The artboards are static drawings with sample data (a 1,840-row file); coins and checklists are from the real catalog and `seed/templates`. Nav bars and icons are approximations: keep the real ones. Use the app's tokens, not hexes. Where an artboard and this text differ, this text wins.

**Status:** Chosen: Option B (One review page), 2026-12-24, and approved for implementation on 2026-12-24, with the four open questions answered (see Open questions). Canvas: https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf. Other options were explored on the canvas; this brief covers only B.

Clickable prototype: [B · Clickable prototype](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#play-B-prototype).

## Problem

A collector who already keeps a list (a spreadsheet, or an export from another coin app) is who import is for: it is how they try the gap view without retyping. Today the flow asks nothing about where the list came from, shows 11 column selects with header names only, and lists every row in file order, so the few rows that need a decision are lost among hundreds. When the import finishes, it shows counts and nothing about the checklists those coins already start (backlog 7.2 and 7.4).

## Baseline (today)

Traced through `apps/web/src/app/collection/import/page.tsx`, `components/collection-import/*` and `apps/api/src/collection-import/column-mapping.ts`, for files of 300 rows. This was not run against a live server. Taps leave out scrolling and the system file picker.

| File | Phone taps | Desktop clicks | Decisions | Where a user gets stuck |
|---|---|---|---|---|
| Clean: the app's own export, 3 ambiguous rows | ~11: menu 2, choose file 2, Preview 1, 3 × (open select + choose) 6, Confirm 1 | ~10 | 3 | The 3 rows sit somewhere in 300 rows in file order, with no filter or sort: about 30,000 px of scrolling on a phone. The 11 column selects are shown above everything, even when nothing needs mapping. |
| Unknown column names ("Land, Wert, Jahr") | ~18: to preview 5, 3 selects × 2 + Apply 7, decisions 4, Confirm 1, plus a second read of the file | ~17 | 5 (3 columns, 2 rows) | The first thing shown is "Invalid 300", with "Country is missing" on every row. The selects show header names only, so a column can't be checked against its values. Only one hint line says what is missing. |
| Mostly not in the catalog: 40 matched, 255 rows in 17 country and denomination groups | ~110: to preview 5, Next 1, 17 groups × ~6 (country, denomination, select), Confirm 1 | ~95 | 34+ | Step 1 is 300 rows of "Add it in step 2" with nothing to do. Step 2 needs a country and a denomination for every group. Over 200 rows hits the cap, so the same file has to be imported again for the rest. |

Entry points today: the collection header, the empty collection and the account menu all say "Import from CSV". The stats page offers it only while empty. The Done screen shows four counts and the rows-not-imported card.

With this design, the clean file takes ~5 taps (file 2, Read my file 1, 3 decisions 3 if wanted, Confirm 1, source already selected). The unknown-columns file takes ~9, and the fix happens on the same page. The third file still needs step 2's groups, which this design leaves as agreed.

## Design

### Start ([desktop](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-start-desktop), [phone](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-start-phone))

The page title and intro stay. Under them, two numbered parts, side by side on desktop and stacked on a phone:

1. **Where is your list from?** A radio group: A spreadsheet, OpenNumismat, Colnect, uCoin (2 columns on a phone). Under it, a disclosure "How do I get a CSV from {source}?" with that source's steps, and the link "Download an example file".
2. **Choose your file.** A file field that also takes a dropped file on desktop, the limits line, and the primary button **Read my file**.

The [source list with Numista](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-numista-phone) was drawn for open question 1, and is also a Tweak on every start artboard. Not built: open question 1 was answered no.

### Review ([desktop](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-review-desktop), [phone](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-review-phone))

Step 1 of the stepper is renamed **Review** (it was "Check matches"). The page, top to bottom:

- The file line: file name, row count, source, and **Choose another file**.
- **Columns**, a card. When every needed column was found, it is one short line: each mapped field with its first values from the file, and **Change columns**. When something is missing it opens by itself ([phone](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-columns-phone), [desktop](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-columns-desktop)): an alert naming what is still needed, then one row per field with the column select and that column's first values, and **Use these columns**. Until then no row sections are shown.
- **Needs your decision**, open: each ambiguous row with its candidates as buttons (a table on desktop, cards on a phone), **Skip**, and once a coin is picked, **Use it for the {n} rows like this**.
- Closed sections with counts: **Can't be read**, **Not in the catalog**, **Ready to import**, **Already owned** (with "{n} will change" when details would change).
- The dark selection bar from the 2026-12-10 brief: counts, **Start over**, and **Next: add your own coins** or **Confirm import**.

### Add your own coins

Unchanged: step 2 of `2026-12-10_import-own-coins.md` (R1–R16), including the [200 limit](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-cap-phone) and [confirm failed](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-failed-phone) screens, drawn there and copied onto this canvas.

### Done ([desktop](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-done-desktop), [phone](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-done-phone))

"Import complete", then the four counts as one line instead of tiles. Then **Your coins already start {n} checklists**: a card per checklist with "You own {owned} of {total}", a progress bar and **Start this set** (or **Open your set**). Then the rows-not-imported card and the links, as today.

### Entry points ([all four](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-entry-desktop))

Empty collection, collection header, stats page and account menu: labels and one new line on the stats page (R33).

## Rules

### Start

- **Phone and desktop.** Everywhere in this brief, "phone" means a window narrower than 768 px and "desktop" 768 px or wider: the breakpoint the import page already uses (`useMediaQuery('(min-width: 768px)')`). Layout and row counts follow the window as it is resized. Only the how-to disclosure's open or closed state (R3) is decided once, when the page loads.
- **R1. Sources.** In this order: A spreadsheet, OpenNumismat, Colnect, uCoin. One is always selected. Numista is not listed, has no preset and is not mentioned anywhere in the UI (open question 1, answered no).
- **R2. Default.** The first visit selects "A spreadsheet". After a confirmed import, the source used is saved in the browser under a key per user id, and preselected next time for that user. Two accounts on one browser keep their own. The Log out button clears that user's key. A forced sign-out (a failed token refresh that sends the user to /login) leaves it: it holds nothing private.
- **R3. How-to.** The disclosure is open on desktop and closed on a phone when the page loads, and its title follows the selected source. "A spreadsheet" has the steps in the copy table. The three app sources show `import.howto.app` ("If {source} can save your list as CSV, choose that file here. If a column isn't recognized, you can match it on the next page.") until their export steps are written from a real export (open question 2, answered: no real files yet). There is no placeholder text. No other app's menu names are invented.
- **R4. Example file.** A static file `example-collection.csv` served by the web app: UTF-8 with BOM, the export header from R30 of the 2026-12-12 brief (the same in both languages), and 5 rows of real catalog coins with one grade, one price and one note. It imports with no manual mapping.
- **R5. Checked before reading.** The browser checks the chosen file. A name not ending in `.csv` (any case) shows `import.error.notCsv` with its hint. A size over `IMPORT_MAX_FILE_BYTES` shows `import.error.fileTooLarge` with its hint. Neither sends a request. Too many rows, not UTF-8, empty and no data rows still come from the server's codes, as today. Too many rows adds `import.error.tooManyRowsHint`; the others show today's message with no extra hint, for every source.
- **R6. Errors.** A file error shows under the file field as `role="alert"`, the field gets a 2 px `danger` border and `aria-describedby` to the message, and the chosen source stays. Choosing another file clears the error.
- **R7. Read my file** is disabled until a file is chosen. It sends the preview with the file and the source (R8).

### Source presets

- **R8. Preset.** The preview takes an optional `source`: `spreadsheet`, `openNumismat`, `colnect` or `ucoin`. For an app source, the server tries that source's header names first and then today's synonyms (`HEADER_SYNONYMS`). `spreadsheet`, a missing value or an unknown value behaves exactly like today. Until a source's real export file is in the repo (backlog 7.1), its header list is empty, so it behaves like `spreadsheet`.
- **R9. Shown source.** The file line says "from {source}" for an app source and "A spreadsheet" otherwise. Choose another file returns to Start with the source kept.

### Columns

- **R10. Found or not.** "All needed columns found" means `isImportMappingComplete(mapping)`: Country, Denomination, and Year or Coin.
- **R11. Values shown.** A column's values are its first distinct non-empty trimmed cells, in file order, from `preview.rows[].values`: 3 in the open card, 2 in the short line. Fewer are shown if the column has fewer. A column with no filled cell shows "(blank)". Each value is cut at 24 characters with "…". Values are shown as text, never as markup.
- **R12. Short line.** The mapped fields in `IMPORT_FIELDS` order, each as "{field} {values}". On a phone the first 4, then "+{n} optional".
- **R13. Missing.** When R10 fails, the card opens, the alert lists the missing fields ("Still needed: Denomination." / "Still needed: Country and Denomination." / for Year: "Year or Coin"), and the row sections and their counts are not shown. Each field row shows its select (the headers, plus "Not mapped") and the values of the selected column. A missing field shows "Not mapped" with a `danger` border and "! Needed". A found one shows "✓ Found". When neither Year nor Coin is mapped, both rows show "! Needed" and are always listed, and the alert names them as "Year or Coin". Once one of them is mapped, the other is an optional field (R14). Under the table, "Also in your file, not used:" lists every unmapped column with its first 3 values.
- **R14. Optional fields.** Mapped optional fields are always listed. Unmapped ones are behind "Show {n} more fields", where {n} is how many that shows. Coin counts as optional only while Year is mapped, and Year only while Coin is mapped.
- **R15. Use these columns** is disabled until R10 holds. It reads the file again with that mapping (today's Apply mapping). Every row decision is cleared, as with any new preview. "Change columns" on a complete mapping opens the same card. Closing it without using it changes nothing.

### Rows

- **R16. Sections and order.** Needs your decision, Can't be read, Not in the catalog, Ready to import, Already owned. A section with no rows at all is not shown. "Needs your decision" is shown whenever the file has an ambiguous row: once every one is picked or skipped, its count is 0 and its heading adds "Nothing left to decide", and its rows stay with Undo. Rows inside a section are in file order.
- **R17. Which section.** Needs your decision: `status === 'ambiguous'`. Can't be read: `invalid`. Not in the catalog: `unmatched` (picking a coin with Find in catalog moves it to Ready; Skip keeps it there as Skipped). Ready to import lists matched rows that are not already owned, including duplicates in the file, which carry today's "Duplicate in file" flag. Already owned: `alreadyOwned`. Each row is listed in exactly one section: a row picked in Needs your decision stays listed there, and a row resolved with Find in catalog stays listed in Not in the catalog as "Resolved".
- **R18. Counts.** Ready to import's count is always the bar's {ready} (today's To be imported count): it leaves out duplicates in the file and adds rows picked in Needs your decision and rows resolved with Find in catalog. Duplicates are counted only in the file line ("{n} duplicates"). The Needs your decision count is the rows still undecided; Not in the catalog's count is the rows neither resolved nor skipped. Other sections count their rows. Picked and skipped rows stay in place with their state and **Undo** until a new preview or reload.
- **R19. Picking.** The candidates are a radio group named "Line {line}". Choosing one picks it. **Skip** marks the row skipped. **Undo** clears either.
- **R20. Rows like this.** Two undecided ambiguous rows are "like" each other when their trimmed cells in every mapped identity column (country, denomination, year, mint mark, variety, coin) match (case-insensitive, accents kept), and their candidate sets are the same coins. Before a pick, a row with such rows shows "{n} more rows say the same." After a pick, it shows **Use it for the {n} rows like this**, which picks the same coin for every row still undecided among them. The singular is "1 more row says the same." / "Use it for the 1 row like this".
- **R21. How many rows show.** Needs your decision shows its first 10 rows on desktop and first 3 on a phone, then "Show {n} more", where {n} is how many rows that click adds: 50, or fewer when fewer are left. The other sections are closed when the page loads and show 50 rows at a time when opened. Open and closed is kept until a new preview. (The desktop artboard shows 4 of 12 rows for space.)
- **R22. Finding a row** (Ready to import and Already owned, once opened): a field "Find a row". Text is matched as a substring of the row's cells joined by spaces, ignoring case and accents. An all-digit text also matches the line number. Matching rows show 50 at a time, with the same "Show {n} more".
- **R23. Undecided rows don't block.** Next or Confirm works with rows left undecided. They are not imported and are in the rows-not-imported download with today's reason.

### Bar

- **R24. Bar text.** "{ready} coins ready to import · {m} rows not in the catalog · {k} still need a decision". A part that is 0 is left out. {ready} is today's To be imported count, {m} is R16 of the 2026-12-10 brief, and {k} is R18. The phone uses the short form. It is one `role="status"`, debounced 500 ms, as today.
- **R25. Primary.** "Next: add your own coins" when step 2 exists (R1 of the 2026-12-10 brief), otherwise "Confirm import". While R13's columns are missing, the bar shows "{n} field(s) still needed" and only Start over.

### Done

- **R26. Which checklists.** Curated checklists (canonical sets) in which the user owns at least one coin once the import is confirmed, counting every coin owned, not only this import's. Sorted by owned count (high first), then name (`localeCompare(…, 'en')`), then id. The section is hidden when there are none.
- **R27. Card.** "You own {owned} of {total}": {owned} is the number of the checklist's coins the user owns (different coins, not copies) and {total} is the checklist's coin count. The progress bar is decoration (`aria-hidden`); the text carries the number.
- **R28. How many.** The first 6 on desktop (3 columns) and 3 on a phone, then "Show {n} more checklists", where {n} is all the rest, and which shows them all.
- **R29. Button.** **Start this set** clones the checklist the way the checklist page does today, then opens the new set. If one of the user's sets was cloned from it, the card says "· already in your sets" and the button is **Open your set** (the newest such set). Only the first card's button is primary.
- **R30. Counts and the rest.** The four counts keep the formulas of R11 in the 2026-12-10 brief, as one line. The skipped sentence, the rows-not-imported card and the links stay as they are.
- **R31. Loading.** The checklists load after the confirm succeeds. While they load, the section shows 3 card skeletons. If they fail, the section is left out and nothing else changes.

### Everything else

- **R32. Waking server.** When reading the file or confirming takes over 3 seconds, `ServerWakingNotice` shows under the status line (the existing `useSlowLoading`).
- **R33. Entry points.** The empty collection's secondary button and the account menu say "Import your collection". The empty collection and the empty stats page add the line "From a spreadsheet, OpenNumismat, Colnect or uCoin." The collection header's button says "Import", next to Export. The stats page with data adds one line under the charts: "Keep some coins in a spreadsheet or another app? Import them". All go to `/collection/import`.
- **R34. Reload and leaving** start from scratch, as today. Only the remembered source (R2) survives.
- **R35. Unchanged.** Nothing is saved until Confirm. CSV only, 5 MB, 2,000 rows, 200 own coins (the constants in `packages/shared`). Blank cells never clear saved details (R35 of the 2026-12-12 brief). Own coins store identity facts only and stay private until reviewed. The rows-not-imported download keeps its contents (R12 of the 2026-12-10 brief).
- **R36. Analytics.** `collection_import_confirmed` gains `source` (one of R8's values). Start this set on Done sends the existing `set_cloned` event (`source: 'canonical'`), with no new event.

## Accessibility

- **Sources:** native radio inputs in a `fieldset` whose `legend` is the "Where is your list from?" heading. The arrow keys move between them.
- **Disclosures** (How-to, sections, Change columns): a heading that contains a `<button aria-expanded aria-controls>`. The artboards put the heading inside the button: build it the other way round.
- **Candidates:** native radios styled as buttons, one group per row named "Line {line}". The picked one shows "✓" and a thicker border, not only a colour.
- **Status words:** "✓ Found", "! Needed", "! " before file errors, counts in text. Colour is never the only sign.
- **Focus:** after Read my file, focus goes to the page's h1 once the review loads. After Use these columns, it goes to the first section's heading. On every step change, it goes to the step's heading (as today). File and confirm errors are `role="alert"`.
- **Tab order on Review:** Choose another file → Change columns (or the column selects, then Use these columns) → each decision row (its radios, then Use it for…, Skip) → Show more → each section's button → the bar (Start over, primary). The bar is last in DOM order, and the page has bottom padding equal to its height.
- **Touch:** 44 px for radios, candidate buttons, section buttons and bar buttons on a phone.

## States

| State | Phone and desktop |
|---|---|
| First visit | [Start](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-start-phone), "A spreadsheet" selected, no file |
| Reading the file | [Status line and skeletons](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-reading-phone), Next disabled |
| Server waking up | [Same, plus the waking notice after 3 s](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-waking-phone) |
| Wrong file type | [Checked in the browser](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-wrongtype-phone) (R5) |
| Too large | [Checked in the browser](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-toolarge-phone) (R5) |
| Too many rows | [From the server](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-toomany-phone) |
| Not UTF-8 | [From the server](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-notutf8-phone): today's message, no hint, for every source (the artboard's per-source hint waits for backlog 7.1) |
| Empty file, header only, rate limited | Today's messages in the same place as the file errors. Not drawn |
| Unknown columns | [Phone](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-columns-phone), [desktop](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-columns-desktop) (R13) |
| Some rows need a decision | [Phone](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-review-phone), [desktop](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-review-desktop) |
| No row needs a decision | The section is not shown; Ready and the others as drawn. Not drawn |
| Nothing matched | [Note and Not in the catalog](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-nomatch-phone); Next goes to step 2 |
| Everything already owned | [Card, "Nothing to import"](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-owned-phone) (the 2026-12-10 rule, R39 of 2026-12-12) |
| Limit of 200 reached | [Step 2, agreed design](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-cap-phone) |
| Confirm failed | [Step 2, agreed design](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-failed-phone); on Review (no step 2) the same alert sits in the bar |
| Confirming | Primary "Importing…", disabled, as today |
| Done | [Phone](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-done-phone), [desktop](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-done-desktop) |
| Done, no checklist started | The checklist section is not shown. Not drawn |
| Done, checklists loading or failed | R31. Not drawn |
| Signed out | `RequireAuth`, as today |
| Dark | [Review](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-dark-phone): tokens only. Every artboard has a Theme tweak |
| Spanish | [Review](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-es-phone): the bar wraps to two lines, nothing is cut at 390 px |
| Numista listed | Not built: open question 1 was answered no ([artboard](https://claude.ai/artifact/QBRKA7EFHwGrWr8Vz8s8mf#artboard-B-s-numista-phone) kept for the record) |

## Components

- **Reused** (`apps/web/src/components/`): `collection-import/import-stepper` (step 1 renamed), `import-selection-bar`, `unmatched-groups`, `unmatched-group-rows`, `catalog-value-combobox`, `coin-search-picker` (Find in catalog), `import-warnings`, `import-detail-warnings`; `ui/server-waking-notice`, `ui/skeleton`, `ui/list-skeleton`. The `lib/import-*.ts` functions keep their rules.
- **New:**
  - `ImportSourcePicker`: the source radios, how-to disclosure and example link. Nothing like it exists.
  - `ImportColumnsCard`: the short line and the open table with values (R10–R15). It replaces `ImportMappingForm`, which shows header names only.
  - `ImportReviewSections` and `ImportDecisionRow`: the sections with counts, paging and find (R16–R22). They replace `ImportPreviewTable`'s single file-order table.
  - `ImportChecklistSuggestions`: the Done cards (R26–R31).
  - Pure functions in `apps/web/src/lib` with unit tests: column values (R11), missing fields (R13), sections (R17), rows like this (R20), row find (R22), checklist order (R26).
- **Unused after this:** `import-mapping-form.tsx` and `import-preview-table.tsx` and their tests, once their parts are moved. The Architect decides what moves where. The keys `import.mappingTitle`, `import.mappingHint`, `import.mappingApply` and `import.previewButton` are replaced (see Copy).

## API

No database change.

- **Preview:** `POST /collection/import/preview` takes an optional `source` field (R8). The response is unchanged.
- **Presets:** per-source header lists in `apps/api/src/collection-import/column-mapping.ts`, empty until backlog 7.1's files exist, with a test per preset against its file (backlog 7.5).
- **Checklist progress:** a signed-in read returning every canonical set the user owns at least one coin of: `id`, `name`, `ownedCount`, `coinCount`, and the id of the user's newest set cloned from it (or null). Today's `GET /sets/summary` returns only one `suggestedSet`. Extending it or adding a route is the Architect's choice.

## Copy

Keys go in `locales/en/collection.ts` and `locales/es/collection.ts` (`import.`, `collection.`), `common.ts` (`nav.`) and `stats.ts` (`stats.`). "New" or "changed" in the first column.

| Key | English | Spanish |
|---|---|---|
| new `import.source.title` | Where is your list from? | ¿De dónde es tu lista? |
| new `import.source.spreadsheet` | A spreadsheet | Una hoja de cálculo |
| new `import.source.spreadsheetHint` | Excel, Numbers, Google Sheets or any CSV | Excel, Numbers, Google Sheets o cualquier CSV |
| new `import.source.openNumismat` / `colnect` / `ucoin` | OpenNumismat / Colnect / uCoin | OpenNumismat / Colnect / uCoin |
| new `import.source.notListed` | Not listed? Choose “A spreadsheet”: any CSV with a header row works. | ¿No aparece? Elige «Una hoja de cálculo»: sirve cualquier CSV con fila de encabezado. |
| new `import.source.from` | from {source} | de {source} |
| new `import.howto.title` | How do I get a CSV from {source}? | ¿Cómo saco un CSV de {source}? |
| new `import.howto.titleSpreadsheet` | How do I get a CSV from a spreadsheet? | ¿Cómo saco un CSV de una hoja de cálculo? |
| new `import.howto.sheet1` | One coin per row, with a header row on top. | Una moneda por fila, con una fila de encabezado arriba. |
| new `import.howto.sheet2` | Country, denomination and year are needed. Mint mark, variety, grade, copies, price and notes are optional. | Hacen falta país, denominación y año. Ceca, variedad, grado, ejemplares, precio y notas son opcionales. |
| new `import.howto.sheet3` | Excel: File › Save As › CSV UTF-8. Google Sheets: File › Download › Comma-separated values. | Excel: Archivo › Guardar como › CSV UTF-8. Hojas de cálculo de Google: Archivo › Descargar › Valores separados por comas. |
| new `import.howto.app` (answer 2; replaces the placeholder line) | If {source} can save your list as CSV, choose that file here. If a column isn't recognized, you can match it on the next page. | Si {source} puede guardar tu lista como CSV, elige aquí ese archivo. Si no se reconoce una columna, puedes indicarla en la página siguiente. |
| new `import.example` | Download an example file | Descargar un archivo de ejemplo |
| new `import.exampleHint` | the same columns as Export | las mismas columnas que Exportar |
| new `import.file.title` | Choose your file | Elige tu archivo |
| new `import.file.drop` | Drop a CSV file here, or choose one | Suelta aquí un archivo CSV o elige uno |
| new `import.file.change` | Choose another file | Elegir otro archivo |
| new `import.file.rowsOne` / `rowsOther` | 1 row / {count} rows | 1 fila / {count} filas |
| new `import.read` (replaces `import.previewButton`) | Read my file | Leer mi archivo |
| new `import.error.notCsvHint` | Save it as CSV from your spreadsheet or app, then choose it again. Excel: File › Save As › CSV UTF-8. | Guárdalo como CSV desde tu hoja de cálculo o tu app y vuelve a elegirlo. Excel: Archivo › Guardar como › CSV UTF-8. |
| new `import.error.fileTooLargeHint` | Remove columns you don’t need, or split it into two files and import each. Coins you already own are skipped the second time. | Quita las columnas que no necesites o divídelo en dos archivos e impórtalos por separado. La segunda vez se omiten las monedas que ya tienes. |
| new `import.error.tooManyRowsHint` | Split it into files of up to 2,000 rows and import them one after another. Coins you already own are skipped the second time. | Divídelo en archivos de hasta 2.000 filas e impórtalos uno tras otro. La segunda vez se omiten las monedas que ya tienes. |
| changed `import.step.matches` | Review | Revisar |
| new `import.columns.title` (replaces `import.mappingTitle`) | Columns | Columnas |
| new `import.columns.allFound` | All needed columns found | Están todas las columnas necesarias |
| new `import.columns.allFoundShort` | All needed found | Están todas las necesarias |
| new `import.columns.change` | Change columns | Cambiar columnas |
| new `import.columns.changeShort` | Change | Cambiar |
| new `import.columns.neededOne` / `neededOther` | 1 needed / {count} needed | Falta 1 / Faltan {count} |
| new `import.columns.stillNeeded` (replaces `import.mappingHint`) | Still needed: {fields}. Choose the column that holds it. Rows are matched once it is set. | Falta: {fields}. Elige la columna que lo contiene. Las filas se comparan cuando esté indicada. |
| new `import.columns.stillNeededOther` | Still needed: {fields}. Choose the columns that hold them. Rows are matched once they are set. | Faltan: {fields}. Elige las columnas que los contienen. Las filas se comparan cuando estén indicadas. |
| new `import.columns.yearOrCoin` | Year or Coin | Año o Moneda |
| new `import.columns.found` | Found | Encontrada |
| new `import.columns.needed` | Needed | Falta |
| new `import.columns.valuesHeader` | First values in that column | Primeros valores de esa columna |
| new `import.columns.blank` | (blank) | (vacía) |
| new `import.columns.notUsed` | Also in your file, not used: | También en tu archivo, sin usar: |
| new `import.columns.moreFieldsOne` / `Other` | Show 1 more field / Show {count} more fields | Mostrar 1 campo más / Mostrar {count} campos más |
| new `import.columns.moreOptional` | +{count} optional | +{count} opcionales |
| new `import.columns.use` (replaces `import.mappingApply`) | Use these columns | Usar estas columnas |
| new `import.columns.rowsAfter` | Your rows show here once the needed columns are set. | Tus filas aparecerán aquí cuando indiques las columnas necesarias. |
| new `import.review.decisions` | Needs your decision | Necesitan tu decisión |
| new `import.review.decisionsIntro` | Pick the coin each row means, or skip it. | Elige la moneda de cada fila u omítela. |
| new `import.review.unreadable` | Can’t be read | No se pueden leer |
| new `import.review.unreadableHint` | Year missing or not a year. In “Download rows not imported”. | Falta el año o no es un año. Están en «Descargar filas no importadas». |
| new `import.review.notInCatalogHint` | You can add these as your own coins in the next step. | Puedes añadirlas como tus propias monedas en el paso siguiente. |
| new `import.review.ready` | Ready to import | Listas para importar |
| new `import.review.readyHint` | Matched to one catalog coin. | Coinciden con una moneda del catálogo. |
| new `import.review.willChangeShort` / `willChangeShortOne` | {count} will change / 1 will change | {count} cambiarán / 1 cambiará |
| new `import.review.sameOne` / `sameOther` | 1 more row says the same. / {count} more rows say the same. | Otra fila dice lo mismo. / Otras {count} filas dicen lo mismo. |
| new `import.review.useForOne` / `useForOther` | Use it for the 1 row like this / Use it for the {count} rows like this | Usarla en la fila igual / Usarla en las {count} filas iguales |
| new `import.review.nothingLeft` | Nothing left to decide | No queda nada por decidir |
| new `import.review.showMore` | Show {count} more | Mostrar {count} más |
| new `import.review.find` | Find a row | Buscar una fila |
| new `import.review.findPlaceholder` | 1943, Morgan or a line number | 1943, Morgan o un número de línea |
| new `import.review.noneMatched` | None of your rows matched a catalog coin. | Ninguna de tus filas coincide con una moneda del catálogo. |
| new `import.review.noneMatchedBody` | You can add up to 200 of them as your own coins in the next step: owned at once, private to you until a reviewer adds them to the catalog. | Puedes añadir hasta 200 como tus propias monedas en el paso siguiente: pasan a tu colección al momento y solo tú las ves hasta que un revisor las añada al catálogo. |
| new `import.review.duplicates` / `duplicatesOne` | {count} duplicates / 1 duplicate | {count} duplicadas / 1 duplicada |
| new `import.bar.decisionsOne` / `decisionsOther` | · 1 still needs a decision / · {count} still need a decision | · falta decidir 1 / · faltan por decidir {count} |
| new `import.bar.decisionsShort` | {count} need a decision | {count} por decidir |
| new `import.bar.fieldsOne` / `fieldsOther` | 1 field still needed / {count} fields still needed | Falta 1 campo / Faltan {count} campos |
| new `import.done.checklistsOne` / `checklistsOther` | Your coins already start 1 checklist / Your coins already start {count} checklists | Tus monedas ya empiezan 1 lista / Tus monedas ya empiezan {count} listas |
| new `import.done.checklistsIntro` | Start one to see exactly which coins are missing. Ownership carries across sets. | Empieza una para ver exactamente qué monedas te faltan. Lo que tienes cuenta en todas las colecciones. |
| new `import.done.youOwn` | You own {owned} of {total} | Tienes {owned} de {total} |
| new `import.done.inYourSets` | · already in your sets | · ya en tus colecciones |
| new `import.done.openSet` | Open your set | Abrir tu colección |
| new `import.done.moreChecklistsOne` / `Other` | Show 1 more checklist / Show {count} more checklists | Mostrar 1 lista más / Mostrar {count} listas más |
| changed `collection.importLink` | Import your collection | Importar tu colección |
| changed `nav.importCollection` | Import your collection | Importar tu colección |
| new `collection.importShort` | Import | Importar |
| new `collection.importSources` | From a spreadsheet, OpenNumismat, Colnect or uCoin. | Desde una hoja de cálculo, OpenNumismat, Colnect o uCoin. |
| new `stats.importLine` | Keep some coins in a spreadsheet or another app? | ¿Tienes monedas en una hoja de cálculo u otra app? |
| new `stats.importLink` | Import them | Impórtalas |

Reused unchanged: `import.title`, `import.intro`, `import.limitsHint`, `import.previewing`, `import.error.*` (the messages), `import.summary.unmatched`, `import.summary.alreadyOwned`, `import.row.skip`, `import.row.reset`, `import.row.search`, `import.status.resolved`, `import.flag.*`, `import.startOver`, `import.next`, `import.confirm`, `import.confirming`, `import.result.*`, `import.download.*`, `import.allOwned.*`, `common.serverWaking`, `dashboard.suggestionCta` ("Start this set" / "Empezar esta colección") for the card button.

Numbers use the locale's grouping (1,840 / 1.840). "Checklist" is "lista" in Spanish here, as in "lista curada" on the dashboard.

## Out of scope

- Reading `.xlsx` or other formats, and guessing the source from the header row (Option C's idea).
- Numista in any form: not listed, no preset, no mention in the UI (open question 1, answered no).
- Saving a column mapping for next time, beyond the remembered source.
- Editing row values on the Review page (only step 2's own coins can be edited).
- Changes to step 2 and to the admin review.
- Adding checklists that aren't curated (public sets) to Done.

## Handoff for `/run-dev`

Chosen on 2026-12-24 and approved for implementation the same day. All four open questions are answered, so nothing is left undecided: the app sources behave like "A spreadsheet" with empty header lists (R8) and show `import.howto.app` (R3), Numista is not listed (R1), the source is remembered in the browser per user id (R2), and the Done cards count every owned coin (R26).

| Route | State | Look for |
|---|---|---|
| `/collection/import` | first visit, phone and desktop | four sources, "A spreadsheet" selected, how-to, example link, no Numista |
| `/collection/import` | a `.xlsx` file; a 6 MB file | message without a request (R5) |
| `/collection/import` | file with "Land, Wert, Jahr" headers | Columns card open, "Still needed: Denomination.", values under each field, no row sections |
| `/collection/import` | app's own export with 3 ambiguous rows | short Columns line, Needs your decision open with 3 rows, others closed |
| `/collection/import` | 8 rows "USA, Cent, 1922" | "7 more rows say the same."; after a pick, Use it for the 7 rows like this |
| `/collection/import` | Ready opened on a 2,000-row file, phone | 50 rows, Show 50 more, Find a row |
| `/collection/import` | Done after importing Lincoln cents | Lincoln Wheat Cents card "You own {n} of 142", Start this set |
| `/collection`, `/dashboard/stats`, account menu | entry points | new labels and the stats line |
| all of the above | dark, Spanish, phone | tokens only, nothing cut |

The Architect must not decide differently on: nothing saved before Confirm (R35), presets never inventing header names (R8), sections and their order (R16, R17), undecided rows not blocking (R23), and what the checklist counts count (R27).

## Open questions

All four were answered on 2026-12-24. The answers win over the rest of this brief and are written into the rules above.

1. **Numista.** It is on the scope firewall ("any Numista dependency"). Reading a user's own Numista export calls no outside service, but the backlog says it needs an explicit PRD decision. The canvas shows the source list with it (B state · Source list with Numista) and without it (every start screen). Which one?
   **Answered: no.** Numista is not listed, has no preset and is not mentioned in the UI (R1).
2. **Real export files (backlog 7.1).** No header names are written for the app sources until these exist. Needed, each with its licence and origin recorded next to it: one real CSV export from OpenNumismat, one from Colnect, one from uCoin (and Numista if 1 is yes). Each should have at least 50 rows with mint marks, varieties, a grade column and a price column if the app has them, plus a note of the menu path used to export it and the encoding it produced. These also give the how-to text (R3) and the not-UTF-8 hint per source.
   **Answered: not available yet.** The three app sources stay, with empty header lists (R8). The placeholder line is not shipped; the app sources show `import.howto.app` instead: "If {source} can save your list as CSV, choose that file here. If a column isn't recognized, you can match it on the next page." / "Si {source} puede guardar tu lista como CSV, elige aquí ese archivo. Si no se reconoce una columna, puedes indicarla en la página siguiente." (R3). No per-source not-UTF-8 hint.
3. **Remembered source (R2).** Kept in the browser per account. Should it follow the account across devices instead? That would need a stored preference.
   **Answered: in the browser, per user id** (R2). No stored preference.
4. **Done counts every owned coin (R26),** not only this import's. That matches the set page's numbers. Should the cards say how many of the {owned} came from this file?
   **Answered: count every owned coin** (R26). No separate count for this file.
