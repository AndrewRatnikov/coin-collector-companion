# Canonical and public sets lists: search, filters, sort and pagination (2026-11-30)

Implementation brief for `/sets/canonical` and `/sets/public`. Reference markup: [`canonical-desktop.dc.html`](2026-11-30_sets-list-search-filter-pagination/canonical-desktop.dc.html), [`public-desktop.dc.html`](2026-11-30_sets-list-search-filter-pagination/public-desktop.dc.html), [`public-phone.dc.html`](2026-11-30_sets-list-search-filter-pagination/public-phone.dc.html), [`public-no-match.dc.html`](2026-11-30_sets-list-search-filter-pagination/public-no-match.dc.html). The files are static drawings with sample data (the public set names are invented), not components to copy. Their nav bars are approximations: keep the real `SiteNav`, `MobileTabBar` and `SetsTabs`.

**Status:** Chosen: Option A (Toolbar and compact list), 2026-11-30. Canvas: https://claude.ai/artifact/C5CGebDZ3YVVXpLBZjNh9M. Other layouts were explored on the canvas; this brief covers only A. Implemented 2026-12-01. Use the tokens in [`2026-10-10_album-view.md`](2026-10-10_album-view.md); don't hard-code hexes. The list-box, chip, toolbar and pager styling is the one in [`2026-11-29_my-sets-compact-list.md`](2026-11-29_my-sets-compact-list.md) and [`2026-10-11_catalog-sidebar.md`](2026-10-11_catalog-sidebar.md).

## Problem

Both lists are a bare stack of names. `/sets/public` lists every user's set (the API already paginates), but the page has no search, no sort and no way to tell sets apart beyond the name, and its pager is a plain row of numbers. `/sets/canonical` shows all 26 checklists with no way to find "Morgan" or to see which are short key-date lists and which are 100+ coin runs. A collector browsing for a set to clone can't narrow either list, and the public list only gets longer as users create sets.

## Design

Both pages keep their container (`max-w-[1080px]`), the `SetsTabs` row, and the order: tabs, title row, toolbar, list, pager. Same pattern on both; only the chips, sort options and pager differ.

1. **Title row.** `h1` (Cormorant 36px/1.1, weight 600; 30px on phone) with the total in `font-mono` 14px `neutral-700` beside it: "26 checklists" on canonical, "183 sets" on public. The bottom border under the title goes away. The total is the unfiltered total.
2. **Toolbar.** Wraps, 10px gap. A search field (`type="search"`, flex `1 1 260px`, 42px tall, magnifier inset at 12px, `border-neutral-300`, radius 4px) and the sort select (label "Sort", 42px tall, 170px wide) at the end of the row. Under it, a row of chips (single choice, `aria-pressed`, pill, 40px min height, count in mono; active = `bg-accent-700` white text `border-accent-700`, inactive = white `border-neutral-400`). Phone: the search field is full width, the chips scroll horizontally in one row, the sort select sits on its own line, right-aligned.
3. **List box.** `bg-neutral-100`, `border-neutral-300`, radius 7px, `overflow-hidden`. Each row is an `<li>` with a bottom `divider` border, and the whole row is a link to the set's page, with `hover:bg-surface`.
4. **Pager** (public only), below the list.

### Canonical sets

