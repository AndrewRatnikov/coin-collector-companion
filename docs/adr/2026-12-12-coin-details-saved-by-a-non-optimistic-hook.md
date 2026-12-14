# Coin details are saved by one non-optimistic hook, `useSaveCoinDetails`, which replaces `useSetGrade`

- **Status:** Accepted
- **Date:** 2026-12-12
- **Source:** orchestrator run `run_20261212_220243` (copies, total paid and a private note; the brief's R10 and R11, the user's decision)
- **Code:** `apps/web/src/lib/hooks/use-collection.ts`, `apps/web/src/lib/collection-api.ts`
- **Supersedes:** [2026-11-03-grade-saves-use-separate-optimistic-hook](2026-11-03-grade-saves-use-separate-optimistic-hook.md)

## Context

The grade had its own optimistic hook so its failures stayed apart from ownership failures. The coin page now has one "Your coin" form with grade, copies, price, currency and note and a single Save. Typed text, a note above all, must survive a failed save, and an optimistic write would show values the server may refuse.

## Decision

- `use-collection.ts` exports `useSaveCoinDetails`, and `useSetGrade` is gone. It calls `PATCH /collection/:coinId` with `{ owned: true, ...patch }` and changes no cache before the answer or on failure.
- On success it writes the server's values (via `ownershipValuesOf`) into every cached collection list and gap view, and remembers the last currency when the patch touched a price or currency and the saved coin has a price.
- It invalidates the caches on settle, after a failure too, like the other ownership hooks, and does not wait for the refetch.
- The form keeps its values until the API answers.

## Alternatives considered

- Keeping the optimistic grade save plus separate saves for the other fields: the brief asks for one Save, and typed text must survive a failure.

## Consequences

The separate-hook rule of the old ADR still holds in spirit: a write of a different kind gets its own hook on the shared cache helpers. The grade no longer changes instantly on selection; it changes when Save answers. Revisit if users find the wait on a slow API too long.
