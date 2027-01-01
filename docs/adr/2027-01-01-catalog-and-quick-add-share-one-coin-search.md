# The catalog and quick add use one coin search, in `apps/api/src/catalog/coin-search.ts`, with one set of matching rules

- **Status:** Accepted
- **Date:** 2027-01-01
- **Source:** orchestrator run `run_20270101_162136` (catalog search, pull request B; the task asked for the shared search and this record)
- **Code:** `apps/api/src/catalog/coin-search.ts`, `apps/api/src/catalog/catalog.service.ts`, `apps/api/src/quick-add/quick-add.service.ts`, `apps/api/src/quick-add/quick-add-search.ts`, `apps/api/test/catalog-search.e2e-spec.ts`
- **Supersedes:** in part, [2026-12-23-quick-add-has-its-own-endpoints](2026-12-23-quick-add-has-its-own-endpoints.md) (two search rule sets, and a punctuation-only query matching every coin; the separate endpoints stand) and [2026-12-23-quick-add-search-folds-accents-in-sql](2026-12-23-quick-add-search-folds-accents-in-sql.md) (where the code lives and the TypeScript twin; the letter map in SQL stands); `docs/system-design_v2.md` §3 (`name` as a substring match)

## Context

`GET /catalog?name=` looked only inside `Coin.name`, so "1909-S VDB" or "wheat penny" found nothing. Quick add already read years, mint marks and words, but its parser and SQL lived in `apps/api/src/quick-add/`. The task required one search for both, with the query parameter still called `name` so old links work.

## Decision

`coin-search.ts` holds the folding, `parseCoinSearch`, `matchesNothing` and `coinSearchWhere`. Both services use it, and every later coin text search must too. `quick-add-search.ts` keeps only quick add's result order and re-exports nothing from the shared module.

- **Tokens:** split at whitespace, then characters that are not letters or digits are trimmed from both ends. A four-digit token is a year. `P`, `D`, `S`, `O`, `CC` or `W`, alone or joined to a year with or without a hyphen, is a mint mark; `P` also matches coins with no mint mark.
- **Dotted initials:** two or more single letters separated by dots ("V.D.B.") match the joined letters at a word start, or the same letters as consecutive whole words.
- **Words:** folded to `a` to `z` and `0` to `9`, and each must start a word in `name`, `denomination`, `variety` or `country`. `penny` and `pennies` become `cent`; any other word of 4 or more characters loses one final `s`. The parser does this, so the SQL gets one normalised prefix per word.
- **Matching nothing:** two years, two mint marks, or no readable year, mint mark, word or initials (only Cyrillic or punctuation) match no coin, in both routes. A blank or missing catalog `name` applies no search filter.
- **Folding:** as before, `FOLD_FROM` and `FOLD_TO` are applied in SQL with `translate` and `regexp_replace`, with no `unaccent` extension and no stored column. The folded haystack now ends with a space, so whole words can be matched.
- **One matcher:** the TypeScript copy of the rule, `coinMatchesWords`, is removed. The SQL is tested against a real database in the API e2e specs.

## Alternatives considered

- **A new top-level `src/search/` folder.** A module folder for a few functions with no Nest module; the catalog already owns coin reads and quick add already imports from `catalog/`.
- **Leaving the parser in `quick-add/`.** The catalog would depend on a feature module.
- **Re-exporting the old names from `quick-add-search.ts`.** Two places to import the same thing.
- **Keeping and extending `coinMatchesWords`.** A second implementation that the service never called and that had to be kept in step by hand.
- **Handling plurals in SQL.** Each word would need `OR` variants, and the parsed result would no longer show what is searched.

## Consequences

- A change to a matching rule changes both routes, and through `GET /catalog` also the Add coins sheet and the import's coin picker.
- Quick add changed too: "1909-S," is now read as year and mint mark, plurals, penny and initials work, and a punctuation-only or Cyrillic query returns nothing instead of every visible coin.
- Mid-word text that the old catalog filter matched ("incoln") no longer does, and "cent" also matches words such as "Centennial". Both were accepted.
- Punctuation inside a token other than the year and mint mark hyphen ("1909,S") is not read as a joined year and mint mark, and initials typed with spaces ("V D B") are not joined.
- Plural handling is English only and crude. There is no typo, synonym (beyond penny) or Cyrillic matching, and no relevance ranking.
- The search still cannot use an index, and now also runs on a public route.
