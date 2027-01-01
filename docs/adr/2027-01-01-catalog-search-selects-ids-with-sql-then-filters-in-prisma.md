# The catalog runs the shared search as a raw SQL id query and keeps its filters, sorting and paging in Prisma

- **Status:** Accepted
- **Date:** 2027-01-01
- **Source:** orchestrator run `run_20270101_162136` (catalog search, pull request B)
- **Code:** `apps/api/src/catalog/catalog.service.ts`, `apps/api/src/catalog/coin-search.ts`

## Context

The shared matcher ([2027-01-01-catalog-and-quick-add-share-one-coin-search](2027-01-01-catalog-and-quick-add-share-one-coin-search.md)) is raw SQL, because Prisma's `contains` can't fold accents or match word starts that way. The catalog's filters, sort orders, paging, `total` and column list are a Prisma query, and all of them had to keep working.

## Decision

When `name` is not blank and can match something, `CatalogService` first runs `SELECT "id" FROM "Coin" WHERE <coinSearchWhere>` and then adds `id: { in: ids }` to its Prisma `where`, in place of the old `name: { contains }` clause. A search that `matchesNothing` returns an empty page without querying.

The id query applies no status or owner filter. The Prisma `where` still does that (`approved`, or the caller's own submissions), and `CATALOG_COIN_SELECT` or `SUBMITTED_COIN_SELECT` still decides which columns leave the API. Only `id` is read by the raw query.

## Alternatives considered

- **The whole list query in raw SQL.** It would re-implement the denomination filter, case-insensitive filters, `hideOwned`, three sort orders, paging and the column list, where the shared selects could drift.
- **Prisma `contains` for each word.** No accent folding or word-start matching.
- **Filtering the cached approved-coin snapshot in memory.** It would miss pending coins under `submittedByMe`, and signed-in reads don't use the cache.

## Consequences

- Filters, sorting, paging, the anonymous public cache and the column list are unchanged.
- A search costs one extra query that scans `Coin`, and passes an id list as large as the number of matches, at most the whole catalog (about 1,700 coins). A much larger catalog would be a reason to join the search into one query or add an index.
- `name` has no length limit on the catalog route (quick add caps `q` at 100 characters). Each word adds its own SQL parameters, so a text with thousands of words can exceed Postgres's parameter limit and fail. Capping the length is left for later.
