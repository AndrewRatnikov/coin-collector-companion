# Quick add search ignores case and accents with a letter map in SQL, without the `unaccent` extension

- **Status:** Superseded by [2027-01-01-catalog-and-quick-add-share-one-coin-search](2027-01-01-catalog-and-quick-add-share-one-coin-search.md) in part: where the search code lives and its TypeScript twin; the letter map in SQL stands
- **Date:** 2026-12-23
- **Source:** orchestrator run `run_20261223_071218` (Quick add; the PRD's open question on ignoring accents without a database change)
- **Code:** `apps/api/src/quick-add/quick-add-search.ts`, `apps/api/src/quick-add/quick-add.service.ts`

## Context

The search must ignore case and accents. The only database change the task allowed was one that safe retry needs, so an extension or a stored folded column was ruled out.

## Decision

- `FOLD_FROM` and `FOLD_TO` in `quick-add-search.ts` are two strings of equal length that map accented letters, upper and lower case, to `a` to `z`. Upper case is listed because Postgres `lower()` may leave non-ASCII letters unchanged under a C collation.
- The query folds `name`, `denomination`, `variety` and `country` with `regexp_replace(translate(lower(column), FOLD_FROM, FOLD_TO), '[^a-z0-9]+', ' ', 'g')`, joins them with spaces, and requires `LIKE '% word%'` for each word. Words are passed as parameters and contain only `a-z0-9`.
- The query text is folded in TypeScript by `foldSearchText`, which applies the same map and then strips remaining combining marks.

## Alternatives considered

- **`CREATE EXTENSION unaccent`.** A database change the task did not allow for this.
- **A stored folded column.** Also a schema change.
- **Loading every coin into memory on each keystroke.** The catalog grows with every import.

## Consequences

- No migration and no extension, but the search cannot use an index. A trigram index can come later if the catalog outgrows the scan.
- A letter that is not in the map is treated as a separator in stored text. The SQL side does no Unicode decomposition, so a new language or script in the catalog means extending the map.
- `coinMatchesWords` is a TypeScript copy of the matching rule for tests. The service does not call it, so a change to the SQL has to be made there too.
