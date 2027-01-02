# While an owner shares their progress, its totals follow their "Circulation coins only" switch

- **Status:** Accepted
- **Date:** 2027-01-01
- **Source:** orchestrator run `run_20270101_222806` (let a set's owner share their progress; the task asked for this exception)
- **Code:** `apps/api/src/sets/shared-progress.ts`, `apps/api/src/sets/counted-coins.ts`, `apps/api/src/sets/sets.service.ts`

## Context

[2026-12-26-circulation-switch-is-private-to-the-set-owner](2026-12-26-circulation-switch-is-private-to-the-set-owner.md) made the switch private: public responses never carry it, and other people's views count every coin. An owner who shares their progress would then show visitors different numbers from the ones they see on their own set page.

## Decision

- `GET /sets/public/:id/progress` applies the owner's `circulationOnly` through `isNotCounted` from `counted-coins.ts`. A collector-only coin is `notCounted` whether or not the owner has it, is left out of `ownedCount` and `totalCount`, and is counted in `notCountedCount`.
- The response never carries `circulationOnly` itself.
- This is the only exception to the 2026-12-26 decision, and it applies only while sharing is on. The rest of that decision stands: the public set responses strip the switch, and a signed-in visitor's own progress on the page still counts every coin.

## Alternatives considered

- **Count every coin, as the rest of the public page does.** Visitors would see different totals from the owner.

## Consequences

- `ownedCount` and `totalCount` match the owner's gap view.
- A visitor can infer from `notCounted` statuses that the owner has the switch on.
- On one page, a signed-in visitor's own total (every coin) can differ from the owner's total.
