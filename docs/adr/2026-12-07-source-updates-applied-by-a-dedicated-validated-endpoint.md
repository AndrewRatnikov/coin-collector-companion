# Source updates are applied by a dedicated owner-only `PATCH /sets/:id/source-updates` that accepts only ids in the current new-coins list

- **Status:** Accepted
- **Date:** 2026-12-07
- **Source:** orchestrator run `run_20261207_224401` (set sync, `docs/backlog_set-sync.md` Decisions 1, 2 and 5, item 1.5)
- **Code:** `apps/api/src/sets/sets.controller.ts`, `apps/api/src/sets/sets.service.ts`, `apps/api/src/sets/dto/apply-source-updates.dto.ts`, `packages/shared/src/index.ts`

## Context

The owner of a cloned set reviews the coins its source gained and adds them, all at once or one by one, or dismisses them. Nothing may change in the set without the owner's action, sync is add-only, and new coins go at the end in the source's order (no reordering, per CLAUDE.md). The existing `PATCH /sets/:id/coins` adds any coin id, positions them in the order sent, can't dismiss, and returns join rows rather than the remaining list.

## Decision

- A separate route, `PATCH /sets/:id/source-updates`, next to `GET /sets/:id/source-updates`. Both require auth, parse `:id` with `ParseUUIDPipe` and go through `getOwnedSetOrThrow` (404 unknown set, 403 someone else's).
- Body `ApplySourceUpdatesDto` / `ApplySetSourceUpdatesRequest`: `{ add?: string[]; dismiss?: string[] }`, each an optional array of v4 UUIDs. The DTO accepts `{}`; the service applies the other rules.
- Validation in `SetsService.applySourceUpdates`, in this order, each a 400 with nothing written: both arrays empty or absent (after de-duplication); an id in both arrays; then, inside the transaction, any id not in the current new-coins list as computed by `findSourceUpdates`.
- In one interactive transaction: `add` coins are appended at `max(position) + 1` (1 for an empty set), in the source's order whatever order they were sent in, with duplicates collapsed; each `dismiss` coin gets a `UserSetDismissedCoin` row. The response is the recomputed `SetSourceUpdates`.
- Nothing calls this automatically. The only caller is the panel's Add all, Add and Not for this set buttons.

## Alternatives considered

- **Reuse `PATCH /sets/:id/coins` for Add.** Lost: no dismiss, no check that the ids come from the source, the client's order would set positions, and the response is join rows, not the new list.
- **Silently drop ids that aren't in the list.** Lost: it hides stale-client bugs. Instead the endpoint rejects the whole request, and the web mutation refetches the list on any error.

## Consequences

- The endpoint can't be used to add arbitrary coins to a set, and positions always follow the source's order.
- The panel gets its new state from the response in one round trip (the web hook writes it into the query cache).
- A stale client (a double click on Add all, or a coin already added in another tab) gets a 400 for the whole request, not a partial apply. The web app shows an inline error and refetches the list.
- The validation reruns the new-coins query inside the transaction, so a PATCH costs that query twice (before and after the writes) plus the writes.
