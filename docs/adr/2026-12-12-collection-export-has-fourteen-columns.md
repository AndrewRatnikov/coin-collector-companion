# The collection export has fourteen columns, adding Quantity, Price paid, Currency and Notes

- **Status:** Accepted
- **Date:** 2026-12-12
- **Source:** orchestrator run `run_20261212_220243` (copies, total paid and a private note; the brief's R30 to R33, the user's decision)
- **Code:** `packages/shared/src/index.ts`, `apps/api/src/collection-import/collection-csv-roundtrip.spec.ts`
- **Supersedes:** [2026-11-11-collection-export-built-in-the-browser-round-trip-safe](2026-11-11-collection-export-built-in-the-browser-round-trip-safe.md) (only the fixed ten-column header; the rest stands)

## Context

The export is a backup that the CSV import reads back with no manual mapping. Copies, price, currency and notes are now part of a collection, so a backup without them loses data.

## Decision

`COLLECTION_CSV_HEADER` is now `Country,Denomination,Year,Mint mark,Variety,Grade,Series,Key date,Mintage,Owned since,Quantity,Price paid,Currency,Notes`: four columns appended to the old ten, built by the same browser-side `buildCollectionCsv`. The import maps them by itself, so the round trip holds, and the round-trip spec still runs the output through the real parser and matcher.

## Alternatives considered

- A separate details file: the aim is one file.

## Consequences

One known exception to the round trip: a note that itself starts with `'=`, `'+`, `'-` or `'@` loses that apostrophe, because the formula-injection prefix and the import's apostrophe stripping cannot tell it from a prefix. The export now contains private notes, so the file is as sensitive as the account. The old ADR's other consequences (coupling to import synonyms) still apply.
