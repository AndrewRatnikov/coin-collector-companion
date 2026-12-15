# The admin report queue takes the 200 oldest reports, then groups them by coin

- **Status:** Accepted
- **Date:** 2026-12-15
- **Source:** orchestrator run `run_20261215_071823` (report a data issue on a catalog coin; settled in the PRD review)
- **Code:** `apps/api/src/reports/reports.service.ts`, `apps/api/src/reports/report-groups.ts`, `packages/shared/src/index.ts`

## Context

`GET /admin/reports` shows reports grouped by coin. The list needs a bound, and the API needs to say whether a coin was added by a user.

## Decision

The query takes the oldest `DATA_REPORT_LIMITS.adminListCap` (200) matching reports, ordered by `createdAt` ascending then `id`. Only then does `report-groups.ts` group them by coin, so the last coin's group may be cut. `total` is a separate count of every match, and `truncated` is `total > 200`. The summary line and count pills use the returned rows.

`userSubmitted` is `submittedByUserId IS NOT NULL`. The submitter's id is never returned.

## Alternatives considered

- Cutting only at group boundaries. A coin with many reports could push the list far past 200 or hide others.
- Looking up provenance in the fixture files. The API has no access to fixtures at request time.

## Consequences

- One bounded query in creation order is predictable.
- A coin whose submitter deleted their account shows "From fixtures". This was accepted as rare.
- An admin may see a partial group at the cut. The `truncated` flag tells the UI to say so.
