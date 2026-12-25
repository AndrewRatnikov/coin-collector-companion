# Offline want-list data is kept in `localStorage`, one entry per account and list, cut down to the fields the list pages use

- **Status:** Accepted
- **Date:** 2026-12-25
- **Source:** orchestrator run `run_20261225_144813` (offline want lists, growth 5.4; the task asked for a per-account store with a format version and a limit of 20 sets)
- **Code:** `apps/web/src/lib/saved-lists.ts`, `apps/web/src/lib/hooks/use-saved-list.ts`, `apps/web/src/lib/request-failure.ts`

## Context

`/want-list` and `/sets/[id]/missing` must be readable with no signal, and their data must be gone from the device as soon as the user signs out, also offline. Sign-out is followed at once by a redirect to `/login`. The service worker holds no list data ([2026-12-25-service-worker-stores-only-want-list-page-shells](2026-12-25-service-worker-stores-only-want-list-page-shells.md)).

## Decision

- Keys are `ccc-saved-list:{accountId}:all` and `ccc-saved-list:{accountId}:{setId}`, holding `{ v, savedAt, openedAt, data }`. `v` is `SAVED_LIST_FORMAT` (1); another format, bad JSON or a wrong field reads as no copy.
- Only what the pages and their CSV use is stored: a reduced coin record, and for a set only the slots that are not owned or need an upgrade. On reading, the other `CatalogCoin` fields are filled with placeholders (no photos, nulls, `status: 'approved'`, an epoch date).
- The combined list and the 20 most recently opened sets are kept per account. A failed write leaves the previous copy. Nothing in the store throws.
- A copy is written only after every request of the page has fetched successfully since the page mounted, and only for the account that made the requests.
- What the page shows: a 4xx is the normal error, and a 404 on a set also deletes its copy. With no connection, no response, a 5xx or a request running over 5 seconds, the list on screen or the saved copy is shown with one line ("Offline" or "Couldn't refresh", and the saved time). With neither, the page says the list is not saved (offline or no response), shows the error (5xx) or keeps loading (slow). After no response or a 5xx it retries every 30 seconds while visible, on reconnect and on becoming visible.
- The list queries use `networkMode: 'always'`, so an offline request fails at once instead of pausing.

## Alternatives considered

- **IndexedDB.** Its asynchronous deletion can be cut off by the redirect to `/login`, and it needs more code; the larger quota is not needed for reduced copies.
- **The Cache API.** The task keeps list data out of the service worker.
- **Persisting the whole React Query cache.** It would store more than the lists.

## Consequences

- A field a list page or CSV starts to use must be added to both the stored shape and the reader, and `SAVED_LIST_FORMAT` bumped; otherwise it is silently empty offline. Bumping it drops existing copies until each list is opened online again.
- `localStorage` holds about 5 MB per origin, so a very large set of lists can fail to save.
- Signing in to another account without signing out leaves the first account's copies on the device. They are not shown to the other account, and go when the first one signs out there.
- An installed app on iPhone has its own storage, so the user signs in there and opens each list once while online.
