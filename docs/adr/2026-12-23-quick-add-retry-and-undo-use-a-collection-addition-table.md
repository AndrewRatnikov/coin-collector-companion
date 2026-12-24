# Safe retry and exact Undo for Quick add rest on a `CollectionAddition` table keyed by a UUID the client generates

- **Status:** Accepted
- **Date:** 2026-12-23
- **Source:** orchestrator run `run_20261223_071218` (Quick add; the brief requires safe retry and leaves the method to the Architect)
- **Code:** `apps/api/src/collection/collection-additions.service.ts`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261223120000_add_collection_addition/migration.sql`, `apps/web/src/components/quick-add/quick-add-roll.tsx`, `apps/web/src/components/quick-add/quick-add-one-coin.tsx`

## Context

Adding copies is not idempotent, so a save whose response is lost cannot simply be sent again. `apiFetch` already repeats a timed-out or failed fetch once by itself, including a POST. "Try again" must never add twice, and Undo must take back exactly what one save added. The task allowed a database change only if safe retry needed it.

## Decision

- A new table `CollectionAddition` holds `id` (the client's UUID v4), `userId`, `items` (JSON, `[{ coinId, added, wasOwned }]`), `createdAt` and `undoneAt`. Account deletion removes the rows by cascade. The migration only adds.
- A save inserts the addition row first, in the same transaction as the ownership writes. A repeat of the id waits on the primary key, then gets the stored result with `replayed: true` and adds nothing. The same id with different coins or copies, or another user's id, is a 422. A save that failed rolled its row back, so its id can be used again.
- A repeat of an addition that was since undone adds nothing either.
- Undo locks the addition row, so repeating it takes nothing back twice. A coin owned before loses the added copies but never goes below 1. A coin that was new is deleted; if it now has a grade, price, note or more copies than were added, the API answers 409 unless `removeDetails` is true. The server makes this check because only it sees the current row. The one-coin Undo asks the user first; the roll's Undo always sends `removeDetails: true`.
- Each save deletes the caller's additions older than 30 days.
- In the roll, after an unknown outcome (lost connection, timeout, status 500 or above) the numbers are locked and "Try again" resends the identical request. After a 409 the numbers are lowered to what fits and the next Save uses a new id. This keeps one id equal to one payload.

## Alternatives considered

- **Compare-and-set on the expected "have" counts, no table.** After a lost response the client cannot tell its own success from a change made elsewhere, so a retry fails or double-adds.
- **An in-memory idempotency cache.** Lost on a Render restart, and wrong with more than one instance.
- **A hash of the payload as the key.** Two identical rolls entered on purpose would collapse into one.
- **Editable roll numbers after a failure.** The server would have to reconcile two payloads under one id, which could lower quantities.

## Consequences

- Retry protection lasts only while the client keeps the id. In the one-coin tab, changing the search text or leaving the tab drops a failed row; in the roll, discarding the numbers drops the request. A new tap or Save then has a new id and can add again if the first request did reach the server.
- After 30 days, once a later save has pruned the row, Undo answers 404 and the old id would be accepted as new.
- Undo does not know about later changes beyond the current row. The roll's Undo also deletes copies and details added afterwards to coins that were new in that roll.
- `wasOwned` comes from the rows that existed when the save locked them. Two simultaneous saves of the same unowned coin can both record `false`.
- The new routes need the migration to be applied first; the Render build does that ([2026-11-15-render-build-applies-migrations](2026-11-15-render-build-applies-migrations.md)).
