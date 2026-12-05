# `defaultSide` reaches production through the migration for the 12 design-series coin groups; other coins use the obverse default

- **Status:** Accepted
- **Date:** 2026-12-03
- **Source:** orchestrator run `run_20261203_215929` (two-sided coins, `docs/design/2026-12-03_two-sided-coins.md`; PRD criteria 2 and 4: no production step beyond `migrate deploy`)
- **Code:** `apps/api/prisma/migrations/20261203230000_add_coin_sides/migration.sql`, `apps/api/scripts/coin-default-side-fixtures.spec.ts`, `scripts/import-catalog/lib/image.ts`, `scripts/import-catalog/fixtures/README.md`
- **Supersedes:** `docs/design/2026-12-03_two-sided-coins.md` "Scope outside the web app" ("Set `defaultSide` in each fixture"), for the obverse fixtures only

## Context

Design series (state quarters, presidential dollars, commemorative hryvnias) are recognised by their reverse, so they must open on it. The existing production rows need that value without a manual step.

## Decision

The migration sets `defaultSide = 'reverse'` for approved coins matching 12 (country, denomination, name) triples. Exactly the fixtures with a file-level `"defaultSide": "reverse"` carry the value; the import keeps writing it, so a later import is a no-op. All other fixtures omit it and rely on the `obverse` default. `coin-default-side-fixtures.spec.ts` checks the fixture list and the migration list match. `fixtures/README.md` tells authors to add the field by hand to a regenerated design-series file, because `pnpm run generate` does not write it.

## Alternatives considered

- Rely on a catalog-import re-run. Lost: a manual production step.
- Write `"defaultSide": "obverse"` into all 24 other fixtures. Lost: 24 large data files for the result the default already gives.

## Consequences

- Production is correct right after deploy.
- A new design series needs the fixture field and a migration row, or its default is obverse; the spec only covers the known 12.
