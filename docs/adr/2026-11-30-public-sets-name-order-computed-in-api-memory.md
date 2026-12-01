# Public sets "Name A-Z" is ordered in the API's memory, then the page is fetched by id

- **Status:** Accepted
- **Date:** 2026-11-30
- **Source:** orchestrator run `run_20261130_224602` (search, filter, sort and pagination for the sets lists; the mechanism was the Architect's choice)
- **Code:** `apps/api/src/sets/sets.service.ts`

## Context

`GET /sets/public?sort=name_asc` must be case-insensitive whatever the database collation, and must match the Name A-Z order of the canonical checklists page, which uses `localeCompare`. Prisma's `orderBy: { name: 'asc' }` follows the database collation, which can put "Zebra" before "apple".

## Decision

For `name_asc` only, `SetsService.findAllPublic` runs two steps instead of one `skip`/`take` query:

1. `findMany({ where, select: { id, name, createdAt } })` reads every matching row.
2. The rows are sorted in Node with `name.localeCompare(other, 'en', { sensitivity: 'base' })`, then `createdAt` descending, then `id` ascending, and sliced to the requested page.
3. If the slice is empty the result is `[]` and no second query runs. Otherwise `findMany({ where: { id: { in: pageIds } }, include: { _count } })` loads the page rows, which are put back into `pageIds` order. If a set was deleted between the two queries, its id is skipped instead of failing.

`newest` and `coins_desc` still use one database-ordered `findMany` with `skip` and `take`.

## Alternatives considered

- **Prisma `orderBy: { name: 'asc' }`:** rejected. It depends on the database collation.
- **Raw SQL `ORDER BY lower(name)`:** rejected. It duplicates the filter logic in SQL, cannot be tested against the mocked Prisma, and orders punctuation differently from `localeCompare`.
- **An indexed lower-cased name column:** rejected. It needs a schema change and migration, which were out of scope.

## Consequences

The order matches the canonical page for ASCII names and does not depend on the database. A `name_asc` request reads every matching row's id, name and date, so its cost grows with the number of public sets. That is fine at hundreds to a few thousand sets; beyond that, move to an index or raw SQL. A page can be one row short if a set is deleted between the two queries.
