# Copies, total paid and a private note for each owned coin (2026-12-12)

Implementation brief for three optional details on a coin the user owns: how many copies, what they paid in total, and a private note. The artboards in this folder are static drawings with sample data (prices and notes are invented). Their nav bars, coin discs and icons are approximations: keep the real `SiteNav`, `MobileTabBar`, `CoinPlate`, `CoinPair` and `CoinDisc`. Use the app's tokens; don't hard-code hexes.

**Status:** Chosen: Option B (Summary, then one form), 2026-12-12, with the details moved under the coin photo. Canvas: https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax. Other options were explored on the canvas; this brief covers only B.

This un-parks Step 9 of `docs/backlog_growth.md`, which was demoted because it doesn't change what is missing. It needs the PRD changes at the end of this brief first.

## Problem

Collectors keep what they paid and how many copies they have in a spreadsheet next to their checklist, because the app records only that a coin is owned and its grade. They maintain two lists and copy coins between them. This removes the second file. It must stay out of the way of the gap view: nothing here changes what is missing.

## Design

"Details" below means copies, total paid (with its currency) and the private note. The grade is edited in the same form but is not one of the "details" wherever a rule says "has details" (R2).

### Coin page (`/catalog/[coinId]`)

[Desktop](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-coin-desktop), [desktop editing](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-coin-desktop-edit), [phone](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-coin-phone), [phone sheet](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-coin-phone-sheet).

1. **Ownership panel (desktop) and sticky bar (phone).** They only say owned or not, with the existing Mark as owned / Remove from collection / Try again button. The grade picker leaves both. The phone bar is one line again.
2. **"Your coin" card (new).** Shown only when the user is signed in and owns the coin. Desktop (900px and wider): in the left column, 24px under the photo's caption, as wide as the photo. Phone: after the coin's heading block and before "In your sets". `card` background, `neutral-300` border, radius 7px, 20px padding (16px on phone). Top to bottom:
   - heading "Your coin" (Cormorant 26px) and the secondary button "Edit details" at the right;
   - Grade, Copies and Total paid, each a small label over its value: three columns on desktop; on phone Grade and Copies share a row and Total paid has its own;
   - Private note, in full, with its line breaks;
   - "Owned since Apr 18, 2026" in small text.
3. **Editing, desktop.** "Edit details" turns the card itself into a form, in place: Grade, Copies and Total paid in the left half, the note in the right half, then Save (primary) and Cancel.
4. **Editing, phone.** "Edit details" opens the existing bottom `Sheet`, titled "Your {title}", with the same fields in one column and a full-width Save in its pinned footer. The × closes it.
5. **Fields.** Grade: the existing select. Copies: a stepper (−, number input, +). Total paid: an amount input and a currency select beside it. Private note: a text area with "Only you can see this." and a character counter ("56 / 1,000") under it.

### Removing a coin that has details

[Coin page](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-remove-phone), [several coins on a set page](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-bulk-remove-phone).

A coin without details is removed in one tap, as today. A coin with details asks first, in the existing `ConfirmDialog` (danger), from every place that can remove it: the coin page panel and bar, the collection page card and row, the set page album card and list row, and Mark missing in select mode.

### Collection page (`/collection`)

[Rows, desktop](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-collection-desktop), [cards, phone](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-collection-phone), [Spares on](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-spares-phone).

1. **Totals line** under the existing subtitle: "13 copies · $1,639.50 and €95.00 paid". One line of text, no tiles.
2. **Cards:** a ×N badge in the bottom-left corner of the well, with a note mark (small document icon) after it.
3. **Rows:** the ×N badge and the note mark after the grade chip, beside the title.
4. The price and the note text are never shown on this page, only on the coin page.
5. **Spares filter:** a chip "Spares" with its count. Desktop: after the country chips, behind a thin divider. Phone: first in the scrolling chip row.

### Set page (`/sets/[id]`)

[Phone](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-set-phone). Owned album cards show the ×N badge in the same corner as on the collection page; owned list rows show it after the grade chip. No note mark and no price. Missing coins show nothing. The want lists (`/want-list`, `/sets/[id]/missing`, their print view and CSV), public sets and curated checklists don't change at all.

