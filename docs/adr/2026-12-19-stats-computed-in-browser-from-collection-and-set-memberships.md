# The stats page computes everything in the browser from the cached collection and one ids-only endpoint

- **Status:** Accepted
- **Date:** 2026-12-19
- **Source:** orchestrator run `run_20261219_180632` (implement the stats page brief; the approach is fixed by R4 of the brief)
- **Code:** `apps/web/src/app/dashboard/stats/page.tsx`, `apps/web/src/components/stats/stats-math.ts`, `apps/api/src/sets/sets.service.ts`, `apps/api/src/sets/sets.controller.ts`, `packages/shared/src/index.ts`

## Context

`/dashboard/stats` shows progress over time, breakdowns and spending. Most inputs are already in the cached `GET /collection` response. Only set progress needs more: which coins each of the user's sets holds. Calendar days (what counts as "this year", which day a coin was added) depend on the browser's time zone. The page is a first version and may be removed.

## Decision

All statistics are pure functions in `stats-math.ts`, called from the route with `useCollection()` and the new `useSetMemberships()`. `now` is a parameter, never read inside the module. The new endpoint `GET /sets/memberships` (authenticated, no parameters) returns `SetMembership[]` (`id`, `name`, `minGrade`, `coinIds`). `SetsService.getMemberships` makes one `userSet.findMany` with a nested `select`, so the query count does not grow with the number of sets. The query key is `['user-sets', 'memberships']`, so existing set and ownership mutations already invalidate it.

## Alternatives considered

- **A server stats endpoint.** Rejected: day boundaries need the browser's time zone, and the rules would live in the API for a page that may be removed.
- **`GET /sets/:id/gaps` per set.** Rejected: requests grow with the number of sets.

## Consequences

The page costs one extra small request and no new server logic beyond the read. The statistics are unit-testable without a browser or database. Removing the page means deleting `components/stats/`, the route, the copy area and the endpoint. Large collections are computed on the client on every load (memoised); revisit if that becomes slow.
