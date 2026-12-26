# A coin is marked collector only when a saved source says so, never from its mintage, and an ambiguous mark is left off

- **Status:** Accepted
- **Date:** 2026-12-26
- **Source:** orchestrator run `run_20261226_085325` ("Circulation coins only" switch; user's answer on the US count: "155: add 1973 and 1973-D")
- **Code:** `scripts/import-catalog/lib/specs.ts`, `scripts/import-catalog/lib/types.ts`, `scripts/import-catalog/fixtures/README.md`, `scripts/import-catalog/sources/Monety_ukrainskoi_hryvni.2026-12-26.json`, `apps/api/scripts/collector-only-fixtures.spec.ts`

## Context

The catalog had no record of which coins were never issued for circulation and were only sold to collectors. A wrong mark silently drops a coin the collector is looking for from their missing list; a missing mark only leaves the earlier behaviour. The task expected 153 US coins, and the saved Eisenhower article supported more.

## Decision

- `Coin.collectorOnly` (default false) is written only by the catalog import, from a fixture's per-coin `collectorOnly` or else its file-level value. Submitted and CSV-imported coins are never marked, and there is no form field for it.
- Every fixture that uses the field has a `collectorOnlySource` naming the saved API response, its revision and an exact quote from it. `collector-only-fixtures.spec.ts` pins the marked coins of every file and checks the citations.
- US, 155 coins: Presidential dollars 2012 and later (40), Sacagawea and Native American dollars 2002-2008 and 2012 and later (44), Susan B. Anthony 1981 (3), American Innovation (66), and the 1973 and 1973-D Eisenhower dollars (2).
- Ukraine, 35 coins: only the `**` cells (collector-set mintages) of Ukrainian Wikipedia's mintage tables, revision 49234678. `***` is a different mark.
- A `**` cell that matches two fixture coins marks neither. Ten cells are like this: 1 hryvnia 2013, and 10, 25 and 50 kopiyok of 2014, 2015 and 2016.

## Alternatives considered

- **Only the four US groups the task named (153).** It would leave out the two Eisenhower dollars the source says were struck for mint sets.
- **Also the 1976 Type I Philadelphia Eisenhower dollar (156).** One passing sentence says it was only in mint sets, but its mintage comes from the article's "Circulation strikes" list.
- **Mark both coins of an ambiguous `**` cell.** One of them may have circulated.
- **Infer the mark from a low mintage.** Ruled out by the task.

## Consequences

- Some coins that were in fact set-only still count, among them one coin behind each ambiguous cell, until a source says which.
- The Eisenhower article also says many 1973 and 1973-D dollars were later found in circulation; they are marked because they were struck for mint sets.
- `pnpm run generate` does not write `collectorOnly` or `collectorOnlySource`, so they must be added back by hand after regenerating a file.
- The switch is shown only for a set with a marked coin (or with the switch already on), so it stays hidden on production until the catalog import has run there.
- The coin page says these coins count as owned in every set "except sets that count circulation coins only", whatever the viewer's own switches are.