### CSV

[Import, desktop](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-import-desktop), [import, phone](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-import-phone).

- **Export** appends four columns after "Owned since": Quantity, Price paid, Currency, Notes.
- **Import** step 1 gets four more column selects (Copies, Total paid, Currency, Private note), a select "Prices with no currency are in", the values on each preview row, a "Details to set" number, a notice when coins the user already owns will change, and a list of cells it couldn't read.

## Rules

**Data**

- **R1. One row per coin.** Still one ownership row per user and coin, with four new fields: quantity (whole number, 1 to 9,999, default 1), total paid (optional, 0 to 99,999,999.99, at most 2 decimals), its currency, and note (optional plain text, at most 1,000 characters).
- **R2. "Has details"** means quantity above 1, or a price (0 counts as a price), or a note. A grade alone is not "has details".
- **R3. Owned is unchanged.** Owned means a row exists. Counts of coins, completion %, gaps, want lists and "Upgrade wanted" ignore quantity, price and note.
- **R4. Total paid** is the total for all copies, never per copy. Changing the number of copies never changes the price.
- **R5. Currency** belongs to each price: a price is always stored with a currency, and a coin without a price has none. The allowed codes are one shared list: USD, EUR, GBP, UAH, CAD, AUD, CHF, MXN, PLN, SEK, shown in that order as codes. There is no user setting and no conversion.
- **R6. Default currency** in the form, for a coin without a price: the currency of the last price saved in this browser (kept in `localStorage`); if there is none, the currency used by most of the user's priced coins (a tie goes to the one earlier in R5's list); if there are none, USD.
- **R7. Grade** stays one per coin: with several copies it is the best copy's. Its label is "Grade" at 1 copy and "Grade, best copy" at 2 or more. Total paid is "Total paid" at 1 copy and "Total paid, all copies" at 2 or more. In the form both labels follow the number currently typed.
- **R8. Note.** Plain text, never turned into links or markup. Line breaks are kept. Leading and trailing white space is trimmed on save, Windows line breaks become plain ones, and a note that is empty after trimming is stored as no note. The 1,000 limit counts characters after that clean-up, as JavaScript string length.
- **R9. No purchase date.** "Owned since" (`ownedAt`) stays the only date, and it can't be edited. `acquiredAt` from backlog 9.2 is dropped from this step.

**Editing and saving**

- **R10. One Save.** All four fields, grade included, are saved together by Save, in one `PATCH /collection/:coinId` that carries only the fields that changed. If nothing changed, Save closes the form without a request.
- **R11. Not optimistic.** The form stays open with its values until the API answers. On success it closes, every cached list that shows the coin updates at once, focus returns to "Edit details", and the page's live region says "Details saved for {title}." This replaces the optimistic grade save (ADR 2026-11-03).
- **R12. Stepper.** − is disabled at 1 and never removes the coin; + is disabled at 9,999. Typing is allowed; only digits are accepted.
- **R13. Amount input** accepts a comma or a point as the decimal mark in both languages. If both appear, the last one is the decimal mark. If only one kind appears: once, with 1 or 2 digits after it, it is the decimal mark; once with exactly 3 digits after it and a first group of 1 to 3 digits that isn't "0", or several times with 3-digit groups, it separates thousands ("1,450", "1.450" and "1.450.000" are whole numbers). Spaces are ignored. Anything else is an error. When the field loses focus a valid amount is rewritten in the page language's format with 2 decimals, so the user sees how it was read.
- **R14. Validation** runs when a field loses focus and again on Save; an error clears as soon as the value is valid. Save with errors sends nothing and moves focus to the first field with an error. A note over the limit is never cut: the counter turns `danger` and the error shows. Clearing the amount removes the price and its currency; changing only the currency select of a coin without an amount saves nothing.
- **R15. Discarding.** Cancel on desktop discards at once. On phone, closing the sheet (×, scrim, Escape) with unsaved changes asks "Discard your changes?"; without changes it just closes. Leaving the page discards silently. Crossing 900px while editing keeps the form open with its values, in the layout of the new width.
- **R16. While a save runs** the fields and buttons are disabled, and so are closing the sheet and the Remove button.
- **R17. Marking a coin owned** stays one tap and never opens the form. The card appears with its empty state.

