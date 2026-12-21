# Metal content is stored as plain Float columns on Coin and returned by every catalog read

- **Status:** Accepted
- **Date:** 2026-12-21
- **Source:** orchestrator run `run_20261221_212338` (melt value for silver and gold coins; architect decision D4)
- **Code:** `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261221120000_add_melt_value/migration.sql`, `apps/api/src/catalog/catalog.service.ts`, `scripts/import-catalog/lib/metal.ts`

## Context

The task asked for numeric metal, purity and pure metal weight on the coin, filled by the catalog import, with existing data left intact. Coin reads share one select, `CATALOG_COIN_SELECT`, and some set reads include the whole coin.

## Decision

`Coin` gets `metal` (enum `CoinMetal`: silver, gold, none; NOT NULL, default `none`), `purity` (`Float?`) and `pureMetalOzt` (`Float?`, troy ounces). The migration is additive, so existing coins become `none`. Only the catalog import fills them; the three fields are in `CATALOG_COIN_SELECT`, so every catalog read returns them. `SpotPrice` is a separate table (`pricePerOztUsd` Decimal(12,4), index on `metal, fetchedAt`).

## Alternatives considered

- Decimal columns: the set reads that include the whole coin would send them as strings, unlike the existing Float spec columns.
- A separate select for the melt routes: against the one-select rule.

## Consequences

- Follows the existing spec columns; doubles are far more precise than the 4 decimals stored.
- User-submitted coins stay `none` until a fixture lists the same coin and the import fills it.
- Wrong values in `lib/metal.ts` change every melt value after the next import.
