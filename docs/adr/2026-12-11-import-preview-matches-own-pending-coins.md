# The import preview matches approved coins plus the caller's own pending coins, and prefills `parsed` from approved coins only

- **Status:** Accepted
- **Date:** 2026-12-11
- **Source:** orchestrator run `run_20261211_063437` (import own coins; backlog decision 4 in `docs/backlog_import-own-coins.md`)
- **Code:** `apps/api/src/collection-import/collection-import.service.ts`, `apps/api/src/collection-import/import-matcher.ts`, `apps/api/src/catalog/catalog.service.ts`, `packages/shared/src/index.ts`
- **Supersedes:** [2026-10-05-collection-import-preview-then-confirm](2026-10-05-collection-import-preview-then-confirm.md) (only "Pending submissions are not matchable, not even the user's own" and "All ids must be approved coins"; the rest stands)

## Context

Import can now turn unmatched rows into the user's own pending coins. If the preview still matched approved coins only, re-importing the same file would offer those rows as unmatched again and ask the user to add them a second time. Another user's pending coins, and any rejected coin, must stay invisible.

## Decision

- `preview` reads its snapshot with `CATALOG_COIN_SELECT` and a where clause of approved coins OR pending coins whose `submittedByUserId` is the caller. The matcher never sees any other coin.
- `CATALOG_COIN_SELECT` is unchanged and has neither `submissionSource` nor `submittedByUserId`, so the response exposes neither. `ImportCoinSummary` gains `status`.
- `CatalogSnapshotCoin.status` is optional in the matcher; absent means approved. The matcher stays pure.
- Every unmatched row carries `parsed` (raw country and denomination cells, year, mint mark, variety, and `country` / `denomination` resolved or `null`). The `country` and `denomination` values resolve against an index built from approved coins only, so every prefilled value is one `GET /catalog/facets` also lists.
- Confirm's id check follows the same rule: the ids sent in `coinIds` must be approved or the caller's own pending coins, otherwise 400 `IMPORT_UNKNOWN_COIN`.

## Alternatives considered

- Keep approved-only matching: re-imports would offer the user's own coins again, which is the defect this fixes.
- Resolve `parsed` against the whole snapshot: it would prefill values the facets endpoint does not list, so the combobox would show a "catalog" value that is not in the catalog list.

## Consequences

A re-import shows the user's own pending coins as matched, tagged by status, and marks them owned. The preview query has one more condition on `submittedByUserId`. A reviewer changing the select must keep `submissionSource` and `submittedByUserId` out of `CATALOG_COIN_SELECT`; the Verify block checks the first.