**Showing values**

- **R18. Amounts** use `Intl.NumberFormat` with the page language and the coin's currency, always 2 decimals: "$1,450.00" in English, "1450,00 €" in Spanish. 0 shows as "$0.00". Inside the form the amount has no symbol. Copies use the page language's thousands separator.
- **R19. Missing values in the card.** With no details and no grade, the card shows its empty state. Otherwise Grade, Copies and Total paid are always shown, with "Not set" for a missing grade or price, and the note block is left out when there is no note.
- **R20. ×N badge** shows only when quantity is above 1 and the coin is owned: "×2", with the full number ("×9,999"). Its accessible name is "{n} copies". The note mark's accessible name is "Has a note".
- **R21. Totals line** covers the whole collection, whatever the filters say, and ignores coins removed on this page. Copies is the sum of quantities. Paid is one sum per currency, joined as a list in the page language ("$1,639.50 and €95.00"), ordered by the number of coins priced in that currency, then by R5's order. The line is hidden when no coin has details; the copies part is hidden when every coin has 1 copy; the paid part is hidden when no coin has a price.
- **R22. Spares** means quantity above 1. It combines with the other filters (a coin must match all). Its count is the number of coins that match every other filter and are spares; country counts also respect Spares when it is on. The chip is hidden when the collection has no spares, unless it is on. Clear turns it off. Like the other filters it is not kept on reload and is not in the URL. Export still exports everything.
  - Changed 2026-12-19 for opening the page only: Collection reads `country`, `yearFrom` and `yearTo` from its URL once when it opens. Filters set by hand still don't go in the URL. See R28 of [the stats page brief](2026-12-19_stats-page.md).
- **R23.** Search on the collection page doesn't look in notes.

**Removing and undo**

- **R24. Confirm** appears only when the coin has details (R2), before any request. Cancel changes nothing. For several coins there is one dialog for the whole action, when at least one selected owned coin has details, with the number of such coins. The number in the title ("Mark {n} coins as missing?") counts only the selected coins that are owned now; selected coins that are already missing are not counted. The dialog never shows the amounts or the note.
- **R25. Undo restores everything but the date.** Where an Undo exists today (the collection page, and Mark missing on the set page), it brings back the grade, copies, price, currency and note exactly as they were. "Owned since" starts again at the moment of Undo. On the collection page this covers both ways back: the toast's Undo, and tapping the toggle of the card or row that stays on screen as "Removed", for as long as it is there, also after the toast has gone. Today both lose the grade; that is fixed here. No new Undo is added to the coin page or to single toggles on the set page.
- **R26.** Undo of Mark missing re-owns all the coins first, then restores the values of those that had any. If a restore fails, the coin stays owned, is marked as failed, and its Retry repeats the restore.
- **R27.** Mark owned (one coin, a year, the whole set, a selection) never sets or changes details, and its Undo doesn't ask.

**Privacy**

- **R28.** Quantity, price, currency and note are returned only by `GET /collection`, `PATCH /collection/:coinId` and the removal responses (R25), always for the caller's own rows. `GET /sets/:id/gaps` gains only the caller's own `quantity` and a yes/no `hasDetails` per owned slot: never a price or a note. Public set pages and curated checklists ignore both.
- **R29.** None of it appears in server-rendered HTML, metadata, social images, JSON-LD, the sitemap, `llms.txt`, analytics events (no new events, no new properties), URLs, or API logs.

**CSV**

