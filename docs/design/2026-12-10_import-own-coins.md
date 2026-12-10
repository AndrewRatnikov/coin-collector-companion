# Import own coins: a separate step for the rows the catalog doesn't have (2026-12-10)

Implementation brief for adding unmatched CSV import rows as the user's own pending coins, and for the admin filter and group approval that go with it. Spec: [`docs/backlog_import-own-coins.md`](../backlog_import-own-coins.md) (decisions 1–10 bind this brief). Reference markup: the `.dc.html` files in [`2026-12-10_import-own-coins/`](2026-12-10_import-own-coins/). They are static drawings with sample data (a 300-row Numista-style file); their nav bars are approximations: keep the real `SiteNav`, `MobileTabBar` and page chrome. Every artboard has a Theme tweak (light / dark); use the tokens in `globals.css` and the dark-theme brief ([`2026-12-06_dark-theme.md`](2026-12-06_dark-theme.md)), never hard-coded hexes.

**Status:** Chosen: Option C (A separate step for your own coins), 2026-12-10. Canvas: https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk. Other layouts were explored on the canvas; this brief covers only C.

## Problem

A collector importing a file whose coins are mostly outside the catalog (a Numista user with world coins) sees "180 matched, 1,020 unmatched" and can do nothing with the unmatched rows: they are listed with a reason and dropped. The submission flow already supports private pending coins, but one at a time from a form. This brief adds a step to the import where those rows become the user's own coins, grouped so a spelling is fixed once per group, plus the admin tools to promote them by series.

## Design

The import keeps its upload screen. After the preview, the flow has up to three steps, shown by a stepper under the page title: **1 Check matches**, **2 Add your own coins**, **3 Done**. Step 2 exists only when the preview has at least one `unmatched` row (R1).

### Step 1: Check matches ([desktop](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-step1-desktop))

Today's preview, top to bottom: stepper; file line (file name, row count, mapped columns, **Change columns** which reopens today's `ImportMappingForm`); the summary `<dl>` (Matched, Already owned, Ambiguous, **Not in the catalog** (renamed from Unmatched), Invalid, To be imported, and Grades to set when a grade column is mapped); `ImportWarnings`; today's `ImportPreviewTable`.

Changes to the table:
- A matched row whose coin is the user's own pending coin (`coin.status === 'pending'`) carries the tag **Your submission, waiting for review** after the coin label, in the accent-100 tag style (accent-100 fill, accent-200 border, accent-700 text, sentence case). The tag sits next to **Already owned** when both apply.
- An `unmatched` row shows status **Not in catalog** and the hint **Add it in step 2** in place of today's reason. It keeps **Find in catalog** and **Skip**.

