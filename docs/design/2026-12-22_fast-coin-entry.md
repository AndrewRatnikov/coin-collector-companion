# Quick add: put coins in your collection in a few taps (2026-12-22)

Design brief for adding one coin, or a whole roll, from anywhere in the app. **Design only: nothing here is approved for implementation yet.** The artboards are static drawings with sample ownership numbers; coins, years and mint marks are from the real catalog. Nav bars, coin discs and icons are approximations: keep the real ones. Use the app's tokens, not hexes. Where an artboard and this text differ, this text wins.

**Status:** Chosen: Option A (Add sheet, saves on tap), 2026-12-22. Canvas: https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH. Other options were explored on the canvas; this brief covers only A.

Clickable prototype: `prototype.html` in this brief's folder. Short write-up for review: `README.md` in the same folder.

## Problem

Slow coin entry is the most common complaint in reviews of coin collecting apps. Here, adding one 1921-D Morgan dollar from My sets takes 5 taps, 6 typed characters and a jump to page 5 of the catalog, because search matches names only, not years or mint marks. There is no way to enter how many of each date came out of a roll, except by importing a CSV file.

## Design

### The entry point

- Phone: a round "+" button, bottom right, above the tab bar. Desktop: a primary "Quick add" button in the top bar, left of the account menu.
- It opens a sheet titled "Quick add": from the bottom on a phone, from the right on desktop. The page underneath stays where it was.
- The sheet has two tabs: "One coin" and "A roll or pile". It always opens on "One coin", with the search field focused.

### One coin

- **Before typing** ([phone](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-recent-phone), [desktop](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-recent-desktop)): recent coin types, then recent sets.
- **Results** ([phone](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-phone), [desktop](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-Main), ["morgan 1921"](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-morgan-phone)): each row has the coin disc, year and mint mark, name, and one button. "1921 D" shows the 1921-D Morgan dollar as "Best match", then other 1921 coins.
- **Added** ([phone](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-added-phone), [desktop](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-added-desktop)): "Add" saves at once. The row shows "✓ Added" with "Add details" and "Undo". The sheet stays open for the next coin, and the footer counts what was added.
- **Optional details** ([phone](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-details-phone), [desktop](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-details-desktop)): the existing details form inside the sheet. The coin is already saved, and leaving without saving the form keeps it.
- **A recent set** ([phone](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-setmissing-phone), [desktop](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-setmissing-desktop)): lists that set's missing coins, each with "Add".

### A roll or pile

- **Pick a coin type** ([phone](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-rollpick-phone), [desktop](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-rollpick-desktop)).
- **Enter quantities** ([phone](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-roll-phone), [desktop](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-roll-desktop)): a grid with a row per year and a column per mint mark. Each tap on a cell adds one coin. The bar under the grid shows the last cell tapped, with − and + and a number you can type. One button saves everything: "Save 31 coins".
- **Coins that differ by design** ([phone](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-rollquarters-phone), [desktop](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-rollquarters-desktop)), such as state quarters: the same grid with a row per design.
- **Saved** ([phone](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-rollsaved-phone), [desktop](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-rollsaved-desktop)): how many coins and dates, how many are new to you, "Undo", "Add another roll" and "Done".

### Tap to own on your set page

- The check on a card marks the coin owned in one tap, as today. New: a toast, "1922 No D owned", with "Add details" and "Undo" ([phone](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-settap-phone), [desktop](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-settap-desktop)).
- Long press on a card marks it owned if it was missing, and opens its details ([phone](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-sethold-phone), [desktop](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-sethold-desktop)). Tapping the rest of the card still opens the coin page.

## Rules

### Entry point

- **R1. Signed-in only.** Signed out, neither the "+" nor "Quick add" is shown.
- **R2. Where.** On every page that shows the site nav. On phones the "+" sits above the tab bar, and above the coin page's sticky bar where there is one. It is hidden while a sheet or dialog is open and while the set page's selection bar is showing. An undo toast sits above it, never over it. Pages leave enough space at the bottom to scroll their last row clear of it.
- **R3. Name.** It is called "Quick add", never "Add coins": set pages already have "Add coins", which adds coins to a set's list without marking them owned. That button stays as it is.
- **R4. Closing.** Done, ×, Escape and tapping outside all close the sheet. The next opening starts fresh: "One coin", empty search, counter at zero. A page underneath that shows ownership is up to date after closing. Reloading the page closes the sheet.

