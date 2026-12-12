# New set, step 1: find a checklist or a collector's set (2026-12-12)

Implementation brief for the two source lists on step 1 of `/sets/new`. The artboards in this folder are static drawings with sample data (the collector-set names are invented). Their nav bars and coin discs are approximations: keep the real `SiteNav`, `MobileTabBar` and `CoinDisc`. Use the app's tokens; don't hard-code hexes.

**Status:** Chosen: Option B (List with a preview), 2026-12-12. Canvas: https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd. Other layouts were explored on the canvas; this brief covers only B.

## Problem

A collector starting a set picks a source on step 1 of `/sets/new`. "Curated checklist" shows all 31 checklists as large cards with no search, filter, sort or pages, and says little about what is in each one. "Copy a collector's set" has a search box, but it only searches the first 100 public sets the page loaded, so any later set can't be found at all. Both lists already have good tools on their browse pages (`/sets/canonical`, `/sets/public`); step 1 was left behind.

## Design

The page frame stays as it is: breadcrumb, `h1`, stepper, "How do you want to start?" and the three option cards, "Start empty" and its panel, and all of step 2. Only the list under the option cards changes, for the first two options. The card grid goes away in both.

### Curated checklist

[Desktop](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-desktop), [phone](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-phone), [phone preview](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-phone-sheet).

1. **Heading row.** "Choose a checklist" (the existing subheading) with the total beside it in mono: "31 checklists".
2. **Toolbar.** The `/sets/canonical` toolbar: search field and sort select in one row, size chips under it. Phone: search full width, then sort on its own line aligned right, then the chips in one horizontally scrolling row.
3. **List box.** The `/sets/canonical` list box and row look: name (Cormorant 21px, 600) over the description (one line with ellipsis on desktop, two lines on phone), and the coin count in mono. Each row is a button that picks the checklist. Desktop rows have no chevron; phone rows keep it, because they open a sheet.
4. **Pager.** Directly under the list, 8 checklists per page, with the look of the `/sets/public` pager: "Showing 9–16 of 31" and numbered buttons on desktop, "‹ Prev  2 / 4  Next ›" on phone.
5. **Preview, desktop (900px and wider).** A `card` panel to the right of the list (column `clamp(320px, 36%, 420px)`, 24px gap, radius 7px, 24px padding), sticky 24px below the bottom of the sticky `SiteNav` (64px tall on desktop). It is never taller than the space between there and 24px above the bottom of the window: past that its content scrolls inside, and "Use this checklist" stays visible at the bottom. It starts level with the search field. Top to bottom: the "Curated checklist" eyebrow, the name (Cormorant 30px), chips, the full description, "Coins you'll be tracking", the first 8 coins in a 4-column grid (56px disc with a mono label under it), "+ 87 more", and the primary button "Use this checklist". The picked row has an `accent-100` background and a 3px `accent` bar on its left edge.
6. **Preview, phone (below 900px).** The same content in a bottom sheet over a scrim, with a close button: the first 6 coins in a 3-column grid (48px discs) and a full-width button.

"Use this checklist" does what clicking a card does today: it goes to step 2 with the name pre-filled.

### Copy a collector's set

[Desktop](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-public), [phone](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-public-phone). The drawings show 10 of the 20 rows per page.

The list spans the full width and has **no preview**: clicking a set goes straight to step 2, as today. It gets everything the `/sets/public` list has: the total ("183 sets"), server-side search, origin chips with counts, sort, the compact rows (name, origin and date, coin count, chevron; no origin on phone), and the numbered pager with 20 sets per page.

## Rules

**Checklists**

- All checklists are already loaded, so search, chips, sort and paging run in the browser. Order: chip, then search, then sort, then page.
- Search, size bands, chip counts and sort are exactly those of `/sets/canonical`, from the same helpers (`filterCanonicalSets`, `countCanonicalSetsBySize`, `sortCanonicalSets`): substring match on the name in the current locale, trimmed, ignoring case and accents; bands up to 25 / 26–100 / over 100; chip counts are of all checklists, whatever the search says; sorts Name A–Z (default), Most coins, Fewest coins, with ties by name, then id.
- The heading total is the unfiltered total. The pager summary counts the filtered list: "Showing 1–8 of 14".
- Page size is 8 at every width. Changing the search, the chip or the sort goes back to page 1.
- When the filtered list fits on one page, the page buttons are hidden and the summary stays ("Showing 1–3 of 3"), on desktop and phone. With more than one page, the phone shows only the "2 / 4" row, as on `/sets/public`.

**Picking and preview**

