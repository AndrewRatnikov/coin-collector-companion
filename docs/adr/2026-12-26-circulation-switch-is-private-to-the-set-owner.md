# "Circulation coins only" is the set owner's private setting and changes only the owner's numbers

- **Status:** Accepted
- **Date:** 2026-12-26
- **Source:** orchestrator run `run_20261226_085325` ("Circulation coins only" switch on a user's set)
- **Code:** `apps/api/src/sets/counted-coins.ts`, `apps/api/src/sets/sets.service.ts`, `apps/api/src/sets/dto/update-set.dto.ts`, `apps/web/src/components/sets/public-set-detail-view.tsx`

## Context

`UserSet.circulationOnly` follows `minGrade` as a per-set setting. But `GET /sets/public` and `GET /sets/public/:id` return the whole `UserSet` row, and `GET /sets/:id/gaps` is not restricted to the owner and already returns the owner's `minGrade` to any signed-in caller, so a new column would reach other viewers by default. [2026-11-09-public-set-progress-reuses-owner-gaps-endpoint](2026-11-09-public-set-progress-reuses-owner-gaps-endpoint.md) named owner-private data in the gap response as a reason to revisit it.

## Decision

- Other people's views of a set, and curated checklists, always count every coin.
- `getGaps` passes the switch to `buildGapView` only when the set's `userId` is the caller. Anyone else gets no `circulationOnly`, `notCountedCount` or `notCounted`.
- The two public queries remove `circulationOnly` (`withoutCirculationOnly`) before the result is cached.
- `/sets/public/[id]` counts every coin even when the viewer is the owner: it recounts the gap view with `withEverySlotCounted`.
- A clone does not copy the switch and starts with it off.
- Only the owner can change it, through `PATCH /sets/:id` with `true` or `false`. `null` is a 400: the DTO uses `@ValidateIf`, not `@IsOptional`, because the column is not nullable.

## Alternatives considered

- **Expose it as `minGrade` is exposed.** Viewers would receive a preference that does not apply to them.
- **A separate gaps endpoint for public sets.** Not needed: leaving the switch out for a non-owner keeps the one endpoint, so the 2026-11-09 decision stands.

## Consequences

- A new response that returns a whole `UserSet` row to someone other than the owner must strip `circulationOnly`.
- The owner sees different numbers for the same set on their set page and on its public page.
- `minGrade` is still visible to other viewers; this decision does not change that.
