# A cloned set's "new coins" are computed by an anti-join against its source on every request, with no stored flag or sync timestamp

- **Status:** Accepted
- **Date:** 2026-12-07
- **Source:** orchestrator run `run_20261207_224401` (set sync, `docs/backlog_set-sync.md` Decisions 4, 6 and 7, item 1.4)
- **Code:** `apps/api/src/sets/sets.service.ts`, `packages/shared/src/index.ts`

## Context

A set cloned from a canonical set or another user's public set is an independent copy (PRD Requirements 11 and 18). Canonical checklists only grow (`apps/api/scripts/seed-canonical-sets.ts` never deletes), and a user-set source can change at any time. PRD Requirement 11a, added by this run, asks that the copy show the coins its source gained since the clone. The question was how to know which coins are "new". CLAUDE.md already forbids storing gaps as a flag; they are computed by an anti-join.

## Decision

`SetsService.findSourceUpdates` (used by `GET` and `PATCH /sets/:id/source-updates`) computes the list on every call:

- Source rows (`CanonicalSetCoin` for `clonedFromCanonicalId`, otherwise `UserSetCoin` of `clonedFromUserSetId`) whose coin has no `UserSetCoin` row in the copy (`userSetCoins: { none }`) and no `UserSetDismissedCoin` row for the copy (`userSetDismissals: { none }`).
- Limited to coins with `status: 'approved'`, or `status: 'pending'` and `submittedByUserId` = the caller. Another user's pending submission in their public set is never offered.
- Ordered by the source's `position` ascending, each coin selected with `CATALOG_COIN_SELECT`.
- The response is the shared `SetSourceUpdates`: `{ source: { type: 'canonical' | 'user', id, name } | null, coins: CatalogCoin[] }`. A blank set, or one whose source row no longer exists (the clone FKs are `SetNull`), returns `{ source: null, coins: [] }`.

Nothing is stored on the set: no "has updates" flag and no "last synced" timestamp.

## Alternatives considered

- **A `lastSyncedAt` timestamp compared with when source rows were created.** Lost: it misses coins depending on when they were added relative to the stamp, and source join rows carry no creation time.
- **A stored "has updates" flag.** Lost: every write path to a source, a copy or a dismissal would have to keep it current, the same problem that made the repo forbid stored gaps.

## Consequences

- The list can't go stale, and it works the same for canonical and user-set sources, whenever a coin was added.
- Each GET costs two queries (the source row and the filtered join rows). The web app asks only for an owned clone, so the cost lands only on the set page of a clone's owner.
- The list depends on the dismissal table being kept up to date ([2026-12-07-cloned-set-dismissals-recorded-in-their-own-table](2026-12-07-cloned-set-dismissals-recorded-in-their-own-table.md)); a coin removed without a dismissal row is offered again.
- Sync is add-only: a coin the source drops stays in the copy, and nothing is computed for it.
- No list endpoint (`GET /sets`, `GET /sets/summary`) shows a "has updates" count. Adding one would mean running this query per set or revisiting the decision.