### Search

- **R5. Reading the text.** Case and accents are ignored and word order doesn't matter. The text is split on spaces.
  - A four-digit number is a year.
  - P, D, S, O, CC and W on their own are mint marks. They are also recognised joined to a year: "1921-D", "1921D".
  - Everything else is a word, and must match the start of a word in the coin's name, denomination, variety or country.
  - It covers approved catalog coins and the user's own submissions that are waiting for review. Those show "Pending review" in place of the country and denomination line, and can be added like any other coin. Other people's pending coins, and rejected ones, are never shown.
- **R6. All parts must match.** If the text has two years, or two mint marks, nothing matches.
- **R7. P** also finds coins with no mint mark, since Philadelphia coins often carry none. Results show what is struck on the coin.
- **R8. One match** is shown under "Best match". If a year was typed, up to 20 other coins of that year follow under "More from {year}". Two or more matches are shown as one list headed "{n} coins", with no best match. The list shows 20 at most, followed by "Showing 20 of {n}. Add a year to narrow it down."
- **R9. No match** shows the message and a link to the existing form for adding a coin to the catalog. If exactly one year was typed, other coins from that year follow, up to 20. With two years typed, only the message and the link are shown.
- **R10. Order.** Coins of your recent types first, in the order of R17; then by coin type name, year, mint mark (none, P, D, S, O, CC, W, then others A to Z) and variety.
- **R11. Timing.** Search starts 250 ms after the last keystroke. An older response never replaces a newer one.

### Adding one coin

- **R12. Add** saves one copy with no grade, price or note. It never opens a form.
- **R13. Already owned** coins show "✓ Owned" and "+1". "+1" adds one copy and changes nothing else. It is disabled at 9,999 copies.
- **R14. After adding,** the row keeps "✓ Added", "Add details" and "Undo" until the search text changes or the sheet closes. The search text is selected, so typing replaces it.
- **R15. Undo** takes back what the tap added.
  - The coin wasn't owned before: it is no longer owned. If a grade, more copies, a price or a note were saved for it since, Undo first asks "Remove {coin}?" and then removes the coin with those details. A grade alone is enough to ask.
  - The coin was owned before ("+1"): one copy is taken back, never going below 1, and saved details stay. It doesn't ask.
  - The footer counts taps on "Add" and "+1" since the sheet opened, minus undone ones. Copies entered in the details form are not counted.
- **R16. A failed save** turns the row red with "Retry". Other rows still work, and the failed coin isn't counted.

### Recent and suggested

- **R17. Recent coin types:** the last 3 types in which the user marked a coin owned, newest first, from the existing "owned since" date. "88 of 142 owned" counts different coins, not copies. Tapping one puts its name in the search field, ready for a year.
- **R18. Recent sets:** the last 2 of the user's own sets opened on this device, newest first, leaving out complete, empty and deleted sets. This is kept in the browser, per account, and cleared on sign-out.
- **R19. Nothing recent:** a group with nothing in it is left out. With neither, the sheet shows a hint and "Popular coin types", a fixed list: Lincoln Wheat Cent, 50 State Quarters, Morgan Dollar, Jefferson Nickel.
- **R20. A set's missing coins** are in the set's own order. An added coin stays in the list as "✓ Added" until the user leaves the list, and the number missing goes down.

### A roll or pile

