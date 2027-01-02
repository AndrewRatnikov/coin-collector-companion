# The browser keeps a set owner's shared progress in component state, outside TanStack Query

- **Status:** Accepted
- **Date:** 2027-01-01
- **Source:** orchestrator run `run_20270101_222806` (let a set's owner share their progress)
- **Code:** `apps/web/src/lib/hooks/use-owner-progress.ts`, `apps/web/src/lib/public-sets-api.ts`, `apps/web/src/components/sets/public-set-detail-view.tsx`

## Context

The owner can turn sharing off at any time ([2027-01-01-owner-progress-public-only-through-opt-in-route](2027-01-01-owner-progress-public-only-through-opt-in-route.md)), so a result from an earlier visit must never be shown again, not even while a new request runs. The progress must also stay out of the server-rendered HTML, the metadata and the JSON-LD.

## Decision

- `useOwnerProgress(setId)` holds the result in `useState` and loads it in `useEffect`, with `cache: 'no-store'`.
- It returns `null` while loading, after any failure (nothing is reported), and for a result that belongs to another `setId`. A late answer to an older request is ignored.
- A page restored from the back/forward cache (`pageshow` with `persisted`) drops the result and asks again.
- Nothing else on the public page waits for the request.

## Alternatives considered

- **A TanStack Query with `gcTime: 0` and `staleTime: 0`.** It can still show a cached result while it refetches.

## Consequences

- This departs from the web app's usual data loading on purpose. Moving it into React Query would bring back the risk of showing progress the owner has stopped sharing.
- The hook has none of the library's retries or shared requests. A failed load looks the same as sharing being off until the page is opened again.
- The coin list comes from Next's data cache and can be older than the progress: a card with no entry gets no owner mark, and an entry with no card is ignored.
