# Existing coin photos are classified into obverse or reverse by a persistent SQL function that mirrors `detectSide`

- **Status:** Accepted
- **Date:** 2026-12-03
- **Source:** orchestrator run `run_20261203_215929` (two-sided coins, `docs/design/2026-12-03_two-sided-coins.md`; spec gap: the PRD required the classification in SQL plus a test proving it equals `detectSide`)
- **Code:** `apps/api/prisma/migrations/20261203230000_add_coin_sides/migration.sql`, `scripts/import-catalog/lib/image-match.ts`, `apps/api/test/coin-photos.e2e-spec.ts`

## Context

Existing coins have one photo each. The migration has to copy it to the obverse or the reverse column, so production is correct right after `migrate deploy` with no manual backfill. The catalog import already decides the side from the Commons file name with `detectSide`, and the SQL must agree with it. The one existing obverse file name starts with an uppercase Cyrillic letter, so lowercasing must not depend on the database locale.

## Decision

The migration creates `coin_image_side(url text)` in plpgsql (`IMMUTABLE STRICT`). It takes the last path segment without query or fragment, percent-decodes it as UTF-8 (leaving it as is when decoding fails, as `decodeURIComponent` throws), applies NFKC, lowercases and splits on non-alphanumerics using `COLLATE "und-x-icu"`, strips apostrophes, and matches the same obverse and reverse token lists. It returns `obverse`, `reverse`, `both` or `unknown`. The migration copies photo, source and licence to the obverse columns when the result is `obverse`, and to the reverse columns for every other result. The function stays in the database. An e2e test runs it against every fixture URL and compares it with `detectSide`.

## Alternatives considered

- An inline expression in the UPDATE. Lost: no test can execute it.
- A temporary `pg_temp` function. Lost: a test cannot reach it outside the migration session.
- A TypeScript backfill script. Lost: it is a manual production step.

## Consequences

- The real migration code is tested against the real `detectSide`. Any change to `detectSide` token lists does not change already-migrated rows, and the SQL copy must be updated by hand if the lists are changed before the migration is applied.
- `und-x-icu` must exist in the database; it does in `postgres:16-alpine` and Neon.
- Photos that are `both` or `unknown` end up as the reverse. Prisma's drift check ignores functions; the contract run must drop `coin_image_side`.

## Update (2026-12-25)

The contract step is done: migration `20261225180000_drop_old_coin_photo_columns` drops `coin_image_side` together with the old photo columns. The e2e tests that compared it with `detectSide` are removed; `detectSide` itself stays, for the catalog import.
