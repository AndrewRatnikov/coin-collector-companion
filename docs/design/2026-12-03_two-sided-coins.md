# Two-sided coins: one side in front, the other peeking behind it (2026-12-03)

Implementation brief for showing a coin's obverse and reverse on the coin page, album cards, the landing demo and list rows. Reference markup: [`C2_CoinPage.dc.html`](2026-12-03_two-sided-coins/C2_CoinPage.dc.html), [`C2_CoinPageMobile.dc.html`](2026-12-03_two-sided-coins/C2_CoinPageMobile.dc.html), [`C2_Cards.dc.html`](2026-12-03_two-sided-coins/C2_Cards.dc.html), [`C2_Placeholders.dc.html`](2026-12-03_two-sided-coins/C2_Placeholders.dc.html), with their extra classes in the canvas stylesheet described under Components. The files are static drawings with sample data; their grey circles labelled "photo" stand in for real photos, and their sample sources and licences are illustrative only. Their nav bars are approximations: keep the real `SiteNav`, `MobileTabBar` and page chrome.

**Status:** Chosen: Option C (One side in front, the other peeking behind it; click either coin to swap; one side in list rows), 2026-12-03. Canvas: https://claude.ai/artifact/RyuuPAJLMdCRD69vkXtZRK. Other card treatments were explored on the canvas; this brief covers only C. Implemented 2026-12-04. Use the tokens in [`2026-10-10_album-view.md`](2026-10-10_album-view.md) and `classical.css` of [`2026-10-17_signed-in-redesign`](2026-10-17_signed-in-redesign/); don't hard-code hexes. No new colours or fonts, no gradients, no 3D, no shine.

## Problem

Every coin has one picture today: one photo (`imageUrl`) or a `PlaceholderCoin` with the denomination numeral. Collectors identify a coin by details on either side: the date and mint mark (Lincoln cents, Morgan dollars, Ukrainian circulation coins) or the design (state quarters, commemoratives). The app can't store or show a second side, can't show a photo that has both sides next to each other, and its only placeholder looks like a reverse.

## Design

### The pair (shared by cards and the coin page)

Wherever a coin is shown large enough (album cards, compact landing cards, the coin page plate), it is drawn as a **pair**: one side whole **in front**, the other side **behind it, offset to the right so about 20% of it shows**. There are no visible "Obverse" / "Reverse" titles anywhere.

- **Geometry.** Both discs are the same size `d`. The back disc's left edge is `0.2·d` right of the front disc's left edge; the pair is `1.2·d` wide and `d` tall and is centred in its container. The front disc has a 3px ring in the container's background colour (`neutral-200`, or `accent-200` when owned) so the edge between the two reads.
- **Solid.** Both discs are fully opaque; the front disc fully covers the back disc. Where a state fades the coin (Missing), the **pair** is faded to 50% as one layer (grayscale on each disc, opacity on the group), so the back disc never shows through the front one.
- **Swap.** A click or tap **anywhere on either disc** swaps them: the back side moves to the front and the front side goes behind. Both discs are one `<button>` whose hit area is the two discs' circles only (for example `border-radius` shapes or `clip-path`), not the pair's bounding rectangle: a click in the rectangle's corners outside both circles is part of the container (on cards, the stretched link to the coin). Its accessible name and tooltip name the side it will bring forward (see Copy). Focus stays on the button after a swap. Motion: the discs slide past each other in 200ms; with `prefers-reduced-motion: reduce` they change places at once.
- **Which side starts in front:** the coin's **shown side** (Rules, R2). A swap is kept per coin (keyed by coin id) while the page is open: an ownership toggle, its optimistic update, a refetch of the same coins, a filter or sort change that keeps the coin, and select mode do not reset it. It resets on reload, on navigation away, and when the coin leaves the list. It is never saved. Swapping one card never changes another card or the coin page.
- Each disc is a photo or a placeholder, independently (Rules, R3, and Placeholders below).

### Album cards (set page, collection where cards are used, catalog grid if any) and compact landing cards

