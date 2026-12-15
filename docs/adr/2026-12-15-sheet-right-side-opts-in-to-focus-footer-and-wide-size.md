# `Sheet`'s right side can opt in to focus handling, a footer, a description and a wide size

- **Status:** Accepted
- **Date:** 2026-12-15
- **Source:** orchestrator run `run_20261215_071823` (report drawer, design brief `docs/design/2026-12-15_report-data-issue.md`)
- **Code:** `apps/web/src/components/ui/sheet.tsx`, `apps/web/src/components/reports/report-drawer.tsx`
- **Supersedes:** [2026-12-12-sheet-gets-a-bottom-side-with-focus-handling](2026-12-12-sheet-gets-a-bottom-side-with-focus-handling.md)

## Context

The earlier ADR kept the right side of `Sheet` free of focus handling, because the catalog's two right-side sheets use it. The report drawer opens from the right on desktop and needs a pinned footer, a description, a wider panel and a first-field focus target.

## Decision

`Sheet` gets optional props: `manageFocus`, `initialFocusRef`, `description`, and `size` (`'md'` default, `'lg'` for a 480px panel). `footer` now works on both sides. Focus is managed when `manageFocus` is true, and by default only when `side === 'bottom'`. Callers that pass none of the new props render and behave as before. `Sheet` keeps `initialFocusRef` in a ref updated by an effect, so a new ref object does not move focus again.

## Alternatives considered

- Focus handling always on for the right side. It would change the catalog's two right-side sheets.
- A separate drawer component. It would duplicate the overlay, Escape, scroll lock and transitions.

## Consequences

- Existing callers are unaffected. `Sheet` behaviour now depends on `side` and `manageFocus`.
- The right side can still gain focus handling by default later, but that would change the catalog's sheets.