- **R21. A coin type** is all approved catalog coins with the same country, denomination and name. Pending coins are never in the grid.
- **R22. Rows.** If every coin of the type has a variety, rows are designs, with the year underneath, sorted by year and then by variety A to Z. The catalog doesn't store release order. Otherwise rows are years, oldest first, and a variety gets its own row under its year ("1943, Steel").
- **R23. Columns** are the mint marks found in that type, in the order of R10, with "No mark" first. A combination that isn't in the catalog shows "–" and can't be tapped.
- **R24. Numbers add up.** "+3" is what this save adds and "have 1" is what is already owned. Saving never replaces or lowers what the user has, and keeps grade, price and note. A cell stops where owned plus added reaches 9,999.
- **R25. Correcting.** Tapping only adds. − and typing in the bar lower the number, and 0 clears the cell.
- **R26. Save** is off at zero. Everything is saved or nothing is. While saving, the button says "Saving…" and nothing in the sheet can be changed or closed. Pressing "Try again" after a lost connection never adds the coins twice.
- **R27. Leaving with unsaved numbers** (close, back, change coin type, or switching to "One coin" where the tabs are shown) asks "Discard 31 coins?". Nothing is kept as a draft.
- **R28. Undo after saving** takes back exactly the added copies and returns to the grid with the numbers still filled in. It is available until this screen is left.
- **R29. "New to you"** counts coins that weren't owned before this save. "Dates" (or "designs") counts cells above zero.
- **R30. Go to year** scrolls to the first row of the chosen year. It changes nothing else.

### Set page

- **R31. Own sets only.** Checklists and other people's public sets don't change.
- **R32. The toast** appears after marking and after unmarking one coin, for 8 seconds, one at a time, like the existing undo toast. "Add details" is shown only after marking.
- **R33. Undo restores.** Undo after unmarking brings back grade, copies, price, currency and note; "owned since" starts again. This extends R25 of `2026-12-12_price-quantity-note.md`, which today covers only the collection page and Mark missing.
- **R34. Coins with saved details** still ask before being unmarked, as today. Everything else has no dialog.
- **R35. Long press** is 500 ms without moving, on touch only, and never also triggers a tap. If it marked the coin and the form is closed without saving, the toast from R32 appears then. If details were saved, there is no toast. It is a shortcut: the toast and the coin page reach the same form.

## States