[Cards artboard](https://claude.ai/artifact/RyuuPAJLMdCRD69vkXtZRK#artboard-C2_Cards).

- The well keeps its 4:3 shape and the card keeps its size. The pair replaces the single disc: `d` = 50% of the well width (`50cqw`; about 95px at 6 columns on desktop, 75px in the 2-column phone album, 77px on the 4-column compact landing cards).
- **Hit areas.** The swap button (both discs) sits at z-index 3, like the ownership check. The rest of the card (the well around the pair, the title, the body) is still the stretched title link to the coin page. The 44px ownership check stays at the top-right and the key-date badge at the top-left; neither overlaps the pair at these sizes.
- **Select mode.** The swap button is not rendered; the whole card is the select button as today. The pair shows whichever side was in front.
- **Touch.** Phones behave as desktop: a tap on either disc swaps; the coin opens from the title or the space around the pair.
- **States.** Owned, missing, pending, failed, key date, selected and visitor read exactly as today. Missing fades and greys the pair as one layer (above). The visitor card (no check) still has the swap.
- **Compact landing cards** (`landing/gap-demo.tsx`): same pair and swap; the read-only check and the mono title keep their places.
- On cards the discs are decorative (`aria-hidden`); the title names the coin. The swap button has its own accessible name.

### Coin page (`/catalog/[coinId]`)

[Desktop](https://claude.ai/artifact/RyuuPAJLMdCRD69vkXtZRK#artboard-C2_CoinPage), [phone](https://claude.ai/artifact/RyuuPAJLMdCRD69vkXtZRK#artboard-C2_CoinPageMobile).

1. **Plate.** One plate (the existing figure), aspect 5:4, owned or neutral background as today, max width 600px in the left column on desktop (the column grows from 420 to 600; the info column keeps the rest), full width on phone. The pair is centred in it with `d` = 62% of the plate width (about 372px desktop, 220px on a 390 phone). The key-date badge stays top-left.
2. **Swap.** Click or tap either disc (as above).
3. **View larger.** A 44px magnifier button at the plate's bottom-right (white, `neutral-300` border, radius 4px, the existing zoom icon) opens the lightbox on the side in front. Tooltip "View larger"; accessible name per Copy. It is the only way to open the lightbox; the discs only swap. Every coin has it, including a coin with no photos (its lightbox pages through the two placeholders).
4. **Caption** (`figcaption`, 12px `neutral-700`, under the plate), for the side in front:
   - that side has its own photo: `Image: {source}, {licence}` (the existing format: `coinDetail.imageAttributionPrefix`, source or `coinDetail.unknownSource`, licence when recorded);
   - both sides have photos with the same source and the same licence (R5): `Images: {source}, {licence}` whichever side is in front;
   - a combined photo: `Image: {source}, {licence}` of that photo, whichever side is in front;
   - that side has no photo: "No photo of this side yet."
   The caption changes on swap.
5. **Alt text.** Each disc on the coin page is `role="img"` with an alt per Copy ("Obverse of {coin}", "Reverse of {coin}, no photo yet", …). `{coin}` is `formatCoinLabel(coin)`, as the plate alt today (ADR `2026-10-17-coin-name-from-one-shared-function`).
6. The info column (heading, ownership toggle, specs) is unchanged. The phone page order is unchanged: plate, caption, then heading and toggle.

### Lightbox (new)

Drawn in normal flow on the coin page artboard for review; in the app it is a modal dialog.

- `role="dialog"`, `aria-modal="true"`, labelled by the coin and side ("Obverse, {coin}"), or "Obverse and reverse, {coin}" for a combined photo. Focus moves to Close on open and is trapped; Tab cycles Close, Previous, Next. Esc or Close closes; focus returns to the magnifier button. Dark backdrop (`text` colour at 94%), white controls, 44px buttons with a 1px white-35% border.
- **Desktop:** top row: the coin name ("1909-S VDB Lincoln Wheat Cent", no side title), the counter "1 of 2" in mono (polite live region), Close. Stage: Previous (icon button), the side in a 520×520 box, Next (icon button). A photo is shown in full, uncropped (`object-contain`, square box); only a placeholder side is drawn as a disc. Caption under it: the side's attribution, or "No photo of this side yet." for a placeholder.
- **Phone (390):** full screen. Top: the coin heading and Close; the counter; the side at full width (350px box; a photo uncropped, a placeholder as a disc); caption; a bottom row with "‹ Previous" and "Next ›" text buttons, 44px tall. Swiping left or right also pages.
- **Paging:** two items, obverse (1) then reverse (2), wrapping round, so Previous and Next are always enabled. Left and Right arrow keys page. It opens on the side that was in front on the plate. A placeholder side is a page too, shown large (the 260/fluid placeholder rules). Paging in the lightbox does not change which side is in front on the plate.
- **Combined photo:** one item showing the whole 2:1 photo (desktop 960px wide; phone full width), alt "Obverse and reverse of {coin}", one attribution line, no counter, no Previous / Next.
- Motion: open and paging fade in 150ms; none with reduced motion.

### List rows: one side

[List rows on the cards artboard](https://claude.ai/artifact/RyuuPAJLMdCRD69vkXtZRK#artboard-C2_Cards).

- Set coin list (`sets/set-coin-list.tsx`), collection rows (`collection/collection-subgroup.tsx`), add-coins sheet (`sets/add-coins/add-coins-row.tsx`) and catalog results (`catalog/catalog-results-list.tsx`) show **one** disc: the shown side (R2), 40px (36px in the phone set list, as today). No pair, no swap. Column widths and alignment do not change. Missing rows grey the disc as today.
- The catalog results row stops drawing its own numeral disc and raw `<img>`, and uses the shared `PlaceholderCoin` at 40 in its existing 44px column, so the obverse and reverse placeholders match every other list.
- Row discs stay decorative (`aria-hidden`).
- Other single-disc places follow the same rule with no swap: the set-creation step 2 thumbnail (`set-new/set-new-step-2.tsx`). Decorative placeholders in empty states and landing sections (`collection-empty`, `my-sets-empty`, `landing-points`, `coverage`) stay as they are (reverse placeholder).

### Placeholders

[Placeholders artboard](https://claude.ai/artifact/RyuuPAJLMdCRD69vkXtZRK#artboard-C2_Placeholders).

- **Reverse placeholder:** today's `PlaceholderCoin`, unchanged (numeral, unit from 72 up, solid inner ring except at 28).
- **Obverse placeholder (new):** same disc, metal tone and border, text only:
  - the year (`coin.year`) in IBM Plex Mono 500, tabular figures, at 25% of the disc (`0.25em`);
  - under it the mint mark (`coin.mintMark`) in Plex Mono in a 1px box (radius 2px). An empty mint mark shows the year alone, centred. The variety is never on the disc;
  - a dotted ("beaded") inner ring instead of the solid one;
  - from 180px up (coin page plate and lightbox) the country (`coin.country`, as the coin page shows it) along the upper rim, Plex Sans 600, uppercase, tracked.
- **What drops out at small sizes:**

| Size | Obverse | Reverse | Used in |
|---|---|---|---|
| 28 | Year only, 9px minimum; no mint mark, ring or rim text | Numeral only; no unit, no ring | (set-card strip if it adopts it) |
| 40 (36) | Year only (28% of disc), thin beaded ring | Numeral only, solid ring | List rows |
| 72, 96 | Year and mint mark box; no rim text | Numeral and unit | Cards (fluid, follows these rules), empty states |
| 180, 260, coin page plate, lightbox | Year, mint mark box, country on the rim | Numeral and unit | Coin page, lightbox |

- Tones from `getCoinTone(material)` for both; unknown material is the neutral tone as today.

## Rules

- **R1. Data per side.** A coin has, independently, an obverse photo and a reverse photo, each with its own URL, source and licence (any may be absent). Alternatively it has **one combined photo** (both sides next to each other, about 2:1) with its URL, source, licence and which half is the obverse (`left` | `right`, default `left`). A coin has either per-side photos or a combined photo, never both; the import rejects a fixture entry that sets both.
- **R2. Shown side.** Each coin stores `defaultSide` (`obverse` | `reverse`, default `obverse`). The **shown side** is `defaultSide`, unless that side has no photo and the other side has one; then it is the other side. A combined photo counts as a photo of both sides. The shown side is what starts in front in a pair and what a list row shows. It is computed in one shared function used by every surface.
- **R3. Disc content.** A side with a photo shows the photo (circle crop, `object-cover`). For a combined photo, a side shows its half of the photo, cropped to a circle (left half for the obverse unless the photo says `right`). A side without a photo shows that side's placeholder.
- **R4. Default side by series.** `defaultSide` is written by the catalog import from each fixture file (a file-level field, overridable per coin): `reverse` for design series and commemoratives where every coin shares an obverse (50 State, D.C. and Territories, America the Beautiful, American Women, Semiquincentennial, Crossing the Delaware quarters; Presidential, American Innovation, Sacagawea and Native American dollars; Lincoln Bicentennial cents; Ukrainian commemoratives); `obverse` for date-and-mint series (Lincoln Wheat, Memorial, Shield cents, Jefferson nickels, Roosevelt dimes, Washington quarters, Morgan, Peace, Eisenhower and Susan B. Anthony dollars, Ukrainian circulation coins). Coins submitted by users and coins not in a fixture: `obverse`. Morgan and Peace dollars carry the mint mark on the reverse; they still default to the obverse (the date is there and the mint mark is in the title).
- **R5. "Same source."** Both sides have their own photo, both photos have a non-empty source and a non-empty licence, and the sources and the licences are equal after trimming. Then the caption reads `Images: …` once. A missing or empty source or licence on either photo means not the same: each side keeps its own `Image: …` caption.
- **R6. Existing photos.** Each coin's current `imageUrl`/`imageSource`/`imageLicense` moves to one side: the obverse only when `detectSide` (`scripts/import-catalog/lib/image-match.ts`) classes the Commons file name as `obverse` (an obverse word and no reverse word); in every other case (`reverse`, `both`, `unknown`) the reverse, which the matcher prefers. An existing photo is never turned into a combined photo. The same rule applies to the existing fixture `image` blocks. After the move the old single-photo fields are gone from the API, shared types and web code.
- **R7. Licence gate.** Every photo, per side and combined, passes the unchanged `toImageFields` gate (`docs/catalog-data-licensing.md` §2, ADR `2026-11-21-post-1989-design-check-gates-images-not-catalog-rows`). Nothing is re-hosted; URLs stay the Commons 500px thumbnails.
- **R8. Social image and JSON-LD** (ADR `2026-11-27-coin-page-title-description-social-image-and-json-ld`): use the shown side's licensed photo (square, Twitter `summary`); a coin whose only photo is combined uses the whole combined photo with `summary_large_image`; no licensed photo → the site defaults, as today.
- **R9. Swap state** lives in the page's client state, keyed by coin id per surface (a card's swap and the coin page's swap are separate), survives data refreshes of the same coin, and is never stored (URL, storage or server).

## States

- **Photo cases** (all surfaces, desktop and phone): (1) both sides photographed; (2) one side photographed, the other a placeholder; (3) no photos, two placeholders; (4) one combined 2:1 photo. Each is a Tweak on the coin page artboards; the cards artboard shows (1), (2) with the obverse only, (2) with the reverse only (the photo side starts in front, R2), (3) and (4).
- **Card states:** owned, missing, pending, failed (with Retry), key date, selected (select mode), visitor; desktop 6 columns, phone 2 columns, compact landing 4 columns. All drawn.
- **Coin page:** default, after a swap (caption follows the front side), lightbox open on each side, lightbox for a combined photo, Spanish. Drawn.
- **Coin page loading, error, not found, signed out:** unchanged; the plate shows the pair only once the coin has loaded (the loading skeleton keeps its single plate shape).
- **Image fails to load** (broken Commons URL): that disc shows the side's placeholder instead, on every surface; the coin page caption keeps the photo's attribution (the data still has the photo).
- **Reduced motion:** no slide on swap, no fade in the lightbox.
- **Longest Spanish strings** ("Ver ambas caras más grandes", "Todavía no hay foto de esta cara.") fit the caption and the lightbox at 390px.

## Components

Reused:
- `apps/web/src/components/ui/placeholder-coin.tsx` (`PlaceholderCoin`, `getCoinTone`, `getDenominationUnit`), `ui/coin-card.tsx`, `ui/badge.tsx`, the status toggle and select button of the card.
- `components/catalog/coin-detail-view.tsx` (plate, figcaption), `lib/catalog-seo.ts` (`hasLicensedImage`), `formatCoinLabel`.

Changed:
- `PlaceholderCoin`: a `side` (`obverse` | `reverse`) with the obverse face and the size rules above; takes the year, mint mark and country it needs; renders a combined photo's half when given one.
- `CoinCard`: the pair and swap button in the well; select mode hides the swap.
- `coin-detail-view.tsx`: the 600px plate with the pair, magnifier button, caption rules, lightbox.
- The four list rows (shown side), `catalog-results-list.tsx` (switch to `PlaceholderCoin`), `set-new-step-2.tsx`, `landing/gap-demo.tsx` and `lib/landing/lincoln-sample.ts` (new fields).
- `lib/catalog-seo.ts` and the coin page JSON-LD (R8).

New:
- A coin-pair component (pair, swap, motion), used by the card and the coin page.
- A lightbox dialog component (focus trap, paging, combined case).
- One shared pure function for the shown side (R2) and one for picking a disc's image (R3), with unit tests (in `apps/web/src/lib`, since `packages/shared` has no test runner).

Unused after this change: the catalog results row's own numeral disc markup, and `coinDetail.placeholderCaption` (replaced by "No photo of this side yet."). Delete them and their tests.

## Scope outside the web app

- **Prisma `Coin`:** replace `imageUrl`, `imageSource`, `imageLicense` with obverse fields, reverse fields, combined-photo fields and the obverse half (R1), and add `defaultSide` (enum, default `obverse`). A migration moves existing values per R6. Names are the Architect's call; the meaning is not.
- **API:** every response that carries a coin (catalog list and detail, sets, collection, add-coins search) returns the new fields instead of the old three. `catalog.service.ts` selects them.
- **Shared types:** `CatalogCoin` in `packages/shared/src/index.ts` changes to match. Rebuild shared after editing it.
- **Catalog import** (`scripts/import-catalog`): fixture entries accept an obverse image, a reverse image or a combined image (with the obverse half), each through `toImageFields`; files accept a file-level `defaultSide` with per-coin override (R4); existing `image` blocks are read per R6. Set `defaultSide` in each fixture per R4. `find-images` keeps its current rules (it still finds one side and prefers reverses); extending it to look for obverse or combined photos is out of scope.
- No image storage, no re-hosting.

## Copy

Coin page and lightbox keys go in `locales/en/catalog.ts` and `locales/es/catalog.ts` (prefix `coinDetail.`); the card swap labels in `locales/en/common.ts` and `locales/es/common.ts` (prefix `ui.coin.`). `{coin}` is `formatCoinLabel(coin)`.

| Key | English | Spanish |
|---|---|---|
| `coinDetail.obverseAlt` | Obverse of {coin} | Anverso de {coin} |
| `coinDetail.reverseAlt` | Reverse of {coin} | Reverso de {coin} |
| `coinDetail.obversePlaceholderAlt` | Obverse of {coin}, no photo yet | Anverso de {coin}, sin foto todavía |
| `coinDetail.reversePlaceholderAlt` | Reverse of {coin}, no photo yet | Reverso de {coin}, sin foto todavía |
| `coinDetail.bothSidesAlt` | Obverse and reverse of {coin} | Anverso y reverso de {coin} |
| `coinDetail.showObverse` | Show obverse | Mostrar anverso |
| `coinDetail.showReverse` | Show reverse | Mostrar reverso |
| `coinDetail.viewLarger` | View larger | Ver más grande |
| `coinDetail.viewObverseLarger` | View obverse larger | Ver anverso más grande |
| `coinDetail.viewReverseLarger` | View reverse larger | Ver reverso más grande |
| `coinDetail.viewBothLarger` | View both sides larger | Ver ambas caras más grandes |
| `coinDetail.imagesAttributionPrefix` | Images: | Imágenes: |
| `coinDetail.noSidePhoto` | No photo of this side yet. | Todavía no hay foto de esta cara. |
| `coinDetail.lightboxLabelObverse` | Obverse, {coin} | Anverso, {coin} |
| `coinDetail.lightboxLabelReverse` | Reverse, {coin} | Reverso, {coin} |
| `coinDetail.lightboxLabelBoth` | Obverse and reverse, {coin} | Anverso y reverso, {coin} |
| `coinDetail.lightboxClose` | Close | Cerrar |
| `coinDetail.lightboxPrevious` | Previous side | Cara anterior |
| `coinDetail.lightboxNext` | Next side | Cara siguiente |
| `coinDetail.lightboxPreviousShort` | Previous | Anterior |
| `coinDetail.lightboxNextShort` | Next | Siguiente |
| `coinDetail.lightboxCounter` | {n} of {total} | {n} de {total} |
| `ui.coin.showObverseOf` | Show obverse of {coin} | Mostrar anverso de {coin} |
| `ui.coin.showReverseOf` | Show reverse of {coin} | Mostrar reverso de {coin} |

- Swap button names: on the coin page `coinDetail.showObverse` / `showReverse`; on cards `ui.coin.showObverseOf` / `showReverseOf`. Each names the side the swap brings to the front.
- Magnifier: tooltip `coinDetail.viewLarger`; accessible name `viewObverseLarger` / `viewReverseLarger` for the side in front, `viewBothLarger` for a combined photo.
- Reused unchanged: `coinDetail.imageAttributionPrefix` ("Image:" / "Imagen:"), `coinDetail.unknownSource`, `coinDetail.keyDateBadge`, the `ui.coin.*` status keys.
- Removed: `coinDetail.placeholderCaption`. The dictionary test pins keys by area: update its expectations and keep the existing assertions.
- No visible "Obverse" / "Reverse" text anywhere: the side words appear only in alt text, accessible names and tooltips.

## Out of scope

- Finding new photos: obverse photos, combined photos, or relaxing the `find-images` aspect rule (ADR `2026-11-22-commons-image-match-is-strict-and-lists-the-rest`). This brief makes the app able to store and show them; filling the catalog is separate work.
- Photo upload by users, image storage or re-hosting, zoom or pan inside the lightbox beyond the browser's own zoom.
- Real coin designs on placeholders (portraits, emblems, national symbols).
- Remembering a swap between visits, or a per-user preferred side.
- A pair or swap in list rows; the set-card coin strip.

## Handoff for `/run-dev`

Render review needs seed coins covering the four photo cases (a coin with both sides, one with only an obverse photo, one with only a reverse photo, one with no photo, one with a combined photo), a design-series coin (`defaultSide` reverse) and an owned and a missing coin in one set.

| Route | State | Look for |
|---|---|---|
| `/catalog/[coinId]` | both photos, desktop | 600px plate, pair with the obverse in front and 20% of the reverse showing on the right, magnifier at bottom-right, `Image: …` caption, no "Obverse" / "Reverse" text |
| `/catalog/[coinId]` | after clicking the front disc | reverse in front, caption changed to the reverse photo's attribution |
| `/catalog/[coinId]` | obverse photo only | after a swap, the reverse placeholder (numeral) in front and "No photo of this side yet." |
| `/catalog/[coinId]` | no photos | two placeholders: year + mint mark + country on the rim in front, numeral behind; magnifier present, lightbox shows the placeholders large |
| `/catalog/[coinId]` | combined photo | the two halves in the pair; lightbox shows the whole 2:1 photo, no counter |
| `/catalog/[coinId]` | lightbox open (magnifier), desktop and 390px | dialog with coin name, "1 of 2", Previous / Next, Close, caption; phone full screen with text buttons |
| `/sets/[id]` | album view, desktop and 390px | every card shows a pair; missing cards faded as one layer with no see-through; check and key badge clear of the pair; clicking a disc swaps without navigating; clicking elsewhere opens the coin |
| `/sets/[id]` | select mode | no swap, whole card selects |
| `/sets/[id]` | list view, desktop and 390px | one 40px (36px) disc per row, columns aligned as before |
| `/catalog` | results list | `PlaceholderCoin` at 40 in the 44px column |
| `/` | landing gap demo | compact cards with pairs, read-only checks in place |
| `/catalog/[coinId]`, `/sets/[id]` | Spanish | all new strings, nothing overflows |

The Architect must not decide differently on: no visible side titles; the pair geometry (front whole, back offset 20% to the right, solid, faded as one layer); a click on either disc swaps and nothing else on the plate opens the lightbox except the magnifier; the shown-side rule (R2) and `defaultSide` per coin set by the import (R4); one side in list rows; per-side photos or one combined photo, never both (R1); the migration of existing photos (R6); the unchanged licence gate (R7); swap state never stored (R9).
