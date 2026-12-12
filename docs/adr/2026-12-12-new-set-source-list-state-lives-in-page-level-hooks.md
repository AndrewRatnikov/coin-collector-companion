# The `/sets/new` step 1 list state lives in two page-level hooks called by the route component

- **Status:** Accepted
- **Date:** 2026-12-12
- **Source:** orchestrator run `run_20261212_092734` (new set step 1 source lists, `docs/design/2026-12-12_new-set-source-lists.md`)
- **Code:** `apps/web/src/lib/hooks/use-checklist-list.ts`, `apps/web/src/lib/hooks/use-public-sets-list.ts`, `apps/web/src/app/sets/new/page.tsx`, `apps/web/src/components/set-new/checklist-picker.tsx`, `apps/web/src/components/set-new/public-set-picker.tsx`

## Context

Step 1 of `/sets/new` now has two real lists: checklists (searched, filtered, sorted and paged in the browser, 8 per page) and collectors' sets (paged by `GET /sets/public`, 20 per page). Search text, filter, sort and page must survive switching between the two source options and going to step 2 and back. The pickers unmount on both, so state kept inside them would be lost. The state must not go in the URL or storage.

## Decision

`page.tsx` calls `useChecklistList()` and `usePublicSetsList()` and passes the results to `SetNewStep1` and the pickers as props. The hooks hold the list state in React state only. The one local state, whether the phone preview sheet is open, stays in `checklist-picker.tsx` and resets when the picker unmounts.

## Alternatives considered

- All state inline in `page.tsx`. Lost: about 20 more state variables and handlers in a route file that also owns step 2.
- State inside the pickers. Lost: it is dropped on an option switch and on step 2.
- A context provider. Lost: [2026-11-10-set-page-sections-are-prop-only-components](2026-11-10-set-page-sections-are-prop-only-components.md) keeps sections prop-only.

## Consequences

- The pattern follows [2026-12-03-coin-swap-state-lives-in-a-page-level-hook](2026-12-03-coin-swap-state-lives-in-a-page-level-hook.md): the route owns the state, sections take props.
- Leaving `/sets/new` loses the list state.
- The public list's state logic now exists in `use-public-sets-list.ts` and in `/sets/public`; that page was out of scope and can adopt the hook later.
