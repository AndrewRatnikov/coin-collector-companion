# My sets filters by status and name in the browser over the list it already loads

- **Status:** Accepted
- **Date:** 2026-11-29
- **Source:** orchestrator run `run_20261129_232630` (My sets compact list; the brief and PRD ruled out any API change)
- **Code:** `apps/web/src/lib/my-sets.ts`, `apps/web/src/app/dashboard/page.tsx`, `apps/web/src/components/dashboard/set-row.tsx`

## Context

The `/dashboard` page gained a name search and four status chips (All, In progress, Complete, Empty), each showing a count. `GET /sets` already returns every set the user has, with `ownedCount` and `totalCount` on each item, so status can be derived from data the page holds. The brief ruled out API and `packages/shared` changes. The chip counts must stay correct while the search text changes.

## Decision

Filtering runs in the browser through pure helpers in `apps/web/src/lib/my-sets.ts`:

- `getMySetStatus`: `totalCount === 0` is `empty`, `ownedCount >= totalCount` is `complete`, anything else is `in-progress`. A set with coins and none owned is therefore In progress, as in `closestGroup`.
- `countMySetsByStatus`: `all` plus one count per status, over all sets.
- `filterMySets(sets, filter, query, nameOf)`: keeps sets matching the chip, then those whose locale-resolved name contains the trimmed query. Matching is a substring of the whole query, with both sides normalized by NFD, stripping combining marks and lowercasing, so "coleccion" matches "Colección". It returns a new array in input order.

The page derives `sortMySets(filterMySets(...), sort)`: chip, then search, then sort. Search text and chip live in page-local `useState` only (no URL, storage or router), so they reset when the page remounts, including after the delete redirect from a set page.

## Alternatives considered

- **`?q=&status=` on `GET /sets`:** rejected. It is an API change the brief ruled out, it sends a request per keystroke, and the chip counts would need a second endpoint or extra fields.
- **`localeCompare` with `sensitivity: 'base'`:** rejected. It compares whole strings and cannot do substring search.
- **Word-by-word or prefix matching:** rejected by the PRD.
- **Keeping state across the delete redirect (sessionStorage or URL params):** rejected by the PRD and the brief. The brief's line that a delete keeps the current search and chip is not met.

## Consequences

The status and matching rules sit in one tested module, and counts and rows always come from the same loaded list. This follows [2026-10-19-collection-filtered-and-grouped-on-client](2026-10-19-collection-filtered-and-grouped-on-client.md). It holds only while a user's set list is small enough to load whole; a paginated `GET /sets` would force the filter server-side. Search and chip are lost after deleting a set. A new status or a different name match rule means changing this module and its tests.
