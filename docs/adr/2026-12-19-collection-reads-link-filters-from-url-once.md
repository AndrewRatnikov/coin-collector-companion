# Collection reads country and year filters from its URL once, and drops them on the first filter change

- **Status:** Accepted
- **Date:** 2026-12-19
- **Source:** orchestrator run `run_20261219_180632` (implement the stats page brief; fixed by R28 of the brief)
- **Code:** `apps/web/src/lib/collection-view.ts`, `apps/web/src/app/collection/page.tsx`
- **Supersedes:** `docs/design/2026-12-12_price-quantity-note.md` R22, only for opening the page

## Context

The stats page's bars and decade rows link to Collection filtered by country or years. Collection filters were never in the URL (R22 of the price-quantity brief), and syncing them fully would change how Collection works for everyone.

## Decision

`filtersFromSearch(search, countries)` reads `country`, `yearFrom` and `yearTo` once, when the collection data first arrives, as a render-time state adjustment. The country must exist in the collection and years must be valid. The first call of `updateFilters` (every filter change and both Clear buttons) runs `stripFilterParams` and removes the three parameters with `window.history.replaceState`. Filters set by hand still never appear in the URL. The URL is read from `window.location`, not `useSearchParams`, because existing Collection tests mock `next/navigation` with only `useRouter` and the page renders only after `RequireAuth` mounts in the browser (the same pattern as `?view=` on the set page).

## Alternatives considered

- **Filters fully synced to the URL.** Rejected: changes Collection for everyone.
- **No links from the bars.** Rejected: the stats page would lose its way back to the coins.
- **`useSearchParams`.** Rejected: needs a Suspense boundary and breaks the existing test mocks.

## Consequences

A stats link opens a pre-filtered Collection, and a reload after the first change shows the unfiltered view. Reload before any change keeps the filter. The price-quantity brief now carries a pointer to this exception (R22 itself is unchanged for hand-set filters).
