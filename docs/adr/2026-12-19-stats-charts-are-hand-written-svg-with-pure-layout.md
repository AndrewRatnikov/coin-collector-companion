# Stats charts are hand-written SVG with pure layout functions, not a chart library

- **Status:** Accepted
- **Date:** 2026-12-19
- **Source:** orchestrator run `run_20261219_180632` (implement the stats page brief; fixed by R4 of the brief)
- **Code:** `apps/web/src/components/stats/column-chart.tsx`, `apps/web/src/components/stats/chart-layout.ts`, `apps/web/src/components/stats/bar-list.tsx`

## Context

The stats page needs one chart type, a column chart, used for progress, issue years, set progress and spending, plus horizontal bar lists. Each chart must be a single labelled image, follow the brief's rules for which value labels show, and have a "Show as table" alternative.

## Decision

`ColumnChart` renders an `<svg role="img">`. All axis ticks, column geometry and label-fit decisions are computed by pure functions in `chart-layout.ts`, with no React and no DOM measurement. No chart dependency was added to `apps/web`. The left plot edge grows with the longest axis tick (minimum 40 units) so long money ticks are not cut off, and the highest column's label in the issue-year and spending charts is dropped when it would touch a neighbour (the `if-room` mode).

## Alternatives considered

- **A chart library.** Rejected: bundle weight, its own colours and tooltips, and harder to keep each chart to one labelled image.

## Consequences

Label and axis rules are tested as plain functions. Any new chart type (lines, pies) must be written by hand or this decision revisited. Layout details such as the growing left edge are ours to maintain.