- Nothing is picked at first. The first checklist is not picked for the user, and no detail request is sent until they pick one.
- Picking a row on desktop fills the panel and doesn't move the focus. Picking another row replaces it. Picking the picked row again changes nothing.
- The pick survives paging, searching, filtering and sorting, even when its row is no longer on screen: the panel keeps showing it, and "Use this checklist" still uses it.
- On phone, picking a row opens the sheet. Closing it (close button, scrim, Escape) goes back to the list at the same scroll position with focus on that row. Closing only hides the preview: the checklist stays picked. The list shows no picked state on phone.
- Crossing 900px with a checklist picked: going to desktop shows it in the panel; going to phone does not open the sheet by itself.
- The preview reads `GET /sets/canonical/:id` through `useCanonicalSet`, the same request and cache entry step 2 uses.
- Coins shown are the first 8 (desktop) or 6 (phone) by `position`. "+ {count} more" is the checklist's coins minus those shown, and is hidden when that is 0.
- The label under a coin is its year, plus "-" and the mint mark when it has one ("1878", "1878-CC"). Coins that differ only by design get the same label; the disc's alt text is the coin's full name.
- Chips: the coin count, the year span (`formatYearRange`, so one year shows as "1943") and the number of mints. Mints are the distinct `mintMark` values among all the checklist's coins, with the empty mark counted as one mint.
- A checklist without a description shows no description line.

**Collector sets**

- Search, origin chips, sort and paging are the `GET /sets/public` parameters (`q`, `origin`, `sort`, `page`, `limit` 20), with the behaviour of `/sets/public`: 300ms debounce, back to page 1 on any change, counts not affected by the search, previous rows dimmed while new ones load, and a page past the end corrected to the last page.
- The list is the same as on `/sets/public`, including the user's own sets, as today.
- A set the user picks may not be on the page currently loaded, so step 2 must take its name and coin count from the set's detail, not from the list.

**Both**

- After a page change the top of the list box scrolls into view, below the sticky `SiteNav`, not under it.
- Each list keeps its search, chip, sort, page and pick while the user switches option cards, and when they go to step 2 and come back with "Change" or the stepper. Leaving the page or reloading clears everything. Nothing goes in the URL or storage.
- Arriving from a clone link (`?cloneFrom=…&cloneFromId=…`) still opens step 2. Going back to step 1 from there shows the list at page 1; for a checklist, it is picked (its preview is in the panel on desktop).
- On phone, coming back to step 1 from step 2, also after a clone link, always shows the plain list with the sheet closed.
- Analytics events don't change. Picking a checklist to preview it sends no event.

## States

