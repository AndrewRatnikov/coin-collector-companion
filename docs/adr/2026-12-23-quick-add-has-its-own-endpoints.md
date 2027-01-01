# Quick add searches, lists coin types and adds copies through its own endpoints, leaving `GET /catalog` and `PATCH /collection` unchanged

- **Status:** Superseded by [2027-01-01-catalog-and-quick-add-share-one-coin-search](2027-01-01-catalog-and-quick-add-share-one-coin-search.md) in part: the search matching rules; the separate endpoints stand
- **Date:** 2026-12-23
- **Source:** orchestrator run `run_20261223_071218` (Quick add; the task asked for this record, and `docs/design/2026-12-22_fast-coin-entry.md` sets the rules)
- **Code:** `apps/api/src/quick-add/quick-add.controller.ts`, `apps/api/src/quick-add/quick-add.service.ts`, `apps/api/src/quick-add/quick-add-search.ts`, `apps/api/src/collection/collection-additions.controller.ts`, `apps/api/src/collection/collection-additions.service.ts`, `packages/shared/src/index.ts`

## Context

Quick add needs a search that reads a year, a mint mark and words together, coin types with owned and total counts, and a way to add copies of one coin or a whole roll. The existing routes do something else. `GET /catalog` is public, and the web server renders and caches pages from it, and its `name` filter had to keep working. `PATCH /collection` sets coins owned or missing idempotently ([2026-10-17-bulk-ownership-endpoint](2026-10-17-bulk-ownership-endpoint.md)), while a roll must add to what is owned and never replace or lower it.

## Decision

All new routes need a signed-in user.

- `GET /quick-add/search?q=` (1 to 100 characters after trimming). A four-digit token is a year; `P`, `D`, `S`, `O`, `CC` or `W`, alone or joined to a year (`1921-D`, `1921d`), is a mint mark; anything else is a word that must start a word in the name, denomination, variety or country. Two years or two mint marks match nothing. `P` also matches coins with no mint mark, in every country. The response has `total`, the first 20 matches, the one year typed, and up to 20 `sameYear` coins when a year was typed and at most one coin matched.
- Result order: coins of the caller's 3 recent types first, then name, country, denomination, year, mint mark order (none, P, D, S, O, CC, W, others), variety, id.
- `GET /quick-add/types` returns every type (country, denomination and name) that has an approved coin, with `ownedCount`, `totalCount` and `byDesign`, plus the 3 recent ones by newest `ownedAt`. `GET /quick-add/types/coins?country=&denomination=&name=` returns one type's coins with the caller's copies, or 404.
- Visibility: search shows approved coins and the caller's own pending coins. Types and type coins use approved coins only.
- `POST /collection/additions` takes `{ id, items: [{ coinId, copies }] }` (1 to 1,000 different coins, 1 to 9,999 copies each) and adds in one transaction, all or nothing. It keeps `ownedAt`, grade, price, currency and note on existing rows. A coin that is neither approved nor the caller's own pending one is a 404; passing 9,999 copies is a 409, never trimmed.
- `POST /collection/additions/:id/undo` takes back one addition. Retry and Undo are described in [2026-12-23-quick-add-retry-and-undo-use-a-collection-addition-table](2026-12-23-quick-add-retry-and-undo-use-a-collection-addition-table.md).

The pure parsing and ordering rules are in `quick-add-search.ts`; contract types and mint mark order are in `packages/shared`.

## Alternatives considered

- **A `q` parameter on `GET /catalog`.** The route is public and cached, and these results are per user.
- **A `quantity` field on `PATCH /collection`.** That endpoint sets state; setting is the opposite of adding.
- **Routes under `/catalog/search`.** They would sit beside `GET /catalog/:id` and its UUID check.

## Consequences

- The existing name search and ownership writes are untouched. There are now two ways to search the catalog, with different matching rules, and two ways to change ownership.
- Each search reads the sort fields of every matching coin and sorts them in the API's memory before loading the first 20, and each search also queries the caller's owned types. This is acceptable for a catalog of about 1,700 coins.
- A query with no letters or digits (only punctuation) parses to no conditions and matches every visible coin.
- `GET /quick-add/types` returns the whole type list (34 types when this was planned), with no paging.
