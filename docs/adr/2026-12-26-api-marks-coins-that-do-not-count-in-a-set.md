# The API decides which coins count in a set and marks the others `notCounted`; the web only reads the mark

- **Status:** Accepted
- **Date:** 2026-12-26
- **Source:** orchestrator run `run_20261226_085325` ("Circulation coins only" switch on a user's set; the task fixed that the API decides)
- **Code:** `apps/api/src/sets/counted-coins.ts`, `apps/api/src/sets/sets.service.ts`, `apps/api/src/sets/want-list.ts`, `packages/shared/src/index.ts`, `apps/web/src/lib/not-counted.ts`, `apps/web/src/lib/ownership-cache.ts`

## Context

With "Circulation coins only" (`UserSet.circulationOnly`) on, a `Coin.collectorOnly` coin stays in the set but must not count, owned or not. Many places show a set's numbers (set page, dashboard, `/sets/summary`, combined want list, missing page and its print and CSV, stats, offline copies), some are updated optimistically in the browser, and with the switch off every number had to stay as before.

## Decision

- The rule is `circulationOnly === true && coin.collectorOnly === true` (`isNotCounted`). `GET /sets/summary` states the same rule as a Prisma filter. Each set follows its own switch, so a coin is still wanted if another of the user's sets counts it.
- In `GET /sets/:id/gaps` a coin that does not count stays in `slots` with `notCounted: true` and, in a set with a minimum grade, `needsUpgrade: false`. `ownedCount`, `totalCount`, `completionPercent` and `upgradeCount` cover counted slots only.
- New fields exist only where they apply. `notCounted` is absent from counted slots. The gap view has `circulationOnly` only for the set's owner, and `notCountedCount` only when it is true. `GET /sets` items have `notCountedCount`, and `GET /sets/memberships` has `notCountedCoinIds`, only for sets with the switch on. `coinIds` stays complete.
- The web never derives the mark from `collectorOnly` and the switch. Optimistic updates (`ownership-cache.ts`, `set-page.ts`) recount only slots without `notCounted`.
- `totalCount === 0` with `notCountedCount > 0` means the set holds coins but none counts. The web shows an explanation, not 0% or "complete".
- Places that mean the whole set recount every slot (`withEverySlotCounted`): the set's delete dialog and the public set page. Money spent on a set in stats also covers every coin.
- `SAVED_LIST_FORMAT` is 2. A saved set list drops coins that do not count and keeps `notCountedCount`, so an offline copy of a set where nothing counts does not read as complete.

## Alternatives considered

- **Always send `notCounted: false` and `notCountedCount: 0`.** It makes "switch off" look like "nothing left out" and changes the responses of sets that never use the switch. The same reasoning as [2026-11-02-grade-gap-fields-conditional-on-min-grade](2026-11-02-grade-gap-fields-conditional-on-min-grade.md).
- **Let the web derive it from `collectorOnly` and the switch.** Two copies of the rule.
- **Keep saved lists at format 1.** An offline copy of a set where no coin counts would say the user owns every coin.

## Consequences

- A new place that counts a set's coins must apply the rule: in the API with `isNotCounted`, in the web with the helpers in `not-counted.ts`. `coinIds` or `slots.length` alone includes coins that do not count.
- The header of a set can show a smaller total than its delete dialog or its public page, which count every coin.
- Want lists saved on a device before this change are ignored until each is opened online again, as [2026-12-25-saved-want-lists-in-localstorage-per-account](2026-12-25-saved-want-lists-in-localstorage-per-account.md) requires for a format change.