| State | Behaviour |
|---|---|
| Nothing picked, desktop ([artboard](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-empty)) | The panel shows "Pick a checklist to see its coins" and one line of help, with no button. Phone has no such state. |
| No match ([artboard](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-no-match)) | The no-match panel of `/sets/canonical` replaces the list and pager; the toolbar stays. With a chip but no search term: "No checklists of this size" and "Show all checklists". On desktop the preview panel stays. Collector sets: the same with the `/sets/public` panel. |
| Preview loading ([artboard](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-sheet-loading)) | Name, description and coin count show at once from the list; the coins are grey placeholders. The year and mint chips and "+ n more" appear when loaded. "Use this checklist" already works; step 2 has its own loading state. Desktop panel: the same. |
| Preview failed ([artboard](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-sheet-error)) | "Something went wrong. Please try again." and a "Try again" button that repeats the request. No "Use this checklist", because step 2 needs the same request. Desktop panel: the same. |
| Lists loading for the first time | Today's `ListSkeleton` in place of toolbar, list and pager, at full width, with no preview panel. |
| List failed to load | Today's red message, with no toolbar, list or panel. A collector-set request that fails after the toolbar has appeared keeps the toolbar, as on `/sets/public`. |
| No checklists, or no public sets | The existing `canonicalSets.emptyMessage` / `publicSets.emptyMessage`, with no toolbar and no panel. |
| Only one checklist, or one public set | No toolbar (it appears from 2, as on the browse pages); the list with its one row, and the panel. |
| Checklist with one coin (Peace Dollar Key Dates) | "1 coin", one year, "1 mint", one disc, no "+ n more". |
| Source not found (existing) | The notice above the heading looks as it does today, and nothing is picked. It goes away as soon as the user picks a checklist (opening its preview is enough) or a collector's set, or continues with "Start empty". |
| Spanish ([list](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-phone-es), [preview](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-sheet-es)) | Option titles wrap; chips scroll in their row on phone. Checklist names and descriptions are shown as stored. |
| Dark ([list](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-phone-dark), [preview](https://claude.ai/artifact/GKG6YFeChKdAT1r7fcYKLd#artboard-B-sheet-dark)) | Tokens only, no new colours. |
| Preview taller than the screen | Phone: the sheet is at most 90% of the screen height and its content scrolls; the close button and "Use this checklist" stay in view. Desktop: the panel scrolls inside, as described under Design. |
| Signed out | Unchanged: `RequireAuth` handles it. |

**Accessibility.** Desktop checklist rows are buttons with `aria-pressed`; phone rows have `aria-haspopup="dialog"`. The panel is a labelled region ("Checklist preview") and announces the picked checklist's name politely. The sheet is a modal dialog named after the checklist: focus moves to its close button, stays inside, and returns to the row. Every touch target is at least 44px on phone.

## Components

Reused:
- `apps/web/src/components/ui/list-toolbar.tsx` (`SearchField`, `SortSelect`, `FilterChipGroup`, `FilterChip`, size `lg`), `components/ui/list-skeleton.tsx`, `components/ui/coin-disc.tsx`.
- `lib/canonical-sets-view.ts`, `lib/public-sets-view.ts`, `lib/new-set-preview.ts` (`summarizeSourceCoins`, `formatYearRange`), `useCanonicalSet`, `usePublicSets`, `usePublicSet`.

Changed:
- `components/sets/public-sets-pager.tsx`: used by three lists now. It returns nothing for a single page and its test ids are fixed to `public-sets-*`; step 1 needs the single-page summary for checklists and its own test ids. `/sets/public` must look and behave as it does today.
- `components/ui/sheet.tsx`: slides in from the right only, and doesn't move or trap focus. The preview needs a bottom version. The catalog's filter sheet keeps its side and look.
- `components/set-new/set-new-step-1.tsx` and `app/sets/new/page.tsx`: the new lists; the 100-set request and its client-side search go away.

New:
- The checklist preview, with one body used by both the desktop panel and the phone sheet.

Nothing becomes unused as a whole component. The source-card grid in step 1 and the tests that only cover it are deleted.

## API

None. `GET /sets/canonical`, `GET /sets/canonical/:id` and `GET /sets/public` already return and accept everything used here.

## Copy

New keys, in `locales/en/set-new.ts` and `locales/es/set-new.ts`:

| Key | English | Spanish |
|---|---|---|
| `setNew.useChecklist` | Use this checklist | Usar esta lista |
| `setNew.previewLabel` | Checklist preview | Vista previa de la lista |
| `setNew.previewEmptyTitle` | Pick a checklist to see its coins | Elige una lista para ver sus monedas |
| `setNew.previewEmptyBody` | You’ll see the years, mints and first coins here before you start. | Aquí verás los años, las cecas y las primeras monedas antes de empezar. |
| `setNew.mintsOne` | 1 mint | 1 ceca |
| `setNew.mintsMany` | {n} mints | {n} cecas |
| `setNew.previewRetry` | Try again | Intentar de nuevo |

Reused: `setNew.chooseChecklist`, `setNew.chooseCollectorSet`, `setNew.eyebrowCanonical`, `setNew.previewHeading`, `setNew.previewMore`, `common.somethingWentWrong`, `common.close`, `catalog.prevPage`, `catalog.nextPage`; every `canonicalSets.*` and `publicSets.*` key of the two toolbars, counts, rows and no-match panels; and `publicSets.showing`, `publicSets.prevShort`, `publicSets.nextShort` for both pagers. Use `canonicalSets.coinCountOne` / `coinCountMany` for coin counts in the new list and preview, since `setNew.coinsChip` has no singular.

Removed, if nothing else uses them: `setNew.searchPublicLabel`, `setNew.searchPublicPlaceholder`.

## Out of scope

- `/sets/canonical` and `/sets/public` themselves. The checklists page keeps its single unpaged list.
- A preview for collector sets.
- Step 2, "Start empty", the option cards and the stepper.
- Grouping or filtering by country, denomination or subject; marking checklists the user already has.
- Saving list state in the URL or between visits.

## Handoff for `/run-dev`

The render review must see these (signed in; the collector-set rows need a seed with more than 20 public sets):

| Route | State | Look for |
|---|---|---|
| `/sets/new` | desktop, as opened | 8 rows, "Showing 1–8 of 31", 4 pages, the "Pick a checklist" panel beside the list |
| `/sets/new` | desktop, page 2, Morgan Dollars 1878-1921 picked | the row highlighted; the panel with 95 coins, 1878–1921, 5 mints, 8 coins, "+ 87 more" |
| `/sets/new` | desktop, that pick, then page 3 | the panel still shows Morgan Dollars |
| `/sets/new` | desktop, "Peace Dollar Key Dates" picked | singular "1 coin" and "1 mint", no "+ n more" |
| `/sets/new` | desktop, 1280×600 window, a checklist picked, page scrolled | the panel clears the sticky nav; "Use this checklist" is visible |
| `/sets/new` | desktop, search "morgan" | 2 rows, "Showing 1–2 of 2", no page buttons |
| `/sets/new` | 375px, list | no horizontal page overflow, "‹ Prev 1 / 4 Next ›" |
| `/sets/new` | 375px, a checklist picked | bottom sheet over the scrim, 6 coins, full-width button |
| `/sets/new` | 375px, search "franklin" | the no-match panel, toolbar still there |
| `/sets/new` | "Copy a collector's set", desktop and 375px | total, origin chips, 20 rows, pager; no preview panel |
| `/sets/new` | "Copy a collector's set", a set from page 2 clicked | step 2 with that set's name and coin count |
| `/sets/new` | Spanish 375px; dark 375px with the sheet open | strings fit; token colours |

The Architect must not decide differently on: 8 checklists per page, paged in the browser; no checklist picked by default; the pick surviving paging and filtering; no preview for collector sets; server-side search for collector sets; and no change to the two browse pages.

## Open questions

None.