- **R30. Export.** The header becomes `Country,Denomination,Year,Mint mark,Variety,Grade,Series,Key date,Mintage,Owned since,Quantity,Price paid,Currency,Notes`, the same in every language. Quantity is always written (1 included). Price paid is the total for all copies, with a point and 2 decimals and no symbol or thousands mark ("1450.00"). Price and Currency are empty when there is no price. Notes keep their line breaks inside a quoted cell.
- **R31. Round trip.** The import reads the export with no manual mapping, and gives back the same quantity, price, currency and note. The `'` that the export puts before a cell starting with `=`, `+`, `-` or `@` is removed again from notes on import.
- **R32. Suggested headers** (ignoring case and accents): Copies: quantity, qty, copies, count, cantidad, ejemplares. Total paid: price paid, total paid, paid, cost, purchase price, precio pagado, total pagado, coste. Currency: currency, moneda de pago, divisa. Private note: notes, note, comments, notas, nota, comentarios. "Moneda" alone is not suggested, because it also means coin.
- **R33. Reading cells.** Copies: a whole number from 1 to 9,999. Total paid: R13's rules, with one currency symbol or code from R5 allowed before or after; "$" means USD. The price's currency is the Currency cell when it is filled in; only when that cell is blank or not mapped, the symbol or code in the price; and only when there is none, the "Prices with no currency are in" select (default R6). A Currency cell in a row without a valid price is ignored, with no warning. Note: R8; longer than 1,000 is not imported and not cut.
- **R34. Unreadable cells** never block a row: the coin is imported without that value, and the cell is listed under "Details not recognised" with its line, the reason and the text of the cell (a note that is too long shows only the reason). A price whose Currency cell is filled in but isn't in R5's list is not imported ("Currency not recognised"), even when the price itself has a symbol: "€50" with "euro" is skipped.
- **R35. Coins already owned:** a valid value in the file overwrites the stored one; a blank or unreadable cell never changes anything. Same rule as grades (ADR 2026-11-04). Price and currency are one value: they are read from the same row and overwritten together, and a currency alone never changes a stored price. The import never clears a value and never adds copies to the stored number.
- **R36. Notice and counts.** "Details to set" counts coins, new or already owned, for which the file changes at least one of copies, price (with its currency) or note. A value equal to the stored one doesn't count, and neither does 1 copy on a new coin. "Grades to set" follows the same rule from now on: a grade equal to the stored one no longer counts. The notice counts coins already owned whose copies, price, currency, note or grade differ from the file's valid values; it is hidden at 0. Rows of those coins carry "Will change". Both follow the user's row choices live. The comparison is made in the browser against the collection the app already loads (`GET /collection`); the import preview returns only the values read from the file, never stored ones. Until the collection has loaded, or if it can't be loaded, the notice and the "Will change" marks are left out, and "Details to set" counts every coin with a valid value other than 1 copy.
- **R37. The same coin on several rows:** for each of copies, price (with its currency, from that same row) and note, the first row in file order with a valid value wins, as for grades. Rows are not added up into copies.
- **R38. Own coins** (rows not in the catalog, step 2) carry copies, price and note too, on the user's ownership row. They are never stored on the coin, and a reviewer never sees them.
- **R39. Nothing new but details:** when every row is already owned, "Nothing to import" shows only if no grade and no detail would change (R36), so importing the app's own unchanged export shows it. Otherwise Confirm import works.
- **R40. File size.** Notes can push an export past today's limit, so the import accepts files up to 5 MB (still 2,000 rows), and the confirm request up to 5 MB.

## States

