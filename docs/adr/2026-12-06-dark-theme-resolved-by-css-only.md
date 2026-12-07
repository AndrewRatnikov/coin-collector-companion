# Dark theme is a second set of token values resolved by CSS alone, on screen only

- **Status:** Accepted
- **Date:** 2026-12-06
- **Source:** orchestrator run `run_20261206_215505` (implement `docs/design/2026-12-06_dark-theme.md`, Warm walnut dark theme)
- **Code:** `apps/web/src/app/globals.css`, `apps/web/src/app/design-tokens.test.ts`, `apps/web/src/app/print-styles.test.ts`, `apps/web/src/app/theme-colors.test.ts`

## Context

The web app shipped one fixed light theme; the only record of that choice was a test in `design-tokens.test.ts` asserting that the dark-mode media query was dropped. The dark theme had to cover every page, dialog, menu and toast, keep the light values unchanged, and keep print light. The design forbids Tailwind `dark:` variants. About 83 component files held hard-coded colours (`bg-white`, `text-red-600` and similar).

## Decision

Dark is a second set of values for the colour and shadow tokens, applied by CSS only. `globals.css` has two blocks with identical declarations, both inside `@media screen`: `:root[data-theme='dark']`, and `:root:not([data-theme='light'])` under `prefers-color-scheme: dark`. The existing light values in `@theme` are unchanged. Thirteen new tokens (`card`, `raised`, `on-accent`, `bar`, `on-bar`, `on-bar-muted`, `on-bar-accent`, `bar-line`, `lightbox-backdrop`, `danger-strong`, `on-danger`, `success`, `scrim`) have light and dark values. Because the blocks sit in `@media screen`, print never sees dark values; the `@media print` block also sets `color-scheme: light !important` so native controls print light.

Components never branch on theme: hard-coded colours under `apps/web/src/components` and `apps/web/src/app` moved to token classes. `theme-colors.test.ts` is a guard that fails if hard-coded colours return. Out of scope: `app/global-error.tsx` (it renders its own `<html>` outside the layout and stays unthemed), Google's sign-in colours, and the lightbox's white controls. Existing `transition-colors` classes are not suppressed during a switch.

The bars (select-mode bar, undo toast, add-coins footer below 900px) use the `bar` tokens, so they are never light in dark. The extra token `on-bar-accent` (light `#ffe3bf`, dark `#ecc887`) keeps the Undo link and bar focus outlines readable, because the accent ramp inverts in dark. This follows the PRD ruling that the bar tokens win over the design handoff table's "`raised` action bar and toast".

## Alternatives considered

- Tailwind `dark:` variants: forbidden by the design, and would put theme logic in every component.
- A `@media print` block repeating every light value: about 60 duplicated lines, and it would need higher specificity than `:root:not([data-theme='light'])`.
- An inline script setting `data-theme` before paint: unnecessary once "Match device" is expressed as no attribute plus a media query.

## Consequences

- A new colour must be a token with both values, or the guard test fails.
- "Match device" paints dark from the first byte and follows OS changes live, with no JavaScript.
- Light and dark must be edited in two identical blocks; a mismatch between them is a bug.
- The global error page stays light in dark mode. Revisit if it becomes common in practice.
- Missing album cards keep today's light structure and take their dark look only from the token values.
