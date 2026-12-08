# The set page's new-coins panel is a self-contained component that owns its query, keyed under `['user-sets']`, and the page only gates its mount

- **Status:** Accepted
- **Date:** 2026-12-07
- **Source:** orchestrator run `run_20261207_224401` (set sync, `docs/backlog_set-sync.md` items 2.1 and 2.2)
- **Code:** `apps/web/src/components/sets/set-source-updates-panel.tsx`, `apps/web/src/lib/hooks/use-set-source-updates.ts`, `apps/web/src/app/sets/[id]/page.tsx`

## Context

`/sets/[id]` gains a panel, "N new coins in *Source*", with Add all and Review, for an owned clone. It must never block or break the page: while loading, on error and when there is nothing new it shows nothing. [2026-11-10-set-page-sections-are-prop-only-components](2026-11-10-set-page-sections-are-prop-only-components.md) keeps every data hook and handler in `page.tsx` and its sections in `components/set-page/` prop-only. Following that literally would add the query, the mutation and the review and error state to `page.tsx` (already over 500 lines). Every one of the ten set-page tests factory-mocks `use-user-sets` and renders without a `QueryClientProvider`, so each would need new hook mocks.

## Decision

- `SetSourceUpdatesPanel` lives in `components/sets/` (where `AddCoinsSheet`, another stateful widget mounted by the page, already lives), not in `components/set-page/`. It calls `useSetSourceUpdates` and `useApplySetSourceUpdates` itself and owns its review-open and failed state. It returns `null` while loading, on a query error, for `source: null` and for an empty list.
- `page.tsx` adds one line under the header: `{isOwner && hasSource && <SetSourceUpdatesPanel setId={id} />}`, where `hasSource` is `clonedFromCanonicalId != null || clonedFromUserSetId != null`. It passes no data or callbacks.
- The hooks live in a new `lib/hooks/use-set-source-updates.ts`. The query key is `['user-sets', setId, 'source-updates']`, so every existing `['user-sets']` invalidation (manual coin edits through `usePatchSetCoins`, the ownership mutations) refetches the list. `key[2]` isn't `'gaps'`, so the optimistic gap patching doesn't touch it.
- On success the mutation writes the response into that key and invalidates `['user-sets']` and `['public-sets', setId]`, so the coin list and completion % update. On error it invalidates the source-updates key to refetch the current list. The `set_source_updates_applied` analytics event is sent by the panel, not the hook.
- The six existing page tests whose fixture is an owned clone stub the panel with one line, `vi.mock('@/components/sets/set-source-updates-panel', () => ({ SetSourceUpdatesPanel: () => null }))`. Page-level panel behaviour is tested in `apps/web/src/app/sets/[id]/source-updates.test.tsx`.

## Alternatives considered

- **Hooks in `page.tsx` with a prop-only section in `components/set-page/`.** Lost: every set-page test would need new hook mocks, and the page would grow further for a widget that must stay independent of it.
- **A query key outside `['user-sets']`.** Lost: a manual coin add or remove wouldn't refresh the panel without also changing `usePatchSetCoins`.

## Consequences

- A failure or an empty list in the panel can't affect the rest of the page, and the change to existing tests is one stub line in six files.
- The prop-only rule for `components/set-page/` stands. Stateful widgets the page mounts belong in `components/sets/` with their own hooks; this is the second, after `AddCoinsSheet`.
- Every ownership toggle on an owned clone's page also refetches the source-updates list (one owner-only query). This was accepted.
- No render fixture reaches an owned clone with new coins, so the panel's look is checked by hand until one is added.
