# Removal responses return the deleted values, and Undo sends them back through the single-coin PATCH

- **Status:** Accepted
- **Date:** 2026-12-12
- **Source:** orchestrator run `run_20261212_220243` (copies, total paid and a private note; the brief's R25 and R26 for the contract, the Architect for where it lives)
- **Code:** `apps/api/src/collection/collection.service.ts`, `apps/web/src/lib/hooks/use-collection.ts`, `packages/shared/src/index.ts`

## Context

Un-owning deletes the ownership row, and with it the grade, copies, price and note. Undo used to only re-mark the coin owned, which would now silently lose those values.

## Decision

- The single-coin removal response carries `removed` (the deleted row's values, or `null` if there was none). The bulk removal response carries `removed` as a list, one entry per deleted row.
- `useSetOwnership` and `useBulkSetOwnership` accept a `restore` value (`OwnershipPatch`, or a list of entries for bulk) and send it with the re-own. Single-coin Undo is one `PATCH /collection/:coinId` with the values.
- The bulk endpoint never writes details. A bulk Undo re-owns through the bulk endpoint, then sends one single-coin PATCH per coin with values, one after another, with one refetch at the end. Coins whose restore fails are reported as `failedRestoreIds` and get a Retry on their card; if the whole bulk re-own fails, every restore entry is remembered as failed.
- Only the ownership change is optimistic in the bulk hook; the restored values arrive with the refetch.

## Alternatives considered

- A separate restore hook: a failed restore would need a second failed state on the same card.
- Restoring through the bulk endpoint: the brief says that endpoint never writes details.

## Consequences

A restore is a normal ownership write, so its pending and failed states are the ones the card already shows. The API allows 100 requests a minute per IP: undoing a Mark missing of more than about 95 coins that each had values gets 429s for the rest. Those coins are owned again but marked failed, each with its Retry. The removal response now contains private values, so it must stay owner-only.
