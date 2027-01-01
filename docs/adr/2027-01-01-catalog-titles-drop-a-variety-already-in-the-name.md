# Catalog row titles carry the year and mint mark, and leave out a variety whose words are already in the coin's name

- **Status:** Accepted
- **Date:** 2027-01-01
- **Source:** orchestrator run `run_20270101_162136` (catalog search, pull request B; the user chose to drop a repeated variety when the PRD review raised it)
- **Code:** `apps/web/src/lib/catalog-view.ts` (`getCatalogRowText`), `apps/web/src/components/catalog/catalog-results-list.tsx`, `apps/web/src/lib/catalog-view.test.ts`

## Context

Search results had to be named in full ("1878-CC Morgan Dollar"), with no year or denomination written twice. Built literally as year, mint mark, variety, name, the two 1921 Philadelphia dollars, whose varieties "Morgan" and "Peace" exist to tell them apart ([2026-11-25-1921-philadelphia-dollars-told-apart-by-series-variety](2026-11-25-1921-philadelphia-dollars-told-apart-by-series-variety.md)), would read "1921 Morgan Morgan Dollar" and "1921 Peace Peace Dollar".

## Decision

`getCatalogRowText` builds the title, and the first rule that applies wins:

1. A design-series coin (`defaultSide` is `reverse`, variety not empty): `<design>, <year>[-<mint>]`.
2. A name that says more than country and denomination: `<year>[-<mint>] [<design>] <name>`. The design is left out, and off the second line, when all its words are whole words of the name, ignoring case.
3. Otherwise: `<denomination>, <year>[-<mint>]`, with the variety on the second line.

A year already in the design or name is removed from that text. The Year column is replaced by a Country column.

Only the catalog list changes. `getCoinName` ([2026-10-17-coin-name-from-one-shared-function](2026-10-17-coin-name-from-one-shared-function.md)), album cards and `packages/shared` are untouched.

## Alternatives considered

- **Keep the repeated variety.** "1921 Morgan Morgan Dollar" reads as a mistake.
- **Switch catalog rows to `getCoinName`.** It gives different titles, and changing it would change album and set cards.
- **Export the whole-word helpers from `packages/shared`.** It touches a shared package for a few small private functions.

## Consequences

- The "name says more than country and denomination" test now exists both in `getCoinName` and in `catalog-view.ts`, and a change to one has to be considered for the other.
- The same coin can be titled differently in the catalog and on an album card.
- Stripping the year can leave an odd title where a design names its own year ("UEFA Euro Final Tournament, 2012").
