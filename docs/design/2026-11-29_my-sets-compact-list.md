# My sets: compact list with search and filters (2026-11-29)

Implementation brief for the list on `/dashboard` ("My sets"). Reference markup: [`my-sets-desktop.dc.html`](2026-11-29_my-sets-compact-list/my-sets-desktop.dc.html), [`my-sets-phone.dc.html`](2026-11-29_my-sets-compact-list/my-sets-phone.dc.html), [`my-sets-no-match.dc.html`](2026-11-29_my-sets-compact-list/my-sets-no-match.dc.html). The files are static drawings with sample data (15 invented sets), not components to copy. Their nav bars are approximations: keep the real `SiteNav` and `MobileTabBar`.

**Status:** Chosen: Option A (Compact list with search and status filters), 2026-11-29. Canvas: https://claude.ai/artifact/3bv6tqZBGQ5EtJVjZzrb1m. Other layouts were explored on the canvas; this brief covers only A. Implemented 2026-11-30. Use the tokens in [`2026-10-10_album-view.md`](2026-10-10_album-view.md); don't hard-code hexes.

## Problem

My sets shows every set as a full progress card in a grid (`SetCard`, about 160px tall), under three summary tiles. A collector with 15 or more sets scrolls several screens, can't find a set by name, and can't narrow to "what am I still working on". Only the sort dropdown helps, and it reorders the same long grid.

## Design

