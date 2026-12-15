# `Sheet` gets an opt-in `bottom` side that manages focus, and the right side is unchanged

- **Status:** Superseded by [2026-12-15-sheet-right-side-opts-in-to-focus-footer-and-wide-size](2026-12-15-sheet-right-side-opts-in-to-focus-footer-and-wide-size.md)
- **Date:** 2026-12-12
- **Source:** orchestrator run `run_20261212_092734` (new set step 1 source lists, `docs/design/2026-12-12_new-set-source-lists.md`)
- **Code:** `apps/web/src/components/ui/sheet.tsx`, `apps/web/src/components/set-new/checklist-picker.tsx`, `apps/web/src/lib/hooks/use-media-query.ts`

## Context

On phones the checklist preview opens in a bottom sheet. `components/ui/sheet.tsx` only slid in from the right, and the catalog's two sheets use it with no focus handling. The task required those two to stay as they are.

## Decision

`Sheet` takes optional `side` (default `'right'`) and `footer`. With `side` omitted the DOM, classes and behaviour are as before. With `side="bottom"` the panel is a bottom-anchored dialog (`max-h-[90dvh]`, `translate-y` transition, `motion-reduce:transition-none`) with no title row, an absolute 44px close button first in DOM order, and a pinned footer. Only the bottom side moves focus to the close button on open, traps Tab inside the panel, and returns focus to the previously focused element on close.

The picker chooses between the side panel and the sheet in JavaScript with `useMediaQuery('(max-width: 899px)')`, so only one preview is in the DOM. It closes the sheet when the viewport crosses 900px.

## Alternatives considered

- Focus handling on both sides. Lost: the catalog's sheets would change behaviour.
- A separate bottom-sheet component. Lost: it would duplicate the overlay, Escape, scroll lock and transition.
- Reusing the Add coins focus-trap hook. Lost: a `ui` component would depend on a feature folder, and that hook listens while mounted, not only while open.

## Consequences

- Existing callers are unaffected, but `Sheet` now has two behaviours selected by `side`. Giving the right side focus handling later would be a visible change to the catalog.
- The focus trap is a small local helper (`trapTab` in `sheet.tsx`). `checkVisibility` is used when available; jsdom has none, so tests count every focusable.
- Layout (panel height, safe-area padding, 44px targets) is not testable in jsdom and was covered by the manual check list.
