# GET /sets/public filters, sorts and counts on the server, and returns the origin counts with every page

- **Status:** Accepted
- **Date:** 2026-11-30
- **Source:** orchestrator run `run_20261130_224602` (search, filter, sort and pagination for the sets lists; the PRD review answers fixed `total` as the filtered count and `counts` as the field name)
- **Code:** `apps/api/src/sets/sets.service.ts`, `apps/api/src/sets/dto/find-public-sets-query.dto.ts`, `apps/api/src/sets/sets.controller.ts`, `packages/shared/src/index.ts`, `apps/web/src/app/sets/public/page.tsx`

## Context

`/sets/public` lists every public set and had no search, filter or sort. The list is paginated, so the browser cannot filter it. The page also needs origin chips (checklist, collector, blank) whose counts do not change with the search text, and page changes must not cost an extra request. The endpoint used to return `{ items, page, limit, total }` oldest first, with `total` the unfiltered count.

## Decision

`GET /sets/public` takes optional `q`, `origin` and `sort` next to `page` and `limit`:

- `q` is trimmed in the service; a non-empty value becomes `name: { contains: q, mode: 'insensitive' }`.
- `origin` is `checklist` (`clonedFromCanonicalId` not null), `collector` (`clonedFromUserSetId` not null) or `blank` (both null).
- `sort` is `newest` (default), `coins_desc` or `name_asc`. Ties fall back to `createdAt` descending, then `id` ascending. An unknown `origin` or `sort` fails the global `ValidationPipe` with 400.
- `total` is now the count after `q` and `origin`.
- A new `counts: { all, checklist, collector, blank }` field is returned on every response, from four extra `count` queries run in parallel with the page. It ignores `q` and `origin`; `all` is the unfiltered total.
- The default order changes from oldest first to newest first. This also changes the order of `sets/new` step 1; `sitemap.ts` does not depend on order.

The types (`PublicSetOrigin`, `PublicSetSort`, `PublicSetsQuery`, `PublicSetOriginCounts`, `PublicSetsResponse`) live in `packages/shared`. No schema change or migration. `coinCount` stays flat on each item.

## Alternatives considered

- **A separate `GET /sets/public/counts` endpoint:** rejected. It adds a request and a cache entry on first load for no gain.
- **Counts only on page 1:** rejected. The client would have to keep them across pages and filters.
- **Leaving `total` unfiltered:** rejected. The pager and "Showing x-y of z" need the match count.

## Consequences

The chips and the pager are driven by one response, and page changes need no second round trip. Every list request runs five count queries (one for `total`, four for `counts`); that is cheap at current volumes. Any client of `GET /sets/public` now sees `total` change meaning and the order change. Extends [2026-10-13-set-list-endpoints-return-flat-coin-count](2026-10-13-set-list-endpoints-return-flat-coin-count.md). Revisit the counts if the public set table grows enough that four unindexed counts per request hurt.
