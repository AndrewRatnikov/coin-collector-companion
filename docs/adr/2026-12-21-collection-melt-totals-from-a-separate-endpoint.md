# Collection melt totals come from GET /collection/melt, and a missing price makes a total null

- **Status:** Accepted
- **Date:** 2026-12-21
- **Source:** orchestrator run `run_20261221_212338` (melt value for silver and gold coins; settled in the PRD, criterion 12, after the PRD review found the gap)
- **Code:** `apps/api/src/collection/collection.controller.ts`, `apps/api/src/collection/collection.service.ts`, `apps/api/src/melt/melt.ts`, `apps/web/src/lib/hooks/use-collection-melt.ts`

## Context

The collection page needs a total of metal value per metal, counting every copy. `GET /collection` returns a bare array, and the spec did not say how totals should be returned or what to do when one metal has no price.

## Decision

A new authenticated `GET /collection/melt` returns `CollectionMelt`: `silver` and `gold`, each `{ totalUsd, spot }`, and an overall `totalUsd`. It always covers the whole collection, not the page's filters. A metal's total is `0` when none is owned and `null` when some is owned but no price is stored; the overall total is `null` when either is. Amounts are summed unrounded and rounded once, so the overall total can differ by a cent from silver plus gold. `GET /collection` keeps its array shape.

## Alternatives considered

- Totals inside `GET /collection`: breaks the array shape and its consumers.
- Summing in the browser like the stats page: repeats the money rules in the client.
- A partial sum when a price is missing: understates the collection.

## Consequences

- Existing consumers keep working; a total is either complete or not shown.
- The page makes one more request.
- The totals ignore filters, so they can differ from the visible rows.