| State | Behaviour |
|---|---|
| Owned, nothing recorded ([artboard](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-empty-phone)) | The card has its heading, one line of help, "Add details" instead of "Edit details", and "Owned since". Desktop: the same. |
| Long note, price 0, 9,999 copies ([artboard](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-long-phone)) | The note shows in full with its line breaks and is never cut; long words wrap. |
| Validation errors, Spanish ([artboard](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-errors-es-phone)) | `danger` border on the field and the message under it. Desktop: the same, in the card. |
| Saving ([artboard](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-saving-phone)) | Save shows a spinner and "Saving…". After 3 seconds the existing "Waking the server" text appears above it. |
| Save failed ([artboard](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-failed-phone)) | The form stays open with the user's values, an alert above the button, and "Try again" in place of Save. Nothing changes elsewhere. |
| Saved | No separate state: the form closes, the card shows the new values, and the live region announces it. |
| Not owned, or signed out | No card. The panel, bar and log-in prompt are as today. |
| Coin page loading, error, not found | As today. The card appears once the collection has loaded; until then its place is empty. If the collection can't be loaded, there is no card. |
| Removing: request pending or failed | The existing pending and failed states of the panel, bar, card or row. A failed removal keeps the details. |
| Removed while the form is open (desktop) | The stored details decide whether to confirm; after a successful removal the card and form go away. |
| Collection: removed coin | Shows no ×N, grade or note mark. It stays in the list under Spares until the user leaves the page. |
| Collection: loading, error, empty, no results | As today, with no totals line before the data has loaded. Spares with no matches uses the existing "No coins match" panel. |
| One coin | "1 coin"; with 2 copies of it, the totals line reads "2 copies". |
| Many currencies | The totals line wraps. |
| Set page: select mode | ×N stays on the cards. |
| Import: no detail columns mapped | No "Details to set", no notice about details, no values on the rows. The currency select shows only when Total paid is mapped. |
| Dark ([coin page](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-dark-phone), [sheet](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-dark-sheet-phone), [collection](https://claude.ai/artifact/WsFLSqSZeHMzi3S636EJax#artboard-B-state-dark-collection-phone)) | Tokens only, no new colours. The ×N badge uses the key-date badge's colours (`accent-800` on `accent-100` text). |
| Spanish | "Total pagado, todos los ejemplares" wraps to two lines where needed; nothing is cut at 375px. |

**Accessibility.** Every field has a visible label. Errors are tied to their fields (`aria-invalid`, `aria-describedby`) and announced. The stepper buttons are named "One copy fewer" and "One copy more"; the number is a text input with a numeric keypad, the amount has a decimal keypad. The card is a region named "Your coin". Opening the form on desktop moves focus to Grade; on phone the sheet handles focus as it does today. Every target is at least 44px.

## Components

Reused: `components/ui/sheet.tsx` (bottom side), `ui/confirm-dialog.tsx` (danger), `ui/undo-toast.tsx`, `ui/grade-chip.tsx`, `ui/server-waking-notice.tsx` with `useSlowLoading`, `CHIP_CLASSNAME`, `lib/ownership-cache.ts` helpers.

Changed:
- `components/catalog/coin-ownership-panel.tsx`: loses the grade picker and its props.
- `components/catalog/coin-grade-picker.tsx`: becomes a plain form field (no save state of its own, label from R7).
- `components/catalog/coin-detail-view.tsx`: places the card; reading order is photo, heading, ownership, card, sets, specifications.
- `components/ui/coin-card.tsx`, `components/collection/collection-subgroup.tsx`, `components/sets/set-coin-list.tsx`: ×N, and the note mark on the collection page.
- `components/collection/collection-filter-bar.tsx`, `lib/collection-view.ts`, `app/collection/page.tsx`: Spares, totals line, confirm, Undo.
- `app/sets/[id]/page.tsx`: confirm, and Undo that restores.
- `components/collection-import/*`, `lib/import-selection.ts`, `app/collection/import/page.tsx`; in the API `collection-import/*`; `buildCollectionCsv` in `packages/shared`.

New: the "Your coin" card, its form (one body used in the card and in the sheet), the ×N badge, the note mark, an amount parser and formatter shared by the form and the import, and a save hook for the details (ADR 2026-11-03: a new kind of write gets its own hook).

Unused after this: `useSetGrade`, its optimistic step and their tests; `grade.saveFailed`, `coinDetail.liveGradeSaved`, `coinDetail.liveGradeFailed`. Delete them.

## API

- **Migration:** additive columns on `Ownership`: quantity (not null, default 1), price (decimal 12,2, nullable), currency (nullable), note (nullable).
- **`PATCH /collection/:coinId`** accepts `quantity`, `pricePaid`, `currency` and `note` next to `grade`. An absent key keeps the stored value; `null` clears price (and with it currency), note and grade; `quantity: null` is a 400. A price without a currency is a 400, unless the row already has one. A currency without a price, stored or sent, is a 400. All are ignored with `owned: false`. Prices travel as strings with 2 decimals ("1450.00"), never as floating-point numbers.
- **Removal responses:** `PATCH /collection/:coinId` and `PATCH /collection` with `owned: false` also return the deleted values (grade, quantity, price, currency, note) of each removed coin, for Undo. Restoring uses the single-coin `PATCH`; the bulk endpoint still never writes details.
- **`GET /collection`** returns the new fields. **`GET /sets/:id/gaps`**: R28.
- **Import:** the preview returns each row's read values and the new warnings; confirm accepts them per coin and per submission, next to `grades`. Import confirm is therefore a second writer of these fields, as it already is for grades. That is the one change to the task's "only `PATCH` writes them"; no toggle or bulk action does. The API must keep accepting requests from a web version without the new fields.

## Copy

New keys. `coinDetail.*` in `catalog.ts`, `collection.*` and `import.*` in `collection.ts`, `ui.*` in `common.ts`, for both languages.

| Key | English | Spanish |
|---|---|---|
| `coinDetail.detailsTitle` | Your coin | Tu moneda |
| `coinDetail.detailsSheetTitle` | Your {title} | Tu {title} |
| `coinDetail.detailsEdit` | Edit details | Editar detalles |
| `coinDetail.detailsAdd` | Add details | Añadir detalles |
| `coinDetail.detailsEmpty` | Keep the grade, how many copies you have, what you paid and a private note here. | Guarda aquí la conservación, cuántos ejemplares tienes, lo que pagaste y una nota privada. |
| `coinDetail.ownedSince` | Owned since {date} | La tienes desde el {date} |
| `coinDetail.gradeBestCopy` | Grade, best copy | Conservación, mejor ejemplar |
| `coinDetail.copies` | Copies | Ejemplares |
| `coinDetail.copiesFewer` | One copy fewer | Un ejemplar menos |
| `coinDetail.copiesMore` | One copy more | Un ejemplar más |
| `coinDetail.totalPaid` | Total paid | Total pagado |
| `coinDetail.totalPaidAll` | Total paid, all copies | Total pagado, todos los ejemplares |
| `coinDetail.currency` | Currency | Divisa |
| `coinDetail.note` | Private note | Nota privada |
| `coinDetail.notePrivate` | Only you can see this. | Solo tú puedes verla. |
| `coinDetail.noteCounter` | {n} / {max} | {n} / {max} |
| `coinDetail.valueNotSet` | Not set | Sin indicar |
| `coinDetail.detailsSave` | Save | Guardar |
| `coinDetail.errorCopies` | Enter a number from 1 to 9,999. | Escribe un número del 1 al 9999. |
| `coinDetail.errorPrice` | Enter an amount with at most 2 decimals, for example 1,450.00. | Escribe un importe con 2 decimales como máximo, por ejemplo 1450,00. |
| `coinDetail.errorPriceMax` | Enter an amount under 100,000,000. | Escribe un importe menor que 100.000.000. |
| `coinDetail.errorNote` | The note is too long. Shorten it to 1,000 characters. | La nota es demasiado larga. Acórtala a 1000 caracteres. |
| `coinDetail.detailsFailed` | Couldn’t save. Your changes are still here. Check your connection and try again. | No se pudo guardar. Tus cambios siguen aquí. Revisa tu conexión e inténtalo de nuevo. |
| `coinDetail.discardTitle` | Discard your changes? | ¿Descartar los cambios? |
| `coinDetail.discardConfirm` | Discard | Descartar |
| `coinDetail.discardKeep` | Keep editing | Seguir editando |
| `coinDetail.liveDetailsSaved` | Details saved for {title}. | Detalles guardados para {title}. |
| `ui.removeDetails.title` | Remove {title}? | ¿Quitar {title}? |
| `ui.removeDetails.body` | The copies, price and note you saved for this coin are deleted too. | También se borran los ejemplares, el precio y la nota que guardaste para esta moneda. |
| `ui.removeDetails.confirm` | Remove | Quitar |
| `ui.removeDetails.bulkTitle` | Mark {n} coins as missing? | ¿Marcar {n} monedas como faltantes? |
| `ui.removeDetails.bulkTitleOne` | Mark 1 coin as missing? | ¿Marcar 1 moneda como faltante? |
| `ui.removeDetails.bulkBody` | Coins with saved copies, a price or a note: {n}. Those details are deleted too. | Monedas con ejemplares, precio o nota guardados: {n}. Esos detalles también se borran. |
| `ui.removeDetails.bulkConfirm` | Mark missing | Marcar faltantes |
| `ui.coin.copies` | {n} copies | {n} ejemplares |
| `ui.coin.hasNote` | Has a note | Tiene una nota |
| `collection.spares` | Spares | Repetidas |
| `collection.totalsCopies` | {n} copies | {n} ejemplares |
| `collection.totalsPaid` | {amounts} paid | {amounts} pagados |
| `import.field.copies` | Copies (optional) | Ejemplares (opcional) |
| `import.field.totalPaid` | Total paid (optional) | Total pagado (opcional) |
| `import.field.currency` | Currency (optional) | Divisa (opcional) |
| `import.field.note` | Private note (optional) | Nota privada (opcional) |
| `import.defaultCurrency` | Prices with no currency are in | Los precios sin divisa están en |
| `import.summary.details` | Details to set | Detalles a guardar |
| `import.willChangeOne` | 1 coin you already own will change: its details are replaced by the ones in the file. Blank cells change nothing. | 1 moneda que ya tienes cambiará: sus detalles se sustituyen por los del archivo. Las celdas vacías no cambian nada. |
| `import.willChangeOther` | {count} coins you already own will change: their details are replaced by the ones in the file. Blank cells change nothing. | {count} monedas que ya tienes cambiarán: sus detalles se sustituyen por los del archivo. Las celdas vacías no cambian nada. |
| `import.flag.willChange` | Will change | Cambiará |
| `import.detailWarnings.title` | Details not recognised | Detalles no reconocidos |
| `import.detailWarnings.intro` | These coins are imported without the value shown. | Estas monedas se importan sin el valor indicado. |
| `import.warning.copies_not_recognised` | Copies not recognised | Ejemplares no reconocidos |
| `import.warning.price_not_recognised` | Price not recognised | Precio no reconocido |
| `import.warning.currency_not_recognised` | Currency not recognised | Divisa no reconocida |
| `import.warning.note_too_long` | Note longer than 1,000 characters | Nota de más de 1000 caracteres |
| `import.result.updatedHint` | {count} updated from the file | {count} actualizadas con el archivo |

Changed strings:

| Key | English | Spanish |
|---|---|---|
| `import.limitsHint` | CSV only, up to 5 MB and 2,000 rows. | Solo CSV, hasta 5 MB y 2.000 filas. |
| `import.error.fileTooLarge` | The file is larger than 5 MB. | El archivo supera 5 MB. |
| `privacy.storedBody` (its last part) | … the coins you mark as owned with their grades, and the copies, prices and private notes you save for them. Nothing else. | … las monedas que marcas como tuyas con su grado, y los ejemplares, precios y notas privadas que guardas para ellas. Nada más. |

`import.result.updatedHint` replaces "Nothing changed" under "Already owned" on the Done step when at least one owned coin changed. Reused: `grade.label`, `grade.notSet`, `common.cancel`, `common.close`, `common.serverWaking`, `coinDetail.saving`, `coinDetail.tryAgain`.

## Out of scope

- Separate records per copy, a price or grade per copy, a purchase date, sellers, storage places, photos.
- Market values, currency conversion, profit and loss, charts of spending.
  - Since 2026-12-19, charts of spending are covered by [the stats page brief](2026-12-19_stats-page.md). The rest of this line is still out of scope.
- Prices or notes on the collection page, a table view, sorting by price or copies, searching notes.
- Any sharing of spares (trade lists, matching).
- Undo on the coin page, and restoring "Owned since".
- Clearing values or adding copies through the import.

## Handoff for `/run-dev`

The render review needs an account with: an owned coin with a grade, 2 copies, a price in USD and a note; one with a price in EUR; one with 5 copies and no price; one owned with nothing recorded; a set holding owned and missing coins.

| Route | State | Look for |
|---|---|---|
| `/catalog/[coinId]` | owned with details, desktop and 375px | card under the photo on desktop, after the heading on phone; panel and bar without a grade picker; bar on one line |
| `/catalog/[coinId]` | owned with nothing recorded | empty card with "Add details" |
| `/catalog/[coinId]` | editing, desktop | form in the card, labels "Grade, best copy" and "Total paid, all copies" at 2 copies |
| `/catalog/[coinId]` | editing, 375px | bottom sheet, Save always in view, − disabled at 1 |
| `/catalog/[coinId]` | Spanish, "0" copies and "1.450,005" | both errors, nothing cut |
| `/catalog/[coinId]` | Remove, with details | confirm dialog; without details no dialog |
| `/catalog/[coinId]` | not owned; signed out | no card |
| `/collection` | cards and rows, desktop and 375px | totals line with two currencies, ×N, note mark, no prices or note text on coins |
| `/collection` | Spares on | only coins with 2 or more copies, counts updated |
| `/collection` | remove with details, confirm, Undo | grade, ×N and note mark come back |
| `/sets/[id]` | album and list | ×N on owned coins only |
| `/sets/[id]` | select mode, Mark missing with details | one dialog with the count |
| `/sets/public/[id]`, `/sets/canonical/[id]`, `/want-list` | signed in | unchanged |
| `/collection/import` | the app's own export | all columns mapped without help; unchanged: "Nothing to import"; after editing a price in the file: one coin with "Will change" |
| all of the above | dark | tokens only |

The Architect must not decide differently on: one ownership row (R1); the total for all copies (R4); a currency per price and no conversion (R5); one Save for all four fields, not optimistic (R10, R11); what asks before removing (R2, R24); Undo restoring the values (R25); what the gaps response may carry (R28); the export header (R30); overwrite, never clear (R35).

ADRs this changes: 2026-11-02 (grade edits) and 2026-11-03 (the grade's optimistic hook goes away), 2026-11-11 (four export columns), 2026-12-11 (the confirm payload).

## PRD changes needed

Done 2026-12-12 in the docs below, where the parts not built yet are marked "Planned" or "not built yet". The implementation run only updates those marks.

- **`docs/prd_v2.md`, Non-Goals:**
  - "No per-coin notes (purchase price, provenance) in v1": replace with: "Each owned coin can carry one private note and one total price paid with its currency. No purchase date, seller, provenance fields or market values."
  - "No duplicate tracking (owning multiple of the same coin)": replace with: "Copies are a number on the owned coin. No separate records, grades or prices per copy, and no trading of spares."
  - The grading line: "and no duplicates" becomes "and no grade per copy; with several copies the grade is the best copy's".
- **`docs/prd_v2.md`, "Explicitly deferred":** remove "notes" and "duplicates" from the list. ("grading" there is already out of date.)
- **`docs/prd_v2.md`, Requirements:** add one: copies, total paid and note are optional, private to the owner, and never change what counts as owned or missing.
- **`docs/system-design_v2.md` §7 "Ownership model":** it says duplicates need a redesign with an `ownership_id`. Replace with: quantity, price, currency and note were added as columns on the existing `(user_id, coin_id)` row, because a count doesn't need a row per copy. Only per-copy records or per-set grades would need the redesign.
- **`docs/system-design_v2.md` §3 and §4.1:** the `PATCH /collection/:coinId`, `PATCH /collection` and `GET /sets/:id/gaps` contracts, and the new columns. **§4.7:** "Nothing else from the uploaded file (titles, catalogue numbers, prices, images) reaches the database" must now except the user's own copies, price and note, which go on their ownership row and never on the coin. **§6 grade row:** "only needed for duplicates (still out of scope)" becomes "only needed for per-copy records".
- **`docs/backlog_growth.md` Step 9:** no longer parked; drop `acquiredAt` from 9.2. **`docs/competitor-analysis.md`:** note that Step 9 was taken up and why (it removes the second file; it doesn't change the gap view).
