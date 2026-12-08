# A cloned set's "not in this set" choices are rows in a new `UserSetDismissedCoin` table, written by dismissals and by manual removals

- **Status:** Accepted
- **Date:** 2026-12-07
- **Source:** orchestrator run `run_20261207_224401` (set sync, `docs/backlog_set-sync.md` Decision 3 and items 1.2, 1.6)
- **Code:** `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261207120000_add_user_set_dismissed_coin/migration.sql`, `apps/api/src/sets/sets.service.ts`

## Context

Set sync offers the owner of a cloned set the coins added to its source since the clone ([2026-12-07-source-new-coins-computed-by-anti-join-on-every-request](2026-12-07-source-new-coins-computed-by-anti-join-on-every-request.md)). "New" is derived from what is in the source and not in the copy. Before this run nothing distinguished a coin the source gained after the clone from a coin the owner had removed from the copy on purpose: both are "in the source, not in the copy". Without a record of the owner's choice, every coin they had removed would come back as new.

## Decision

- A new table, `UserSetDismissedCoin (userSetId, coinId, dismissedAt default now())`, primary key `(userSetId, coinId)`. The `userSet` relation is `onDelete: Cascade`; the `coin` relation keeps Prisma's default (`RESTRICT` in the migration), like `UserSetCoin`. Back-relations: `UserSet.dismissedCoins`, `Coin.userSetDismissals`.
- The migration `20261207120000_add_user_set_dismissed_coin` only creates the table, its primary key and two foreign keys, so it can be deployed before the code that uses it. No backfill.
- Rows are written in two places:
  - `PATCH /sets/:id/source-updates` with `dismiss` inserts a row per dismissed coin (`createMany`, `skipDuplicates`).
  - `PATCH /sets/:id/coins` with `remove`, **only when the set has a source** (`clonedFromCanonicalId` or `clonedFromUserSetId` non-null): in one transaction it reads which of the ids are actually in the set, deletes them, and inserts a dismissal row for each of those (`skipDuplicates`). Ids that weren't in the set get no row. On a set without a source, removal is the plain `deleteMany` it was before.
- Rows are deleted by `PATCH /sets/:id/coins` with `add`, on any set: inside the add transaction, `userSetDismissedCoin.deleteMany` for the added ids. Adding a coin by hand undoes an earlier "not in this set" choice.

## Alternatives considered

- **No record.** Lost: every coin the owner removed on purpose would be offered again as new.
- **A JSON or array column on `UserSet`.** Lost: no foreign-key integrity, no anti-join in the new-coins query, and awkward concurrent writes.
- **Backfilling rows for removals made before this shipped.** Lost: there is no history of past removals to backfill from.

## Consequences

- Coins removed from a clone before this shipped have no row, so they are offered once. The owner dismisses them and they don't come back. This was accepted in the backlog.
- A removal from a clone now costs one transaction with a read, a delete and an insert instead of one delete.
- Dismissals survive the source being deleted (the clone's FK goes to `null` and the rows stay, unused) and disappear with the set.
- The `coinId` FK is `RESTRICT`: deleting a `Coin` that has dismissal rows fails, as it already does for `UserSetCoin`. No code path deletes coins today; tests must delete sets before coins.
- Any new code path that removes coins from a user set must write dismissals the same way, or those coins will reappear as new.