The confirm button moves from above the table into a dark selection bar pinned to the bottom of the viewport (the `bar` token pattern of the select-mode bar): on the left **{n} coins ready to import · {m} rows not in the catalog** ({n} is the summary's To be imported count; {m} counts the rows R1 sends to step 2, see R16), on the right **Start over** (outline on bar) and the primary button. The primary is **Next: add your own coins** when step 2 exists, **Confirm import** when it doesn't ([nothing unmatched, phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-none-phone)).

### Step 2: Add your own coins ([desktop](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-desktop), [phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-phone))

Top to bottom:
1. Stepper (desktop) or the label **Step 2 of 3 · Add your own coins** plus the h1 **Add your own coins** (phone).
2. Heading **{count} rows aren't in the catalog** ({count} as R16), the intro paragraph, and **Download rows not imported (CSV)** (desktop: right of the heading; phone: below the group list).
3. A muted line (neutral-100 box): **From step 1: {count} matched coins will be added.** ({count} = step 1's To be imported count) followed, when {n} > 0, by **{n} of them are your submissions, waiting for review.** {n} counts only the rows inside that To be imported count whose coin has `status === 'pending'`, so {n} ≤ {count}; own submissions that are already owned are not in it (they still carry the tag on step 1). When {count} is 0 the whole line is hidden.
4. The group table (desktop, ≥768px) or group list (phone, <768px):
   - **Desktop table** columns: checkbox, **In your file** (raw country · raw denomination, medium weight), **Country** (combobox), **Denomination** (combobox), **Selected** (`{selected} / {total}`, mono, right-aligned), expand button (chevron). The header checkbox is **Every ready group**.
   - **Phone list**: above it, **Every ready group** (checkbox) and **{n} groups**. Each item is one 64px row: 44px checkbox cell, the raw name with a subline **{country} · {denomination} · {selected}/{total}** (or the missing-value hint in `danger`, R4), and a 44px expand button. The country and denomination comboboxes appear only inside an expanded group, stacked, 44px high, labelled **Country** and **Denomination**.
   - An **expanded group** shows its rows: per row a checkbox, **Line** (mono, muted), **Year**, **Mint mark**, **Variety** inputs, and the grade as a read-only `GradeChip` when a grade column is mapped (desktop column; on phone the line number and grade are dropped from the row and the three inputs sit in a 70 / 52 / flexible grid). Desktop rows sit in a neutral-100 inset table under the group row.
   - First 4 rows, then **Show {n} more rows**; first 10 groups, then **Show {n} more groups** (R2).
5. The selection bar: **{n} of 200 selected as your coins · {m} matched coins from step 1** (desktop) or **{n} of 200 selected · plus {m} matched** (phone); **Back** (outline on bar) and **Confirm import** (primary on bar, accent-700 with on-accent text).

The comboboxes ([country picker open](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-A-picker), drawn for option A, same control): a text input with a listbox below in three parts: **In the catalog** (values from `GET /catalog/facets`, filtered by the typed text), **New in this import** (values the user has typed as new in other groups, each with **{n} groups**), and a last option **Add "{value}" as a new country** (or denomination) when the typed text matches no listed value. A chosen new value shows a **New** tag inside the field; a new value chosen from "New in this import" shows the muted text **New in this import** instead.

### Step 3: Done ([desktop](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-Done-desktop), [phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-Done-phone))

The h2 **Import complete** (desktop under the page h1; phone as the h1), then a four-tile `<dl>` (desktop 4 columns, phone 2×2): **Imported** with hint **Catalog coins added to your collection**; **Added as your coins** (number in accent) with **Owned now, waiting for review**; **Already owned** with **Nothing changed**; **Skipped** with **Already submitted by someone else**. Phone shows only the Skipped hint. When Skipped > 0, a sentence follows (**{n} rows were already submitted by someone else…**) and, on desktop, a bullet list of those rows (**Line {line}** · raw country · raw denomination · year and mint mark). Then a card: **{n} rows were not imported**, its explanation, and the outline button **Download rows not imported**. Then the links **View your collection**, **My submissions** (`/catalog/mine`) and the button **Import another file**. Step 3 shows the stepper with every step marked done and none of them a link: a confirmed preview can't be reopened.

### `/admin/submissions` ([desktop](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-Admin-desktop), [phone with confirm](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-Admin-phone))

Under the h1, a **Source** filter: three pill buttons **Form**, **Import**, **All** (the list-toolbar chip look; Form selected by default).
- **Form**: today's page, unchanged.
- **Import** and **All**: an **Import groups** section (h2 with the group count, an intro line, a table on desktop / a list on phone of **Country · Denomination** and **Pending coins**, with **Show** and **Approve all** per group), groups sorted by count, largest first, ties A–Z by "country · denomination" (case-insensitive); the first 10 are shown, then **Show {n} more groups** shows all; then the submissions list (`SubmissionReviewItem`), each import item carrying a **From import** tag. With **All**, form and import submissions share the list, newest first as today.
- **Show** narrows the list below to that group, and its row then reads **Showing below** (highlighted in accent-100) with the list heading **{country} · {denomination} · {n} pending**. Pressing **Show** on the highlighted group again, or choosing a source, clears it.
- **Approve all** asks first. Desktop (≥768px): an inline panel under the group row with the question and **Cancel** / **Approve {n} coins**. Phone: `ConfirmDialog` with title **Approve {n} coins?**, body, **Approve {n} coins** and **Cancel**. Both use the same strings (R12).

## Rules

- **R1. Steps.** Step 2 exists when the preview has at least one row with `status === 'unmatched'` that the user has neither picked a catalog coin for nor skipped on step 1. The stepper then shows three steps; otherwise two (**Check matches**, **Done**) and step 1's primary is **Confirm import**. **Next** is enabled even when nothing is matched (a file of only foreign coins). **Back** returns to step 1 with all step 2 choices kept; step 1 changes to unmatched rows (picking a coin, Skip, Undo) add or remove them from step 2's groups, keeping every other choice. **Change columns** (a new preview), **Start over**, a reload or leaving the page start from scratch, as today. Moving between steps scrolls to the top and moves focus to the step's heading.
- **R2. Groups.** Step 2 groups the rows that R1 sends there by their raw country and raw denomination cells, trimmed, compared case-insensitively with accents kept (`Frankreich` and `frankreich` are one group, `España` and `Espana` are two). A group shows the spelling of its first row in file order. Groups sort by row count, largest first, ties by first line ascending. Rows inside a group are in file order. Groups start collapsed; the first 10 are shown, **Show {n} more groups** shows all. An expanded group shows its first 4 rows; **Show {n} more rows** shows all of that group's rows.
- **R3. Group country and denomination.** Each group has one country and one denomination value that every row in it uses. Prefill: the row's `parsed.country` / `parsed.denomination` when non-null (a catalog value); otherwise empty, and the combobox's first option is **Add "{raw}" as a new …** with the raw cell. A typed value is trimmed and inner whitespace collapsed; if it equals a catalog value case-insensitively it becomes that catalog value (no **New** tag). New values are shared across groups for the session: once "France" is new in one group, it is listed under **New in this import** in every group's combobox. The same folding applies to them: a value typed in another group that equals an earlier new value after trimming, whitespace collapsing and case-insensitive comparison becomes that earlier value, with the spelling first entered ("france" typed after "France" becomes "France"). The check order is catalog values first, then new values. The value sent is exactly the chosen text.
- **R4. Ready.** A group is ready when both its country and denomination are set. A group that is not ready shows its hint (**Choose a country**, **Choose a denomination**, or **Choose a country and denomination**) in `danger` text, and its checkbox and its rows' checkboxes are disabled. Clearing a value of a ready group deselects all its rows.
- **R5. Row fields.** Year, mint mark and variety start from the row's `parsed.year`, `parsed.mintMark`, `parsed.variety`. Year must be a whole number from 1000 to the current year + 1 (the `CreateCoinDto` range; show the actual upper year). Mint mark and variety are free text, trimmed, and may be empty; the server normalises them as it does for `POST /catalog`. A year that fails the check shows the input with a 2px `danger` border and, under the row, the message box (danger-bg, danger-line border, danger text) **Line {line}: year must be between 1000 and {max}.**, or **Line {line}: enter a year.** when empty. The check runs on blur and on Confirm. A failing row is deselected and its checkbox disabled; when fixed, it stays deselected until the user selects it. The group's subline adds **{n} rows need a fix** ([year error, phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-year-phone)).
- **R6. Selection.** Nothing is selected when step 2 opens. A row checkbox toggles that row. A group checkbox is checked when all its selectable rows are selected, mixed (`indeterminate`) when some are, unchecked when none; clicking it when unchecked or mixed selects that group's selectable rows in file order until the cap; clicking it when checked deselects them all. **Every ready group** does the same across all ready groups, in display order. Selectable = in a ready group and with a valid year.
- **R7. The count.** "{n} of 200 selected" counts selected step 2 rows only, never matched rows. 200 is `IMPORT_MAX_SUBMISSIONS` from `packages/shared`, never a literal. The matched count beside it is step 1's **To be imported** count.
- **R8. The 200 cap.** At 200 selected: every unselected row and group checkbox and **Every ready group** is disabled; groups that can't add rows show **limit reached** in their subline; a notice (accent-100 box) above the list reads **200 selected, the most for one import. Confirm these, then import the same file again for the rest. Rows you add now will show as your submissions.**; the bar reads **200 of 200 selected · the most for one import**. Deselecting any row lifts all of this. A group click that would pass 200 selects rows up to 200 and leaves the group mixed ([cap, phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-cap-phone)).
- **R9. The 1,000 pending cap.** The web can't know the user's pending count before confirming (open question 1). A confirm rejected with 400 `IMPORT_TOO_MANY_PENDING` keeps the user on step 2 with every choice kept and shows, above the bar's buttons, the alert **You can have at most 1,000 coins waiting for review. Select fewer rows, or import again after some are reviewed. Nothing was imported.** (1,000 from `MAX_PENDING_PER_USER`), and a **My submissions** link under the list ([pending cap, phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-pending-phone)).
- **R10. Confirm.** One request: today's `coinIds` and `grades` from step 1 plus `submissions` (one per selected step 2 row: `line`, the group's country and denomination, the row's year, mint mark, variety, and the row's grade when one was parsed). While it runs the primary reads **Importing…** and is disabled, and **Back** is disabled. Any failure keeps the user on step 2 (or step 1 when there is no step 2) with every choice kept and shows the mapped error (`importErrorKey`, plus the new code) followed by **Nothing was imported.** as a `role="alert"` above the bar's buttons ([confirm failed, phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-failed-phone)). On success: step 3, and the `collection_import_confirmed` event (decision 9).
- **R11. Done counts.** **Imported** = `created + ownedExisting` (catalog coins newly owned, including submissions whose key turned out to be an approved coin). **Added as your coins** = `submitted`. **Already owned** = `alreadyOwned`. **Skipped** = `skipped.length` (`already_submitted` only). The skipped rows list shows each skipped line with its raw cells. Today's **Rows skipped** tile (rows the user skipped or left ambiguous) is removed; those rows are counted in **{n} rows were not imported**.
- **R12. Rows not imported (download).** The CSV has every preview row that is not imported or submitted: unmatched rows not selected (Reason **Not selected**), rows the user skipped (**Skipped**), unresolved ambiguous rows (today's `import.reason.multiple_matches` / `variety_not_recognised` text), invalid rows (their `import.reason.*` text), and on the done screen rows the server skipped (**Already submitted by someone else**). Already-owned rows and duplicate-in-file rows are not in it. Columns: the file's original header row in its order, plus **Reason** last; cells as in the file. Conventions of the want-list CSV: UTF-8 BOM, `csvCell` quoting, CRLF as there. Reasons and the Reason header are in the UI's current language. File name `rows-not-imported.csv`. On step 2 it reflects the current choices; on step 3 the confirmed result. "{n} rows were not imported" counts the CSV's data rows.
- **R13. Admin source filter.** The selection lives in the URL as `?source=import` or `?source=all`; Form is the default and has no parameter. Reload keeps it; an unknown value means Form. The list calls `GET /admin/coins?source=…`; the groups call `GET /admin/coins/import-groups`.
- **R14. Admin group approval.** The confirm names the group's `count` from `import-groups` as loaded. **Approve {n} coins** sends `POST /admin/coins/approve-group` with the exact country and denomination; while it runs both buttons are disabled. Success: the panel or dialog closes, a status line **Approved {n} coins.** (n from the response) shows above the groups for 5 seconds, and the groups and list are refetched (the group disappears). Failure: the panel or dialog stays open with `common.somethingWentWrong` as `role="alert"`. **Show** filters the already loaded list on the client to submissions with `submissionSource === 'import'` and exactly that country and denomination, whatever the source filter (with **All**, form submissions of the same country and denomination are hidden while a group is shown). The list heading's {n} is the number of items in that filtered list.
- **R15. Plurals.** Every count string has a `…One` and a `…Other` key, following the repo's `setCountOne` convention. Numbers use the locale's grouping (1,000 / 1.000).
- **R16. Rows for step 2.** {m} in step 1's bar and {count} in step 2's heading are the same number: rows with `status === 'unmatched'` that the user has neither picked a catalog coin for nor skipped on step 1. It updates at once when the user picks, skips or undoes on step 1. The summary tile **Not in the catalog** keeps the file's total and never changes.

## States

- **Loading the preview** ([phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-loading-phone)): after **Preview**, `import.previewing` (**Reading your file…**) as a `role="status"`, under it `Skeleton` blocks for the summary and seven rows (`aria-hidden`), and the bar with the text `import.previewing` (the row count isn't known before the response) and the primary disabled. Desktop the same, at page width.
- **Loading catalog values** (combobox opened before `GET /catalog/facets` returns): the listbox shows **Loading catalog values…**; **New in this import** and **Add "…"** still work. **Facets failed**: the listbox shows **Couldn't load catalog values. You can still type a new one.** and the add option.
- **Nothing unmatched** ([phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-none-phone)): two-step stepper, the line **No row is missing from the catalog, so there is nothing to add as your own coins.** under the summary, primary **Confirm import**.
- **All rows already owned** ([phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-owned-phone)): when nothing is matched-and-not-owned, nothing is unmatched, no ambiguous row is open and no grade would change. Invalid and duplicate-in-file rows don't prevent this state. A card (`role="status"`) **All {n} rows are already in your collection** ({n} = the Already owned count only, not the file's row count) / **Nothing to import.**; when the file also has invalid rows, a line **{k} rows can't be imported** with **Download rows not imported (CSV)** under it; the link **View your collection**, then the table. The bar reads **Nothing to import** with only **Import another file**. No stepper.
- **Year out of range** ([phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-year-phone)): R5. Desktop the same message under the row inside the inset table.
- **200 cap reached** ([phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-cap-phone)): R8. Desktop: same notice above the table, disabled checkboxes, **limit reached** in the Selected cell's place.
- **Confirm failed** ([phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-failed-phone)) and **1,000 pending cap** ([phone](https://claude.ai/artifact/E9oK3WfycQj97ZFGz1YuCk#artboard-C-pending-phone)): R9, R10. On desktop the alert sits in the bar left of the buttons, replacing the count until the next change.
- **Confirming**: R10.
- **Upload errors, mapping, rate limit, signed out**: unchanged (`RequireAuth`, today's messages).
- **One group / one row**: singular strings (R15); a group of one row has no **Show more rows**.
- **Group not ready**: R4 (drawn on every step 2 artboard: United Kingdom · Penny).
- **Done with nothing skipped**: no skipped sentence or list. **Done with nothing left out**: no not-imported card.
- **Admin**: Form filter as today (loading `ListSkeleton`, forbidden, error, empty). Import with no groups: the groups section is replaced by **No import submissions are waiting for review.**; the list below shows the existing empty message. Import groups loading: `ListSkeleton` in the section. Import groups error: `admin.errorLoading` in the section, list unaffected.
- **Dark theme**: every artboard's Theme tweak; no new tokens.
- **Longest Spanish strings** ("Siguiente: añadir tus propias monedas", the cap notice) fit the bar and the notice at 390px; the bar's primary wraps to two lines before it truncates.

## Accessibility

- **Stepper**: an `<ol aria-label="Import steps">` with `aria-current="step"` on the current item; step 1 is a link back only while the user is on step 2; on step 3 no step is a link (Design, Step 3). On a step change focus moves to that step's heading (`tabindex="-1"`).
- **Live count**: the bar's count is one `role="status"` (`aria-live="polite"`) element whose whole text changes ("47 of 200 selected as your coins · 60 matched coins from step 1"). Updates are debounced 500ms so a group click announces once, with the final number. The cap notice is a separate `role="status"` that appears at the cap.
- **Group checkbox**: a native `<input type="checkbox">` with `indeterminate` set from script for the mixed state (the canvas's `role="checkbox"` span is a drawing stand-in). Name: **Select {group}, {n} rows**. When disabled, `aria-describedby` points to the group's hint (R4) or **limit reached**. Space toggles.
- **Expand button**: a `<button>` with `aria-expanded`, `aria-controls` (the rows' container) and the name **Show rows of {group}** / **Hide rows of {group}**; Enter or Space toggles. The group table's rows are real table rows on desktop; the expanded rows are a nested table with its own header row.
- **Comboboxes**: the ARIA 1.2 combobox pattern (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-autocomplete="list"`, `aria-activedescendant`): ↑/↓ move, Enter picks, Escape closes and restores the previous value, Tab leaves keeping the typed text only if it was picked. Section labels are `role="presentation"` headings inside a `role="group"` with `aria-label`. Labels: visible **Country** / **Denomination** on phone and in the column header on desktop (each desktop field gets `aria-label` "Country, {group}").
- **Row inputs**: each has an `aria-label` with its line ("Year, line 41"); a failing year has `aria-invalid="true"` and `aria-describedby` to its message.
- **Tab order** in step 2: Every ready group → per group: checkbox, country, denomination, expand → when expanded its rows (checkbox, year, mint mark, variety) → Show more → the bar (Back, Confirm). The bar is last in DOM order and doesn't trap focus; the page has bottom padding equal to the bar's height so nothing hides under it.
- **Errors**: confirm errors are `role="alert"`; the admin confirm uses `ConfirmDialog` (focus to the dialog, Escape cancels, focus back to **Approve all**). The inline desktop panel is a `role="group"` labelled by its question; focus moves to **Cancel** when it opens and back to **Approve all** when it closes.
- **Admin source filter**: `role="radiogroup"` with `aria-label="Source"` and `role="radio"` buttons, arrow keys move between them.
- **Touch targets**: 44px for checkboxes (via the label cell), expand buttons, combobox inputs and bar buttons on phone.
- **Colour**: the not-ready hint is `danger` text plus wording, never colour alone; the New tag has text.

## Components

Reused:
- `apps/web/src/app/collection/import/page.tsx` (the flow; gains the step state), `components/collection-import/import-mapping-form.tsx`, `import-warnings.tsx`, `coin-search-picker.tsx`, `import-preview-table.tsx` (step 1, with the own-submission tag and the unmatched hint).
- `components/ui/grade-chip.tsx`, `ui/skeleton.tsx`, `ui/list-skeleton.tsx`, `ui/confirm-dialog.tsx`, `ui/list-toolbar.tsx` (the chip look for the admin source filter), the select-mode bar's `bar` / `on-bar` / `bar-line` styling.
- `components/admin/submission-review-item.tsx` (gains the **From import** tag), `lib/import-selection.ts` (`importErrorKey` gains the new code), the want-list CSV helpers (`csvCell`, BOM).

New:
- `ImportStepper` (two or three steps, R1).
- `ImportSelectionBar` (count, alert slot, buttons; used on steps 1 and 2).
- `UnmatchedGroups` (table at ≥768px, list below; groups, expand, show more) with `UnmatchedGroupRows` for an expanded group.
- `CatalogValueCombobox` (catalog values, new-in-this-import values, add option; used for country and for denomination).
- Pure functions in `apps/web/src/lib` with unit tests: grouping (R2), group readiness and prefill (R3–R4), year check (R5), selection with the cap (R6–R8), building `submissions` (R10), building the not-imported CSV (R12).
- `AdminSourceFilter`, `AdminImportGroups` (table / list, Show, Approve all with inline panel or dialog).
- The done screen's tiles, skipped list and not-imported card (today's result section, rewritten).

Unused after this change: the preview's top **Confirm import** button and its placement, the `skippedAtConfirm` state, and the keys `import.result.created` and `import.result.skipped` (replaced by the new done keys). Delete them and their tests.

## API

Exactly the spec's Phase 1 (decisions 4–7): preview rows carry `parsed` for unmatched rows and `coin.status` for matched rows; `ImportConfirmRequest.submissions`; `ImportConfirmResponse.submitted`, `ownedExisting`, `skipped`; 400 `IMPORT_TOO_MANY_PENDING`; `GET /admin/coins?source=`; `GET /admin/coins/import-groups`; `POST /admin/coins/approve-group`; `IMPORT_MAX_SUBMISSIONS` and `MAX_PENDING_PER_USER` in `packages/shared`. Nothing beyond the spec, unless open question 1 or 2 is answered yes.

## Copy

Import keys go in `locales/en/collection.ts` and `locales/es/collection.ts` (prefix `import.`); admin keys in `locales/en/catalog.ts` and `locales/es/catalog.ts` (prefix `admin.`). `{group}` is the raw "country · denomination" of the group; `{max}` is the constant's value, locale-formatted.

| Key | English | Spanish |
|---|---|---|
| `import.step.label` | Import steps | Pasos de la importación |
| `import.step.matches` | Check matches | Revisar coincidencias |
| `import.step.ownCoins` | Add your own coins | Añadir tus propias monedas |
| `import.step.done` | Done | Listo |
| `import.step.counter` | Step {n} of {total} | Paso {n} de {total} |
| `import.summary.unmatched` (changed) | Not in the catalog | No están en el catálogo |
| `import.status.unmatched` (changed) | Not in catalog | No está en el catálogo |
| `import.row.addInStep2` | Add it in step 2 | Añádela en el paso 2 |
| `import.flag.ownSubmission` | Your submission, waiting for review | Tu envío, pendiente de revisión |
| `import.bar.readyOne` | 1 coin ready to import | 1 moneda lista para importar |
| `import.bar.readyOther` | {count} coins ready to import | {count} monedas listas para importar |
| `import.bar.notInCatalogOne` | · 1 row not in the catalog | · 1 fila no está en el catálogo |
| `import.bar.notInCatalogOther` | · {count} rows not in the catalog | · {count} filas no están en el catálogo |
| `import.bar.nothing` | Nothing to import | No hay nada que importar |
| `import.next` | Next: add your own coins | Siguiente: añadir tus propias monedas |
| `import.back` | Back | Atrás |
| `import.confirming` | Importing… | Importando… |
| `import.own.titleOne` | 1 row isn't in the catalog | 1 fila no está en el catálogo |
| `import.own.titleOther` | {count} rows aren't in the catalog | {count} filas no están en el catálogo |
| `import.own.intro` | Add them as your own coins: owned at once, private to you until a reviewer adds them to the catalog. Set each group's country and denomination; open a group to change a row. | Añádelas como tus propias monedas: pasan a tu colección al momento y solo tú las ves hasta que un revisor las añada al catálogo. Indica el país y la denominación de cada grupo; abre un grupo para cambiar una fila. |
| `import.own.fromStep1One` | From step 1: 1 matched coin will be added. | Del paso 1: se añadirá 1 moneda coincidente. |
| `import.own.fromStep1Other` | From step 1: {count} matched coins will be added. | Del paso 1: se añadirán {count} monedas coincidentes. |
| `import.own.ownPendingOne` | 1 of them is your submission, waiting for review. | 1 es un envío tuyo, pendiente de revisión. |
| `import.own.ownPendingOther` | {count} of them are your submissions, waiting for review. | {count} son envíos tuyos, pendientes de revisión. |
| `import.own.columnGroup` | In your file | En tu archivo |
| `import.own.columnSelected` | Selected | Seleccionadas |
| `import.own.selectAllReady` | Every ready group | Todos los grupos listos |
| `import.own.groupCountOne` | 1 group | 1 grupo |
| `import.own.groupCountOther` | {count} groups | {count} grupos |
| `import.own.selectGroupOne` | Select {group}, 1 row | Seleccionar {group}, 1 fila |
| `import.own.selectGroupOther` | Select {group}, {count} rows | Seleccionar {group}, {count} filas |
| `import.own.groupSelected` | {selected} of {total} selected | {selected} de {total} seleccionadas |
| `import.own.showRows` | Show rows of {group} | Mostrar filas de {group} |
| `import.own.hideRows` | Hide rows of {group} | Ocultar filas de {group} |
| `import.own.showMoreRowsOne` | Show 1 more row | Mostrar 1 fila más |
| `import.own.showMoreRowsOther` | Show {count} more rows | Mostrar {count} filas más |
| `import.own.showMoreGroupsOne` | Show 1 more group | Mostrar 1 grupo más |
| `import.own.showMoreGroupsOther` | Show {count} more groups | Mostrar {count} grupos más |
| `import.own.needsCountry` | Choose a country | Elige un país |
| `import.own.needsDenomination` | Choose a denomination | Elige una denominación |
| `import.own.needsBoth` | Choose a country and denomination | Elige un país y una denominación |
| `import.own.rowsNeedFixOne` | 1 row needs a fix | 1 fila necesita una corrección |
| `import.own.rowsNeedFixOther` | {count} rows need a fix | {count} filas necesitan una corrección |
| `import.own.limitReached` | limit reached | límite alcanzado |
| `import.own.line` | Line {line} | Línea {line} |
| `import.own.selectRow` | Select line {line} | Seleccionar línea {line} |
| `import.own.yearLabel` | Year, line {line} | Año, línea {line} |
| `import.own.mintMarkLabel` | Mint mark, line {line} | Marca de ceca, línea {line} |
| `import.own.varietyLabel` | Variety, line {line} | Variedad, línea {line} |
| `import.own.mintPlaceholder` | Mint | Ceca |
| `import.own.countryLabel` | Country, {group} | País, {group} |
| `import.own.denominationLabel` | Denomination, {group} | Denominación, {group} |
| `import.own.yearRange` | Line {line}: year must be between 1000 and {max}. | Línea {line}: el año debe estar entre 1000 y {max}. |
| `import.own.yearRequired` | Line {line}: enter a year. | Línea {line}: escribe un año. |
| `import.combo.placeholder` | Choose or type… | Elige o escribe… |
| `import.combo.inCatalog` | In the catalog | En el catálogo |
| `import.combo.newInImport` | New in this import | Nuevos en esta importación |
| `import.combo.addCountry` | Add "{value}" as a new country | Añadir «{value}» como país nuevo |
| `import.combo.addDenomination` | Add "{value}" as a new denomination | Añadir «{value}» como denominación nueva |
| `import.combo.newTag` | New | Nuevo |
| `import.combo.loading` | Loading catalog values… | Cargando valores del catálogo… |
| `import.combo.error` | Couldn't load catalog values. You can still type a new one. | No se pudieron cargar los valores del catálogo. Aún puedes escribir uno nuevo. |
| `import.combo.noMatch` | No catalog value matches | Ningún valor del catálogo coincide |
| `import.count.desktop` | {count} of {max} selected as your coins | {count} de {max} seleccionadas como tus monedas |
| `import.count.desktopMatched` | · {count} matched coins from step 1 | · {count} monedas coincidentes del paso 1 |
| `import.count.phone` | {count} of {max} selected | {count} de {max} seleccionadas |
| `import.count.phoneMatched` | · plus {count} matched | · más {count} coincidentes |
| `import.count.atCap` | · the most for one import | · el máximo por importación |
| `import.cap.notice` | {max} selected, the most for one import. Confirm these, then import the same file again for the rest. Rows you add now will show as your submissions. | {max} seleccionadas, el máximo por importación. Confirma estas y vuelve a importar el mismo archivo para el resto. Las filas que añadas ahora aparecerán como envíos tuyos. |
| `import.error.tooManyPending` | You can have at most {max} coins waiting for review. Select fewer rows, or import again after some are reviewed. | Puedes tener como máximo {max} monedas pendientes de revisión. Selecciona menos filas o vuelve a importar cuando se hayan revisado algunas. |
| `import.error.nothingImported` | Nothing was imported. | No se importó nada. |
| `import.noneUnmatched` | No row is missing from the catalog, so there is nothing to add as your own coins. | Ninguna fila falta en el catálogo, así que no hay nada que añadir como tus propias monedas. |
| `import.allOwned.titleOne` | The only row is already in your collection | La única fila ya está en tu colección |
| `import.allOwned.titleOther` | All {count} rows are already in your collection | Las {count} filas ya están en tu colección |
| `import.allOwned.body` | Nothing to import. | No hay nada que importar. |
| `import.allOwned.invalidOne` | 1 row can't be imported | 1 fila no se puede importar |
| `import.allOwned.invalidOther` | {count} rows can't be imported | {count} filas no se pueden importar |
| `import.download.link` | Download rows not imported (CSV) | Descargar filas no importadas (CSV) |
| `import.download.button` | Download rows not imported | Descargar filas no importadas |
| `import.download.reasonHeader` | Reason | Motivo |
| `import.download.notSelected` | Not selected | No seleccionada |
| `import.download.alreadySubmitted` | Already submitted by someone else | Otra persona ya la envió |
| `import.result.imported` | Imported | Importadas |
| `import.result.importedHint` | Catalog coins added to your collection | Monedas del catálogo añadidas a tu colección |
| `import.result.submitted` | Added as your coins | Añadidas como tus monedas |
| `import.result.submittedHint` | Owned now, waiting for review | Ya en tu colección, pendientes de revisión |
| `import.result.alreadyOwnedHint` | Nothing changed | Sin cambios |
| `import.result.skippedOthers` | Skipped | Omitidas |
| `import.result.skippedOthersHint` | Already submitted by someone else | Otra persona ya las envió |
| `import.result.skippedTextOne` | 1 row was already submitted by someone else and is waiting for review. Once it is in the catalog, import the file again to add it. | Otra persona ya envió 1 fila y está pendiente de revisión. Cuando esté en el catálogo, vuelve a importar el archivo para añadirla. |
| `import.result.skippedTextOther` | {count} rows were already submitted by someone else and are waiting for review. Once they are in the catalog, import the file again to add them. | Otra persona ya envió {count} filas y están pendientes de revisión. Cuando estén en el catálogo, vuelve a importar el archivo para añadirlas. |
| `import.result.notImportedOne` | 1 row was not imported | 1 fila no se importó |
| `import.result.notImportedOther` | {count} rows were not imported | {count} filas no se importaron |
| `import.result.notImportedHint` | Not selected, invalid, ambiguous or skipped. The file has your original columns plus a Reason column. | No seleccionadas, no válidas, ambiguas u omitidas. El archivo tiene tus columnas originales más una columna Motivo. |
| `admin.source` | Source | Origen |
| `admin.sourceForm` | Form | Formulario |
| `admin.sourceImport` | Import | Importación |
| `admin.sourceAll` | All | Todos |
| `admin.importGroupsTitle` | Import groups | Grupos de importación |
| `admin.importGroupsIntro` | Pending import coins by country and denomination. Approve all adds every coin in the group to the public catalog; their owners keep them. | Monedas pendientes de importaciones, por país y denominación. Aprobar todo añade todas las monedas del grupo al catálogo público; sus dueños las conservan. |
| `admin.importGroupsColumnGroup` | Country · Denomination | País · Denominación |
| `admin.importGroupsColumnCount` | Pending coins | Monedas pendientes |
| `admin.importGroupsEmpty` | No import submissions are waiting for review. | No hay envíos de importaciones pendientes de revisión. |
| `admin.showGroup` | Show | Mostrar |
| `admin.showingBelow` | Showing below | Se muestran abajo |
| `admin.groupPendingOne` | {group} · 1 pending | {group} · 1 pendiente |
| `admin.groupPendingOther` | {group} · {count} pending | {group} · {count} pendientes |
| `admin.approveAll` | Approve all | Aprobar todo |
| `admin.approveGroupTitleOne` | Approve 1 coin? | ¿Aprobar 1 moneda? |
| `admin.approveGroupTitleOther` | Approve {count} coins? | ¿Aprobar {count} monedas? |
| `admin.approveGroupBody` | Every pending {group} coin from an import becomes public in the catalog. The collectors who own them keep them. | Todas las monedas pendientes de {group} que vienen de importaciones pasan a ser públicas en el catálogo. Los coleccionistas que las tienen las conservan. |
| `admin.approveGroupConfirmOne` | Approve 1 coin | Aprobar 1 moneda |
| `admin.approveGroupConfirmOther` | Approve {count} coins | Aprobar {count} monedas |
| `admin.approvedOne` | Approved 1 coin. | Se aprobó 1 moneda. |
| `admin.approvedOther` | Approved {count} coins. | Se aprobaron {count} monedas. |
| `admin.showMoreGroupsOne` | Show 1 more group | Mostrar 1 grupo más |
| `admin.showMoreGroupsOther` | Show {count} more groups | Mostrar {count} grupos más |
| `admin.fromImport` | From import | De importación |

- Reused unchanged: `import.field.country`, `import.field.denomination`, `import.field.year`, `import.field.mintMark`, `import.field.variety`, `import.summary.*` (except `unmatched`), `import.status.skipped` (also the CSV reason for rows the user skipped), `import.reason.*` (CSV reasons), `import.startOver`, `import.confirm`, `import.previewing`, `import.result.title`, `import.result.alreadyOwned`, `import.result.viewCollection`, `import.result.importAnother`, `nav.mySubmissions` (the done link), `common.cancel`, `common.somethingWentWrong`, `admin.errorLoading`, `admin.submissionsTitle`.
- `admin.fromImport` is also the "From import" tag on My submissions (spec 2.6).
- Removed: `import.result.created`, `import.result.skipped`. Update the dictionary test's expectations; keep its assertions.
- The canvas's desktop "approve all" inline question ("Approve all 118 pending Germany · 1 Mark coins? They become public in the catalog.") is replaced by `admin.approveGroupTitle…` + `admin.approveGroupBody`, the same strings as the phone dialog. The canvas's phone-only line on the done screen ("Your 44 coins are owned now…") is dropped. The canvas's loading bar text ("Checking 300 rows against the catalog") is replaced by `import.previewing`, since the row count isn't known yet.

## Out of scope

Everything in the spec's "Not doing": reading `.xlsx` or a Numista preset, copying names or catalogue data, matching other users' pending coins, the set editor's Add coins picker, merging pending coins, approval emails. Also: per-group approve for form submissions; editing a group's values in the admin; showing the user's pending total before confirm (open question 1); remembering step 2 choices across reloads.

## Handoff for `/run-dev`

Render review needs a seeded user with: approved US coins (Lincoln cents, State quarters), 4 own pending coins from an earlier import (Canada 1 Cent 1967, 1968, …), and a CSV fixture shaped like the canvas data (≈300 rows: 60 matched, 9 already owned, 3 ambiguous, 4 invalid, the rest unmatched in groups "Frankreich / 1 Franc" (12), "Deutschland / 1 Mark" (30), "United Kingdom / Penny" (8), "France / 10 Centimes" (5) and more). A second user owns a pending import coin with the key Germany · 1 Mark · 1950 · J, so that row is skipped. An admin user for `/admin/submissions`.

| Route | State | Look for |
|---|---|---|
| `/collection/import` | step 1, desktop and 390px | three-step stepper; "Not in the catalog 224"; own pending rows tagged "Your submission, waiting for review"; unmatched rows say "Add it in step 2"; bottom bar with "Next: add your own coins" |
| `/collection/import` | step 2, nothing selected | groups sorted by size, collapsed; United Kingdom · Penny shows "Choose a denomination" in danger with its checkbox disabled; bar "0 of 200 selected" |
| `/collection/import` | step 2, group fixed and selected | country combobox listing catalog values, "New in this import", "Add … as a new country"; group checkbox selects every row; count updates once |
| `/collection/import` | step 2, a year set to 2051 | danger border, message under the row, row deselected and disabled, group subline "1 row needs a fix" |
| `/collection/import` | step 2, 200 selected | notice, disabled unselected checkboxes, "limit reached", bar "200 of 200 selected · the most for one import" |
| `/collection/import` | confirm with the API returning 400 `IMPORT_TOO_MANY_PENDING` | alert in the bar, choices kept, My submissions link |
| `/collection/import` | step 3 | four tiles adding up (Imported = created + ownedExisting), skipped sentence and list, not-imported card with download |
| `/collection/import` | a file with no unmatched rows | two-step stepper, "Confirm import" on step 1 |
| `/admin/submissions` | default, then `?source=import`, desktop and 390px | Form selected by default; Import shows groups with counts, Show narrows the list, Approve all → inline panel (desktop) / dialog (phone) naming the count |
| any of the above | dark theme | tokens only; bar stays dark in both themes |

The Architect must not change: the step split (R1), grouping key (R2), "nothing selected" start (R6), what the count counts (R7), done-count formulas (R11), what the download contains (R12), and the admin default (Form).

## Open questions

1. Should the preview response carry the user's current pending count, so the web can show the 1,000 cap before confirm (and cap the selection at `min(200, 1,000 − pending)`)? Today the cap only shows as a confirm error (R9).
2. Decision 5 / spec 1.5 collapse duplicate natural keys inside one request ("first line wins"), but the confirm response doesn't report the collapsed lines. The done counts then add up to fewer than the rows selected, and those lines are in neither the counts nor the download. Should `skipped` also carry them (for example reason `duplicate_in_request`)?
3. `/admin/submissions` loads all pending coins at once today; **Show** filters on the client. If import submissions run into thousands, should `GET /admin/coins` take `country` and `denomination` too?