[Desktop artboard](https://claude.ai/artifact/C5CGebDZ3YVVXpLBZjNh9M#artboard-Main).

- **Everything is client-side.** All 26 checklists are already loaded, so search, the size chips and sort run in the browser on the list that `CanonicalSetsListView` already receives (server `initialSets`, or the browser query as fallback, per the ADR). No API change, no pager. Under the list: "Showing {n} of {total}" in mono.
- **Search** matches the checklist name in the current locale, case-insensitive, trimmed, as the user types.
- **Chips (size):** All, Up to 25 coins, 26–100, Over 100, with the counts of all checklists (not of the search result). Order of operations: chip, then search, then sort.
- **Sort:** Name A–Z (default, `localeCompare` in the current locale), Most coins, Fewest coins. Ties by name.
- **Row** (grid `minmax(0,1fr) 90px 16px`, 18px gap, padding 11px 18px): name (Cormorant 21px, weight 600) with the description under it (13px `neutral-700`, one line, ellipsis); the coin count right-aligned (`font-mono` 14px, "{n} coins"); a chevron "›" (`aria-hidden`). A set with no description shows the name only.
- **Phone row** (not drawn; same shape as the public phone row): padding 13px 16px, min height 44px; name, then the description clamped to 2 lines (12px); the count in mono ("{n}" without the word) and the chevron on the right.

### Public sets

[Desktop](https://claude.ai/artifact/C5CGebDZ3YVVXpLBZjNh9M#artboard-A-public), [phone](https://claude.ai/artifact/C5CGebDZ3YVVXpLBZjNh9M#artboard-A-public-phone).

- **Everything is server-side.** The list is paginated, so search, the origin chips and sort are API parameters on `GET /sets/public` (see Scope below). Any change to the search, the chip or the sort goes back to page 1.
- **Search** matches the set name, case-insensitive, trimmed. Debounced about 300ms in the browser. Empty or whitespace-only means no search.
- **Chips (origin):** All, Based on a checklist (the set has `clonedFromCanonicalId`), Cloned from a collector's set (`clonedFromUserSetId`), Started blank (neither). Counts are of all public sets, not of the search result, and come from the API.
- **Sort:** Newest first (default; this changes today's oldest-first order, on purpose), Most coins, Name A–Z. Ties by newest, then id, so pages are stable.
- **Row** (grid `minmax(0,1fr) 110px 16px`, 18px gap, padding 11px 18px): the set name (Cormorant 21px, weight 600, one line, ellipsis) with "{origin} · {created date}" under it (12px `neutral-700`; the date in the current locale's medium format); "{n} coins" right-aligned in mono; a chevron.
- **Phone row:** name and date only (no origin), the count in mono, a chevron; padding 13px 16px, min height 44px.
- **Pager.** Shown only when there is more than one page. Desktop: left "Showing 11–20 of 183" (13px mono `neutral-700`, a polite live region); right ‹ prev, page numbers, › next, as in the catalog brief: 40×40 buttons, mono 14px, current page `bg-accent-700` white text with `aria-current="page"`, disabled prev/next `text-neutral-400`, long ranges collapse to `1 2 3 … 10` (always first, last, current ±1). Phone: "‹ Prev", "{page} / {total}" in mono, "Next ›" in one row. After a page change the top of the list scrolls into view.
- The drawings show 10 of the 20 rows per page to keep the artboards short. Page size stays 20.

## States

- **Loaded:** as above, both pages, desktop and phone (phone drawn for public only; canonical phone follows the row spec above).
- **No match:** [artboard](https://claude.ai/artifact/C5CGebDZ3YVVXpLBZjNh9M#artboard-A-no-match). The list box and pager are replaced by a `role="status"` panel (`bg-surface`, radius 7px, padding 40px 24px, centered). With a search term: title "No sets match “{query}”" (Cormorant 24px), body "Try fewer words, or look in all {n} public sets." ({n} is the unfiltered total), and a text button "Clear search and filter". The canvas drawing has this layout. With no search term but an empty chip: "No public sets in this group" and a button "Show all sets". Canonical has the same panel with "checklists" wording (not drawn). The toolbar stays visible so the user can change the query.
- **Loading (first load):** keep today's `public-sets-loading` / `canonical-sets-loading`: `ListSkeleton` and the `ServerWakingNotice`, no toolbar. Canonical normally never shows it (server-rendered data); it keeps the fallback.
- **Loading (page, search or chip change on public):** keep the previous results on screen, dimmed to 60% opacity with `aria-busy="true"` on the list box, and no skeleton, so the toolbar and pager don't jump. The web rule about `isPlaceholderData` applies: no effect may read the old result as the new one.
- **Error:** unchanged (the red message with the existing `errorLoading` key); no toolbar, no list. An error while changing page keeps the toolbar and shows the message in place of the list.
- **Empty (no sets exist):** unchanged `emptyMessage`; no toolbar, no pager. The toolbar shows from 2 sets up on both pages (nothing to search or filter with one).
- **Page past the end** (public, for example after sets are deleted): clamp to the last page and refetch; no empty panel for it.
- **Signed in / signed out:** the same on both. Both lists are public.
- **Longest Spanish strings** ("Clonadas de la colección de un coleccionista", "Más recientes primero") must not break the chip row (it scrolls on phone, wraps on desktop) or the 44px row height on phone.
- Search, chip, sort and page are local state, not saved in the URL or storage (as My sets). See Open questions.

## Components

Reused:
- `apps/web/src/components/layout/sets-tabs.tsx`, `components/ui/list-skeleton.tsx`, `components/ui/server-waking-notice.tsx`.
- `apps/web/src/lib/i18n/translate-field.ts` (`resolveLocalizedText`), `useCanonicalSets`, `usePublicSets`, `useSlowLoading`.
- The search field, chip and sort-select styling of the My sets toolbar ([`2026-11-29_my-sets-compact-list.md`](2026-11-29_my-sets-compact-list.md)). If those are inline in the dashboard page, extract them into shared components under `components/ui/` rather than copying; do not change the dashboard's look.
- The pager rules of the catalog results list (`components/catalog/catalog-results-list.tsx`) and its page-range helper, if one exists, and the keys `catalog.prevPage`, `catalog.nextPage` for the button labels.

Changed:
- `components/sets/canonical-sets-list-view.tsx`: toolbar, list box, no-match panel, client-side filtering.
- `app/sets/public/page.tsx`: toolbar, list box, no-match panel, new pager. Keep the page `'use client'` (it is not server-rendered today and this brief does not change that).
- `lib/hooks/use-public-sets.ts` and its API wrapper: the new params, `placeholderData: keepPreviousData`.

New:
- A small pure helper for the canonical list (size band of a set, filter by band and name, sort) with unit tests, next to `lib/my-sets.ts` style helpers.
- A numbered-pager component if the catalog one is not reusable as is.

## Scope outside the web app

`GET /sets/public` ([`FindPublicSetsQueryDto`](../../apps/api/src/sets/dto/find-public-sets-query.dto.ts), `SetsService.findAllPublic`) and the shared types change:

- New optional query params: `q` (name contains, case-insensitive, trimmed, empty ignored), `origin` (`checklist` | `collector` | `blank`), `sort` (`newest` default | `coins_desc` | `name_asc`). `page` and `limit` stay as they are (`limit` 20 from the web, capped at 100). Unknown `origin` or `sort` values are a 400, like the other DTOs.
- Origin counts for the chips, over all public sets and unaffected by `q` or `origin`: `{ all, checklist, collector, blank }`. How they travel (an extra field on the list response or a small endpoint) is the Architect's call, but they must not need a second round trip on page changes.
- Default order changes from `createdAt` ascending to `createdAt` descending, ties by `id`. Check any test or consumer that relies on the old order.
- `packages/shared/src/index.ts`: the new query and counts types. Rebuild shared after editing it.
- No schema change and no migration. A `name` index is not needed at current volumes.

## Copy

New keys go in `locales/en/browse-sets.ts` and `locales/es/browse-sets.ts` (prefixes `canonicalSets.` and `publicSets.`, already in `AREA_PREFIXES`). Spanish uses "colección" for set, as the existing keys do.

| Key | English | Spanish |
|---|---|---|
| `canonicalSets.countOne` | 1 checklist | 1 colección |
| `canonicalSets.countMany` | {n} checklists | {n} colecciones |
| `canonicalSets.searchLabel` | Search checklists | Buscar colecciones |
| `canonicalSets.searchPlaceholder` | Search checklists, e.g. Morgan | Buscar colecciones, p. ej. Morgan |
| `canonicalSets.filterGroupLabel` | Filter by size | Filtrar por tamaño |
| `canonicalSets.filterAll` | All | Todas |
| `canonicalSets.filterSmall` | Up to 25 coins | Hasta 25 monedas |
| `canonicalSets.filterMedium` | 26–100 | 26–100 |
| `canonicalSets.filterLarge` | Over 100 | Más de 100 |
| `canonicalSets.sortLabel` | Sort | Ordenar |
| `canonicalSets.sortName` | Name A–Z | Nombre A–Z |
| `canonicalSets.sortMostCoins` | Most coins | Más monedas |
| `canonicalSets.sortFewestCoins` | Fewest coins | Menos monedas |
| `canonicalSets.coinCountOne` | 1 coin | 1 moneda |
| `canonicalSets.coinCountMany` | {n} coins | {n} monedas |
| `canonicalSets.showing` | Showing {n} of {total} | Mostrando {n} de {total} |
| `canonicalSets.noMatchTitle` | No checklists match “{query}” | Ninguna colección coincide con “{query}” |
| `canonicalSets.noMatchBody` | Try fewer words, or look in all {n} checklists. | Prueba con menos palabras o busca entre las {n} colecciones. |
| `canonicalSets.noMatchClear` | Clear search and filter | Borrar búsqueda y filtro |
| `canonicalSets.noGroupTitle` | No checklists of this size | No hay colecciones de este tamaño |
| `canonicalSets.noGroupShowAll` | Show all checklists | Ver todas las colecciones |
| `publicSets.countOne` | 1 set | 1 colección |
| `publicSets.countMany` | {n} sets | {n} colecciones |
| `publicSets.searchLabel` | Search public sets | Buscar colecciones públicas |
| `publicSets.searchPlaceholder` | Search public sets by name | Buscar colecciones públicas por nombre |
| `publicSets.filterGroupLabel` | Filter by origin | Filtrar por origen |
| `publicSets.filterAll` | All | Todas |
| `publicSets.filterChecklist` | Based on a checklist | Basadas en una colección canónica |
| `publicSets.filterCollector` | Cloned from a collector’s set | Clonadas de la colección de un coleccionista |
| `publicSets.filterBlank` | Started blank | Empezadas en blanco |
| `publicSets.sortLabel` | Sort | Ordenar |
| `publicSets.sortNewest` | Newest first | Más recientes primero |
| `publicSets.sortMostCoins` | Most coins | Más monedas |
| `publicSets.sortName` | Name A–Z | Nombre A–Z |
| `publicSets.coinCountOne` | 1 coin | 1 moneda |
| `publicSets.coinCountMany` | {n} coins | {n} monedas |
| `publicSets.showing` | Showing {from}–{to} of {total} | Mostrando {from}–{to} de {total} |
| `publicSets.prevShort` | Prev | Ant. |
| `publicSets.nextShort` | Next | Sig. |
| `publicSets.noMatchTitle` | No sets match “{query}” | Ninguna colección coincide con “{query}” |
| `publicSets.noMatchBody` | Try fewer words, or look in all {n} public sets. | Prueba con menos palabras o busca entre las {n} colecciones públicas. |
| `publicSets.noMatchClear` | Clear search and filter | Borrar búsqueda y filtro |
| `publicSets.noGroupTitle` | No public sets in this group | No hay colecciones públicas en este grupo |
| `publicSets.noGroupShowAll` | Show all sets | Ver todas las colecciones |

Reused unchanged: `canonicalSets.title`, `publicSets.title`, the `errorLoading` and `emptyMessage` keys, `nav.canonicalSets`, `nav.publicSets`, `catalog.prevPage`, `catalog.nextPage`. The dictionary test pins keys by area: extend its expectations for the new keys and keep the existing assertions.

## Out of scope

- Tags, subject or theme filters, per-set privacy, drag-and-drop ordering (excluded by `CLAUDE.md` scope discipline).
- Owner names or profiles on public sets (the API does not return them); a description for user sets.
- Server-rendering `/sets/public` or adding SEO metadata for filtered views. If that is wanted later, follow [the catalog's indexing rule](../adr/2026-11-27-only-the-plain-catalog-is-indexable-other-views-noindex-follow.md).
- A pager or server-side filtering on canonical sets (26 fit on one page; revisit only if they reach the hundreds).
- Saving search, chip, sort or page between visits.
- A "Hide sets I already own" or progress filter on either list.

## Handoff for `/run-dev`

Render review must see (a seed or fixture with more than 20 public sets, covering all three origins, is needed for the public routes):

| Route | State | Look for |
|---|---|---|
| `/sets/public` | page 1, default | title row with the total, toolbar, 20 rows, numbered pager `1 2 3 … n`, "Showing 1–20 of N" |
| `/sets/public` | page 2 reached from the pager | page 2 is current (`aria-current`), prev enabled, rows differ, list scrolled into view |
| `/sets/public` | origin chip active, and a search with no result | active chip colour, counts unchanged by the search, no-match panel with the query, toolbar still visible |
| `/sets/public` | 375px phone | search full width, chips scroll horizontally, compact pager "‹ Prev 2 / n Next ›", no horizontal page overflow, rows at least 44px |
| `/sets/public` | few sets (one page) | no pager |
| `/sets/canonical` | default | 26 rows by name, size chips with counts 26 / 11 / 7 / 8, one-line descriptions with ellipsis, no pager, "Showing 26 of 26" |
| `/sets/canonical` | size chip "Over 100" and sort "Most coins" | 8 rows, Lincoln Cents 1909-2025 first |
| `/sets/canonical` | search with no match, 375px phone | no-match panel; phone rows with 2-line description clamp |
| `/sets/canonical`, `/sets/public` | Spanish locale | the longest strings fit |

The Architect must not decide differently on: the default public order becoming newest first; chip counts being unaffected by the search; any change to search, chip or sort resetting to page 1; keeping the canonical list client-side on the server-rendered `initialSets`; `/sets/public` staying a client page; and keeping the existing `errorLoading` / `emptyMessage` behaviour.

## Open questions

- **URL state.** Should search, chip, sort and page live in the query string (back button and shareable links, as the catalog does), or stay local as in My sets? The brief assumes local. Moving to the URL for `/sets/public` also raises the noindex question in the catalog ADR.
- **Toolbar threshold.** The brief hides the toolbar with one set or none. Confirm that 2 is the right minimum, or that the toolbar should always show once sets exist.
