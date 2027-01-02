# Shared progress is read from the database on every request, and the API caches only which sets are shared

- **Status:** Accepted
- **Date:** 2027-01-01
- **Source:** orchestrator run `run_20270101_222806` (let a set's owner share their progress)
- **Code:** `apps/api/src/sets/sets.service.ts`, `apps/api/src/public-cache/public-cache.service.ts`, `apps/api/src/sets/sets.controller.ts`

## Context

`GET /sets/public/:id/progress` ([2027-01-01-owner-progress-public-only-through-opt-in-route](2027-01-01-owner-progress-public-only-through-opt-in-route.md)) answers for anyone with the link, and an owner who turns "Show my progress" off must see that take effect on the next request. Anonymous public reads are otherwise served from API memory so that visits don't wake Neon ([2026-12-25-public-reads-served-from-api-memory](2026-12-25-public-reads-served-from-api-memory.md)). The answer changes with ownership, the set's coins, both per-set switches, coin data, and set and account deletion, and ownership writes don't clear the public cache.

## Decision

- The progress itself is never cached. Every answer comes from one `userSet.findFirst` with `where: { id, shareProgress: true }`.
- For an anonymous request with the cache on, `SetsService.getPublicProgress` first looks the id up in the ids of all shared sets, kept with `rememberPinned('sets:shared-ids', ['shared-sets'], …)`. An id that isn't there gets the 404 with no further query.
- `update()` invalidates the `shared-sets` tag whenever the request carries `shareProgress`, on or off. No other write clears it; `POST /cache/clear` drops it with everything else, and the entry expires after 24 hours like any other.
- A request with a token, or with `PUBLIC_CACHE=off`, skips the id list and runs the live query.
- The route sends `Cache-Control: no-store` on the 200 and the 404, and the web requests it with `cache: 'no-store'`.

## Alternatives considered

- **Cache each set's progress under its own tag.** It would need a clear after every ownership, set, coin and account write, and one missed write would show private data that is out of date.
- **Cache nothing.** Every anonymous visit to any collector's set, shared or not, would wake Neon.

## Consequences

- An out-of-date id can't expose anything, because the live query checks the switch again. Deleting a set or an account leaves a dead id in the list, and that query answers it with 404.
- Ownership, coin, set-content and circulation writes need no invalidation for this route.
- Each anonymous visit to a shared set costs one query and wakes Neon. So does each signed-in visit to any set. If shared links become popular, revisit this.
- A new write path that turns `shareProgress` on must invalidate `shared-sets`. Without that, and after a manual database change or on a second API instance, a newly shared set can answer 404 to anonymous visitors for up to 24 hours.