| State | Phone and desktop |
|---|---|
| Nothing recent | [Hint and popular types](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-first-phone) |
| Searching | [Row skeletons](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-loading-phone); after 3 seconds, the existing "Waking the server" line |
| No results | [Message, link, other coins from that year](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-noresults-phone) |
| Saving one coin | The row shows "✓ Added" at once and goes back if saving fails |
| Saving one coin failed | [Red row with "Retry"](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-failed-phone) |
| Search, recents or grid failed to load | One line, "Couldn't load this.", and "Try again" in place of the content. Not drawn |
| Undo after details were saved | The existing "Remove {coin}?" dialog, with the text of `quickAdd.undoBody`. Not drawn |
| One of your pending coins in results | A normal row with "Pending review" (R5). Not drawn |
| Roll loading | [Grid skeleton](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-rollloading-phone) |
| Roll, nothing entered | [Zeros, Save off](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-rollempty-phone) |
| Roll saving failed | [Message above "Try again", numbers kept](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-rollfailed-phone) |
| Roll closed unsaved | [Discard question](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-rolldiscard-phone) |
| Set with nothing missing | "Nothing missing. This set is complete." Not drawn |
| Dark | [One coin](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-dark-phone), [roll](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-darkroll-phone): tokens only |
| Spanish | [One coin](https://claude.ai/artifact/MHfNbzcUDf2Rp9MQKsEwtH#artboard-A-es-phone) |

## Components

- **Reused** (`apps/web/src/components/`): `ui/sheet`, `ui/undo-toast` (gains an optional second action), `ui/confirm-dialog`, `ui/remove-details-dialog`, `ui/coin-disc`, `ui/coin-card`, `ui/status-toggle`, `ui/list-skeleton`, `ui/server-waking-notice`, `catalog/coin-details-form`, `layout/site-nav`, `layout/mobile-tab-bar`.
- **New:** the quick add sheet, its result row, the coin type list and the roll grid.
- **Unused after this:** none.

## API

All new, all for the signed-in user. No database change is expected, except possibly for the last point.

- **Catalog search** that reads year, mint mark and words together (R5 to R10). Today's `name` parameter stays as it is.
- **Coin types:** the list with owned and total counts, the user's recent ones, and all coins of one type with the user's copies, not paged.
- **Add copies:** a list of coins with quantities, added to what is owned, all or nothing, for up to 1,000 different coins, however many copies of each. Today's `PATCH /collection` only marks owned or missing.
- **Take copies back,** for Undo.
- **Safe retry:** repeating the same save must not add twice (R26). How to do that is the Architect's choice, and it may need stored state.

## Copy

New dictionary area `quickAdd`. Existing strings are reused for: Undo, Try again, Retry, Keep editing, Discard, Close, Add details, Cancel, the details form, "Pending review" (`coinDetail.pendingBadge`), "Remove {title}?" and its "Remove" button (`ui.removeDetails`), "Waking the server…" and "Add this coin to the catalog".

| Key | English | Spanish |
|---|---|---|
| `quickAdd.title` | Quick add | Añadir rápido |
| `quickAdd.tabOne` | One coin | Una moneda |
| `quickAdd.tabRoll` | A roll or pile | Un rollo o montón |
| `quickAdd.searchLabel` | Find a coin | Buscar una moneda |
| `quickAdd.searchPlaceholder` | Try 1921 D or morgan 1921 | Prueba 1921 D o morgan 1921 |
| `quickAdd.typeLabel` | Find a coin type | Buscar un tipo de moneda |
| `quickAdd.typePlaceholder` | Coin type, e.g. Lincoln | Tipo de moneda, p. ej. Lincoln |
| `quickAdd.recentTypes` | Recent coin types | Tipos de moneda recientes |
| `quickAdd.recentSets` | Recent sets | Colecciones recientes |
| `quickAdd.popularTypes` | Popular coin types | Tipos de moneda populares |
| `quickAdd.allTypes` | All coin types | Todos los tipos de moneda |
| `quickAdd.hintTitle` | Type what is on the coin | Escribe lo que pone en la moneda |
| `quickAdd.hintBody` | A year, a mint mark or a name, in any order. | Un año, una ceca o un nombre, en cualquier orden. |
| `quickAdd.ownedOf` | {owned} of {total} owned | {owned} de {total} en posesión |
| `quickAdd.missingOne` / `missing` | 1 missing / {n} missing | Falta 1 / Faltan {n} |
| `quickAdd.missingHint` | Add the ones you have. | Añade las que tengas. |
| `quickAdd.nothingMissing` | Nothing missing. This set is complete. | No falta nada. Esta colección está completa. |
| `quickAdd.bestMatch` | Best match | Mejor resultado |
| `quickAdd.moreFrom` | More from {year} | Más de {year} |
| `quickAdd.otherFrom` | Other coins from {year} | Otras monedas de {year} |
| `quickAdd.coinsOne` / `coins` | 1 coin / {n} coins | 1 moneda / {n} monedas |
| `quickAdd.narrow` | Showing 20 of {n}. Add a year to narrow it down. | Mostrando 20 de {n}. Añade un año para acotar. |
| `quickAdd.noMintMark` | no mint mark | sin ceca |
| `quickAdd.add` | Add | Añadir |
| `quickAdd.addLabel` | Add {coin} | Añadir {coin} |
| `quickAdd.plusOneLabel` | Add another copy of {coin} | Añadir otro ejemplar de {coin} |
| `quickAdd.added` | ✓ Added | ✓ Añadida |
| `quickAdd.owned` | ✓ Owned | ✓ En posesión |
| `quickAdd.rowFailed` | Couldn’t save this coin | No se pudo guardar esta moneda |
| `quickAdd.footerEmpty` | Each coin is saved as you add it. | Cada moneda se guarda al añadirla. |
| `quickAdd.footerOne` / `footer` | 1 coin added. / {n} coins added. | 1 moneda añadida. / {n} monedas añadidas. |
| `quickAdd.footerSaved` | Saved as you go. | Se guarda al momento. |
| `quickAdd.done` | Done | Listo |
| `quickAdd.noMatch` | No coin matches “{q}” | Ninguna moneda coincide con «{q}» |
| `quickAdd.noMatchBody` | Check the mint mark, or add the coin to the catalog yourself. | Revisa la ceca o añade tú la moneda al catálogo. |
| `quickAdd.noTypeMatch` | No coin type matches “{q}” | Ningún tipo de moneda coincide con «{q}» |
| `quickAdd.loadFailed` | Couldn’t load this. | No se pudo cargar. |
| `quickAdd.undoBody` | The details you saved for this coin are deleted too. | También se borran los detalles que guardaste para esta moneda. |
| `quickAdd.detailsHint` | Already saved to your collection. Everything here is optional. | Ya está guardada en tu colección. Todo esto es opcional. |
| `quickAdd.saveDetails` | Save details | Guardar detalles |
| `quickAdd.rollHintDate` | Tap a date once for each coin in your pile. | Toca una fecha una vez por cada moneda del montón. |
| `quickAdd.rollHintDesign` | Tap a design once for each coin in your pile. | Toca un diseño una vez por cada moneda del montón. |
| `quickAdd.changeType` | Change coin type | Cambiar tipo de moneda |
| `quickAdd.goToYear` | Go to year | Ir al año |
| `quickAdd.colYear` / `colDesign` | Year / Design | Año / Diseño |
| `quickAdd.colNoMark` | No mark | Sin ceca |
| `quickAdd.have` | have {n} | tienes {n} |
| `quickAdd.willHave` | You have {n}, will have {m} | Tienes {n}, tendrás {m} |
| `quickAdd.newToYou` | New to you | Nueva para ti |
| `quickAdd.save` | Save | Guardar |
| `quickAdd.saveOne` / `saveMany` | Save 1 coin / Save {n} coins | Guardar 1 moneda / Guardar {n} monedas |
| `quickAdd.saving` | Saving… | Guardando… |
| `quickAdd.rollFailed` | Couldn’t save. Your numbers are still here. Check your connection and try again. | No se pudo guardar. Tus cantidades siguen aquí. Revisa tu conexión e inténtalo de nuevo. |
| `quickAdd.savedOne` / `saved` | 1 coin added / {n} coins added | 1 moneda añadida / {n} monedas añadidas |
| `quickAdd.savedDates` | {type} · {n} dates, {m} new to you | {type} · {n} fechas, {m} nuevas para ti |
| `quickAdd.savedDesigns` | {type} · {n} designs, {m} new to you | {type} · {n} diseños, {m} nuevos para ti |
| `quickAdd.another` | Add another roll | Añadir otro rollo |
| `quickAdd.discardOne` / `discard` | Discard 1 coin? / Discard {n} coins? | ¿Descartar 1 moneda? / ¿Descartar {n} monedas? |
| `quickAdd.discardBody` | You haven’t saved this roll yet. | Aún no has guardado este rollo. |
| `setPage.toastOwned` | {coin} owned | {coin} en posesión |
| `setPage.toastUnowned` | {coin} marked as missing | {coin} marcada como faltante |

With 1 date or design, `savedDates` and `savedDesigns` use the singular: "1 date" / "1 fecha", "1 design" / "1 diseño".

## Out of scope

- Scanning or photographing coins, barcodes and voice entry.
- A pile of mixed coin types in one save. "One coin" covers it, one tap per coin.
- Grade, price or notes for a whole roll.
- Drafts of an unsaved roll, and working offline.
- Changes to the catalog page, the coin page and the set page's own "Add coins".

## Handoff for `/run-dev`

Not to be started until this design is approved.

| Route | State | Look for |
|---|---|---|
| `/dashboard` | phone and desktop | the entry point; the last row can scroll clear of "+" |
| `/dashboard` | sheet open: recents; nothing recent; "1921 D"; "1921 CC"; one coin added | as drawn |
| `/dashboard` | roll: Lincoln Wheat Cent with numbers entered; 50 State Quarters; saved | totals match the cells; rows are designs for quarters |
| `/sets/[id]`, own set | one coin just marked | the toast sits above "+", with both actions |
| `/catalog/[id]` | phone | "+" clears the sticky bar |
| any | signed out | no entry point |
| `/dashboard` | sheet in Spanish and in dark, phone | nothing cut off |

The Architect must not decide differently on: saving on tap (R12), numbers that add and never replace (R24), all-or-nothing saves with a safe retry (R26), and the name "Quick add" (R3).

## Open questions

1. **Long press:** keep it, or is "Add details" in the toast enough? Long press is hard to discover, and this design works without it.
2. **Recent sets** are remembered per device. Is that enough, or should they follow the account? That would need a database change.
3. **Popular coin types** for new users are a fixed list of four US types. Are they the right four, given that the catalog also has Ukrainian coins?
