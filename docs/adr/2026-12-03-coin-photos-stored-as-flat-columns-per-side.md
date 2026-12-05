# Coin photos are flat nullable columns per side, with a combined photo that counts only when no per-side photo exists

- **Status:** Accepted
- **Date:** 2026-12-03
- **Source:** orchestrator run `run_20261203_215929` (two-sided coins, `docs/design/2026-12-03_two-sided-coins.md`; the brief left names to the Architect)
- **Code:** `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261203230000_add_coin_sides/migration.sql`

## Context

A coin can have an obverse photo, a reverse photo, or one combined two-sided photo, each with its own source and licence (licence-gated by the catalog import), and a side to show first.

## Decision

`Coin` has `obverseImageUrl/Source/License`, `reverseImageUrl/Source/License` and `combinedImageUrl/Source/License` as nullable text columns, `combinedObverseHalf` (`CoinImageHalf`, `left` or `right`, default `left`) and `defaultSide` (`CoinSide`, default `obverse`). `CatalogCoin` mirrors them flat. When both per-side and combined photos exist (the import rejects such a fixture), the per-side photos win, so rendering stays deterministic.

## Alternatives considered

- A `CoinImage` table keyed by `(coinId, kind)`. Lost: every coin read would need a relation include and the API shape would nest.
- A JSON column. Lost: the licence-gated fields would be untyped.

## Consequences

- Smallest change to every read path, matching the existing `image*` style and `CATALOG_COIN_SELECT`.
- Nine photo columns on `Coin`; a new kind of photo means a migration.
- The enums keep `defaultSide` and the half valid in the database.