Page: `apps/web/src/app/dashboard/page.tsx`, same container (`max-w-[1080px]`), top to bottom. [Desktop](https://claude.ai/artifact/3bv6tqZBGQ5EtJVjZzrb1m#artboard-Main), [phone](https://claude.ai/artifact/3bv6tqZBGQ5EtJVjZzrb1m#artboard-A-compact-list-phone).

1. **Header.** Unchanged: "My sets", the set count, Want list and New set buttons.
2. **Summary strip.** The three tiles become one `bg-surface` strip (radius 7px, 14px vertical padding) with three cells divided by a 1px divider: the missing-coins count with "See what to look for", the closest-to-complete set with "{n} coins to go", and the collection size with "Open Collection". Same data and links as today's tiles. Phone: a shorter strip with two items only, "{n} coins missing" and a link "Closest: {name} · {n} to go" (name truncated with an ellipsis, never cut by words). The phone strip drops the collection tile and the two links; see Open questions.
3. **Toolbar.** One row that wraps: a search field (300px, 40px tall), the filter chips, and the sort select pushed right.
   - Search filters by set name, case-insensitive, matching the name in the current locale, trimmed. It filters as the user types, client-side.
   - Chips (single choice, `aria-pressed`): **All**, **In progress**, **Complete**, **Empty**, each with its count in mono. Counts are of all sets, not of the search result. In progress = has coins and some are missing; Complete = has coins and none are missing; Empty = no coins.
   - Sort is the existing select and `sortMySets`, default "Closest to complete". Order of operations: filter chip, then search, then sort.
   - Active chip: `bg-accent-700` white text, `border-accent-700`. Inactive: white, `border-neutral-400`. Pill shape, 40px min height.
4. **List.** One white rounded box (`border-neutral-300`, radius 7px, overflow hidden) holding one row per set, rows divided by a 1px `neutral-200` line. The whole row is a link to `/sets/{id}`.
   - Desktop row (grid `minmax(0,1fr) 180px 120px 44px 96px 16px`, 18px gap, padding 11px 18px): name (Cormorant 20px) with a 12px `neutral-700` line under it, "{source} · Next: {firstMissing}"; a progress bar (8px, same colours as `SetCard`: `bg-accent` while incomplete, `bg-accent-700` when complete); "{owned} of {total} owned" with mono numbers; the percentage in mono, right-aligned; the badge; a chevron. The sub line shows only the parts that exist (no source for sets that were not cloned, no "Next" when complete or empty).
   - Phone row (padding 13px 16px, min height 44px): name and badge on one line, a 6px bar, then "{owned} of {total} owned" and the percentage. No source or "Next" line on phone.
   - Badge: incomplete = the existing `missing` badge ("{n} missing"); complete = `complete`; empty = a neutral pill "No coins yet" (`bg-surface`, `border-neutral-300`).
   - Rounding of the percentage is the same as `SetCard` and the gap view.
5. **Phone toolbar.** The search field is full width, the chips scroll horizontally in one row, and the sort select sits on its own line, right-aligned.

## States

- **Loaded, many sets:** as above. Desktop and phone are on the canvas.
- **No match:** [artboard](https://claude.ai/artifact/3bv6tqZBGQ5EtJVjZzrb1m#artboard-A-compact-list-no-match). The list box is replaced by a `role="status"` panel. With a search term: "No sets match “{query}”", the line "Try fewer words, or look in all {n} sets.", and a button "Clear search and filter". The canvas shows a different body line; use this one, because it does not depend on which chip is active. With no search term but an empty chip (for example Empty with 0 sets): "No sets in this group" and a button "Show all sets".
- **Loading:** not on the canvas. Keep today's `dashboard-loading` behaviour with the new shapes: a strip skeleton and 6 skeleton rows (same row height), no toolbar.
- **Error:** unchanged (the red alert with "Try again"); no toolbar, no list.
- **Empty account (0 sets):** unchanged, `MySetsEmpty`; no toolbar.
- **Exactly one set:** no toolbar (nothing to search or filter). One row, then the existing `NextSetSuggestion` below it, full width. See Open questions.
- **Signed out:** unchanged, `RequireAuth`.
- Search and chip state is local to the page and is not saved in the URL or storage. Deleting a set (the `SetDeletedNotice` flow) keeps the current search and chip.
- The longest Spanish strings ("Faltan: {n}", "Actualizadas recientemente") must not wrap the row badge or break the 44px tap height on phone.

## Components

Reused:
- `apps/web/src/components/ui/badge.tsx` (`missing`, `complete`).
- `apps/web/src/components/ui/skeleton.tsx`.
- `apps/web/src/components/dashboard/my-sets-empty.tsx`, `next-set-suggestion.tsx`, `apps/web/src/components/sets/set-deleted-notice.tsx`.
- `apps/web/src/lib/my-sets.ts` (`sortMySets`, `getSetSourceKind`, `getClosestToComplete`) and `useUserSets`, `useSetsSummary`.

Changed:
- `apps/web/src/components/dashboard/my-sets-summary.tsx`: the tiles become the strip, with a compact phone variant.
- `apps/web/src/app/dashboard/page.tsx`: toolbar, list, no-match panel; the grid and `renderSetGrid` go.

New:
- A set row component (for example `components/dashboard/set-row.tsx`) with a loading variant.
- A small pure helper in `lib/my-sets.ts` for the status of a set (`in-progress`, `complete`, `empty`) and for filtering by status and name.

`SetCard` is no longer used on this page. Leave the file in place if anything else imports it; delete it only if nothing does.

## Copy

New keys go in `locales/en/browse-sets.ts` and `locales/es/browse-sets.ts` (prefix `dashboard.`, already registered in `AREA_PREFIXES`). Spanish uses "colección" for set, as the existing keys do.

| Key | English | Spanish |
|---|---|---|
| `dashboard.searchLabel` | Search your sets | Buscar en tus colecciones |
| `dashboard.searchPlaceholder` | Search your sets | Buscar en tus colecciones |
| `dashboard.filterGroupLabel` | Filter by progress | Filtrar por progreso |
| `dashboard.filterAll` | All | Todas |
| `dashboard.filterInProgress` | In progress | En curso |
| `dashboard.filterComplete` | Complete | Completas |
| `dashboard.filterEmpty` | Empty | Vacías |
| `dashboard.badgeNoCoins` | No coins yet | Aún sin monedas |
| `dashboard.noMatchTitle` | No sets match “{query}” | Ninguna colección coincide con “{query}” |
| `dashboard.noMatchBody` | Try fewer words, or look in all {n} sets. | Prueba con menos palabras o busca entre las {n} colecciones. |
| `dashboard.noMatchClear` | Clear search and filter | Borrar búsqueda y filtro |
| `dashboard.noGroupTitle` | No sets in this group | No hay colecciones en este grupo |
| `dashboard.noGroupShowAll` | Show all sets | Ver todas las colecciones |
| `dashboard.stripMissing` | {n} coins missing | Faltan {n} monedas |
| `dashboard.stripClosest` | Closest: {name} · {n} to go | Más cerca: {name} · faltan {n} |
| `dashboard.resultsStatus` | Showing {n} of {total} sets | Mostrando {n} de {total} colecciones |

`dashboard.resultsStatus` is a visually hidden live region (`aria-live="polite"`) that is not on the canvas; it announces the result after each filter or search. Reused unchanged: `dashboard.title`, `setCountOne`, `setCountMany`, `wantListButton`, `newSet`, the `tile*` keys, `sortLabel` and the four `sort*` keys, `sourceCurated`, `sourceCollector`, the loading and error keys, `ui.badge.missing`, `ui.badge.complete`, and `ui.setCard.of`, `owned`, `next`. `dashboard.yourSets` is no longer rendered: remove it from both files if nothing else uses it. The dictionary test pins keys by area, so extend its expectations for the new keys and keep the existing assertions.

## Out of scope

- Tags, groups or folders for sets, per-set privacy, drag-and-drop reordering (all excluded by `CLAUDE.md` scope discipline).
- Pinning or favouriting sets.
- Saving the search, chip or sort between visits.
- Any API or shared-type change: everything needed is already in `UserSetListItem`.
- Server-side search or pagination. Revisit only if sets per user reach the hundreds.
- The Checklists and Collectors' sets lists, the set page, and the nav.

## Handoff for `/run-dev`

The render review needs a signed-in account with at least 15 sets: most incomplete, at least two complete, at least one empty, some cloned from a checklist, one from a collector's set, and one with a long name.

| Route and state | Width | Look for |
|---|---|---|
| `/dashboard`, 15+ sets, default | 1280 and 375 | One row per set; no card grid; all rows aligned; no horizontal page scroll; the strip, toolbar and list in the order above |
| `/dashboard`, chip "Complete" | 1280 and 375 | Only complete sets, each with the `complete` badge and a full dark bar; the chip counts unchanged |
| `/dashboard`, search with no match | 1280 and 375 | The no-match panel, with the clear button restoring the full list and the "All" chip |
| `/dashboard`, search with a match, sort "Name A–Z" | 1280 | Filter then sort; no duplicate rows |
| `/dashboard`, loading | 1280 and 375 | Strip and row skeletons, no toolbar |
| `/dashboard`, error | 1280 | The existing alert only |
| `/dashboard`, 0 sets | 1280 and 375 | `MySetsEmpty` only, no toolbar |
| `/dashboard`, 1 set | 1280 and 375 | No toolbar; one row; the next-set suggestion below it |
| `/dashboard`, Spanish locale, 15+ sets | 375 | No wrapped badges, no clipped chips; chips scroll sideways |

The Architect must not:
- add an endpoint or change `packages/shared`;
- change the default sort or `sortMySets`;
- put the search or filter in the URL or storage;
- turn the row into anything but one link to `/sets/{id}` (no nested buttons or menus);
- redraw the nav from the artboards.

## Open questions

- **New set on phone.** Before, the desktop buttons were hidden under 900px and only Want list showed (inside "Your sets"). The phone artboard shows both Want list and "+ New set" in the header row. Is New set already reachable elsewhere on phone (tab bar or nav)? If so, drop it from the row.
- **Phone strip.** The compact strip drops the collection tile and the two links. Accepted, or keep the collection link?
- **Toolbar threshold.** The brief shows the search and chips for two or more sets. Should they appear only from a larger number (for example 6)?
- **One set.** The suggestion below a single row is this brief's choice; the canvas does not show it.
