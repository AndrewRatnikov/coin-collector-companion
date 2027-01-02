# A set owner's progress is public only through an opt-in route with a minimal fixed shape, where "not shared" looks the same as "no such set"

- **Status:** Accepted
- **Date:** 2027-01-01
- **Source:** orchestrator run `run_20270101_222806` (let a set's owner share their progress; the privacy rules come from the task)
- **Code:** `apps/api/src/sets/shared-progress.ts`, `apps/api/src/sets/sets.service.ts`, `apps/api/src/sets/sets.controller.ts`, `apps/api/prisma/schema.prisma`, `packages/shared/src/index.ts`

## Context

Every user set is public, but its public page showed only the signed-in visitor's own progress, never the owner's. Letting owners show which coins they have and are missing publishes part of their collection. `GET /sets/public/:id` is cached by the API and by Next, and it and the public list return the whole `UserSet` row, so a new column reaches everyone by default.

## Decision

- `UserSet.shareProgress` is a boolean, default `false`, changed only by the owner through `PATCH /sets/:id` (`null` is a 400). A clone does not copy it.
- `GET /sets/public/:id/progress` is `@Public()` and returns exactly `ownedCount`, `totalCount`, `notCountedCount` and `coins`: one `{ coinId, status }` per set coin in position order, with `status` `owned`, `missing` or `notCounted`. It describes the owner's ownership, whoever calls.
- The query selects only `circulationOnly`, each coin id, `collectorOnly` and whether the owner has an ownership row. `buildSharedProgress` names every key of the response and spreads nothing from a row.
- Sharing off and an unknown id are the same 404, `Progress not found`, for every caller including the owner.
- `GET /sets/public` and `GET /sets/public/:id` remove the column with `withoutShareProgress`. The gap view carries `shareProgress` only to the set's owner.

## Alternatives considered

- **Add the fields to `GET /sets/public/:id`.** That response is cached for hours by the API and by Next, so turning sharing off would not take effect at once.
- **Open `GET /sets/:id/gaps` to visitors for the owner's data.** It carries grades and the minimum grade.

## Consequences

- Fields that are never loaded can't leak. Anything added to the response is a new privacy decision.
- The 404 doesn't tell a caller that an owner has switched sharing off.
- A new public response that returns a whole `UserSet` row must strip `shareProgress`.
- Sharing is per set and covers anyone with the link; since public sets are also listed, that is any visitor. There is no per-viewer access and no way to hide the set itself.
- A page already open keeps showing what it loaded until it asks again.
