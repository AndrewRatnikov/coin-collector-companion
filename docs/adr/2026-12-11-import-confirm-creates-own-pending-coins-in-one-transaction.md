# Import confirm takes optional `submissions` and creates pending coins and ownership in one transaction under a per-user lock

- **Status:** Superseded by [2026-12-12-import-confirm-writes-details-in-one-set-based-update](2026-12-12-import-confirm-writes-details-in-one-set-based-update.md)
- **Date:** 2026-12-11
- **Source:** orchestrator run `run_20261211_063437` (import own coins; backlog decisions 1, 2, 5 and 6 in `docs/backlog_import-own-coins.md`)
- **Code:** `apps/api/src/collection-import/collection-import.service.ts`, `apps/api/src/collection-import/dto/confirm-import.dto.ts`, `apps/api/src/collection-import/import-submissions.ts`, `apps/api/src/configure-app.ts`, `packages/shared/src/index.ts`
- **Supersedes:** [2026-11-04-csv-import-confirm-sets-grades](2026-11-04-csv-import-confirm-sets-grades.md) (only the confirm payload, "keeps `coinIds` and gains optional `grades`"; the rest stands)

## Context

Rows that match no catalog coin should become the user's own pending coins and count as owned at once. The API deploys before the web (ADR 2026-11-04), so an old web client sending no `submissions` must keep getting exactly today's database calls. Only identity facts may be stored from the uploaded file. A user may hold at most 1,000 pending coins, and simultaneous confirms must not exceed that.

## Decision

- `ConfirmImportDto` gains `submissions?` (at most `IMPORT_MAX_SUBMISSIONS` = 200). Each item has `line`, `country`, `denomination`, `year`, `mintMark`, `variety` and an optional `grade`; the global whitelist strips any other property. `coinIds` stays required, and may be `[]` only when at least one submission is sent.
- With no submissions (absent or `[]`) the service runs today's calls. The only change is that the id lookup also accepts the caller's own pending coins.
- With submissions, one interactive `$transaction` (20 s timeout) does, in order: `pg_advisory_xact_lock(hashtextextended(userId, 0))`; the id check; one lookup of existing coins by natural key (country and denomination case-insensitive); for each submission reuse an approved coin, reuse the caller's own pending coin, skip as `already_submitted` if anyone else's or a rejected coin holds the key, else create. Duplicate submissions in one request collapse to the lowest `line`.
- The pending cap is checked before any write: `pending + toCreate > MAX_PENDING_PER_USER` (1,000) throws 400 `IMPORT_TOO_MANY_PENDING`.
- New coins are written with one `createMany`, with ids from `randomUUID()`: identity facts, `name` = `<country> <denomination>`, `status: 'pending'`, `submittedByUserId`, `submittedAt` and `submissionSource: 'import'`. Ownership and grades follow in the same transaction. The response adds `submitted`, `ownedExisting` and `skipped`.
- A `P2002` on the natural key becomes 409, with nothing written and no retry.
- `configure-app.ts` raises the JSON body limit to 1 MB, because a full confirm no longer fits in Express's 100 kB default.

## Alternatives considered

- A separate submit endpoint: two requests, so no single transaction with ownership.
- SERIALIZABLE isolation for the cap: retries on serialization failures across unrelated rows.
- `SELECT ... FOR UPDATE` on the `User` row: blocks unrelated writes to that row.
- One `coin.create` per submission: up to 200 round trips inside the transaction.
- Retrying on `P2002`: more code for a rare race that a second confirm already resolves.

## Consequences

An old web keeps working against the new API. The lock serialises only one user's confirms that carry submissions. Two users submitting the same new coin at once can see a 409; re-confirming resolves it. Imported coins get a generated name and no other third-party data, so a reviewer sees identity facts only. Revisit the cap or the 200 limit if real files exceed them.
