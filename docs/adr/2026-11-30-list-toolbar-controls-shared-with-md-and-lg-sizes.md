# List toolbar controls are shared components with an md size for My sets and an lg size for the browse lists

- **Status:** Accepted
- **Date:** 2026-11-30
- **Source:** orchestrator run `run_20261130_224602` (search, filter, sort and pagination for the sets lists; PRD criterion: extract the My sets toolbar without changing its look)
- **Code:** `apps/web/src/components/ui/list-toolbar.tsx`, `apps/web/src/app/dashboard/page.tsx`, `apps/web/src/app/sets/public/page.tsx`, `apps/web/src/components/sets/canonical-sets-list-view.tsx`

## Context

The My sets search field, chips and sort select were inline in `app/dashboard/page.tsx`. The canonical and public sets lists needed the same controls, in a larger 42px form.

## Decision

`components/ui/list-toolbar.tsx` exports `SearchField`, `FilterChipGroup`, `FilterChip` and `SortSelect`. `size="md"` (default) is the dashboard's existing classes; `size="lg"` is the 42px variant with a magnifier icon in the search field. Every `data-testid` is a prop, so the literal ids stay in the page files. Colours use design tokens only. The three pages lay the controls out themselves, and the dashboard keeps its testids, refs and handlers.

`SearchField` always wraps the input in a div that takes `className`, so on the dashboard the width classes moved from the input to that wrapper.

## Alternatives considered

- **Copying the classes into each page:** rejected. Three copies would drift.
- **One `ListToolbar` component driven by a config:** rejected. The pages lay the controls out differently (chips inline on My sets, on their own row on the browse lists).

## Consequences

Later lists (collection, want list) can reuse the controls, and a change to chip or search styling happens once. The dashboard search is now a wrapper div around the input, which matters for any CSS or test that assumed a bare input in the toolbar row. A new variant needs a new size value, not a copy.
