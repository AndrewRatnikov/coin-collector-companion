# Import confirm takes optional details per coin and per submission, writes them in one set-based update, and only overwrites

- **Status:** Accepted
- **Date:** 2026-12-12
- **Source:** orchestrator run `run_20261212_220243` (copies, total paid and a private note; the brief's R35, R36, R38 and R40 for the rules, the Architect for the write)
- **Code:** `apps/api/src/collection-import/collection-import.service.ts`, `apps/api/src/collection-import/import-details.ts`, `apps/api/src/collection-import/dto/confirm-import.dto.ts`, `apps/api/src/configure-app.ts`, `packages/shared/src/index.ts`
- **Supersedes:** [2026-12-11-import-confirm-creates-own-pending-coins-in-one-transaction](2026-12-11-import-confirm-creates-own-pending-coins-in-one-transaction.md) (the confirm payload and write; the lock, cap and submission rules stand)

## Context

The export now carries quantity, price, currency and notes, so the import must read them back. A confirm can hold up to 2,000 coins. Stored prices and notes are private and must not appear in import responses.

## Decision

- `ConfirmImportDto` gains optional `details` per coin id, and each submission can carry the same four values. The import overwrites a stored value with a file value and never clears one: absent, empty and `null` all mean "leave it", for all four fields (recorded in `deviations.md`, not only the note).
- The writes are one set-based statement, `UPDATE "Ownership" ... FROM jsonb_to_recordset(...)` with `COALESCE`, inside the existing transaction. A transaction that writes details gets the 20 s timeout, including a confirm with details but no grades and no submissions, which used to run without a transaction. Without details the calls are unchanged.
- The browser works out which coins "will change" by comparing the file to its own loaded collection. The server does not compare and the preview returns no stored values. The notice and row marks show only when at least one detail column is mapped.
- Only the import confirm path accepts 5 MB of JSON: `configure-app.ts` registers a path-scoped `json` parser with `limit: '5mb'` before the global `1mb` one.

## Alternatives considered

- One Prisma update per coin: up to 2,000 round trips in one transaction.
- Comparing on the server and returning a changed count: the brief puts the comparison in the browser, and the preview must not return stored values.
- Raising the global body limit to 5 MB: bodies are parsed before authentication, so sign-in and every public route would accept 5 MB, which strains a free-tier instance.

## Consequences

The write stays inside the transaction and its timeout. Because the import never clears, the only way to remove a price or note is the coin's own form. The raw SQL must be kept in step with the four column names. The 5 MB parser is matched by path, so a renamed confirm route must update it.
