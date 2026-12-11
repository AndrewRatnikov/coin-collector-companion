# `Coin.submissionSource` separates form from import submissions, and admins approve pending import coins by exact country and denomination

- **Status:** Accepted
- **Date:** 2026-12-11
- **Source:** orchestrator run `run_20261211_063437` (import own coins; backlog decision 7 in `docs/backlog_import-own-coins.md`)
- **Code:** `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261211120000_add_coin_submission_source/migration.sql`, `apps/api/src/admin/admin.service.ts`, `apps/api/src/admin/admin.controller.ts`, `apps/api/src/catalog/catalog.service.ts`, `apps/web/src/app/admin/submissions/page.tsx`

## Context

Import can create up to 200 submissions per confirm and 1,000 pending coins per user. Without a way to tell them apart, they would bury form submissions in `/admin/submissions`, and approving a series would take hundreds of single approvals.

## Decision

- `enum SubmissionSource { form import }` and `Coin.submissionSource` with default `form`. The migration is additive only and was generated offline with `prisma migrate diff`; existing rows read `form`.
- `submissionSource` appears only on `SUBMITTED_COIN_SELECT` (My submissions) and `ADMIN_COIN_SELECT`. It is never on `CATALOG_COIN_SELECT`.
- `GET /admin/coins` takes `source=form|import|all`, default `form`, applied to every status. Unknown values give 400.
- `GET /admin/coins/import-groups` returns pending import coins grouped by their exact stored country and denomination, largest first.
- `POST /admin/coins/approve-group` runs one `updateMany` on coins that are pending, from import and match the exact country and denomination. It returns `{ count }`, and never touches form or non-pending coins. Both routes sit behind the existing admin role guard.

## Alternatives considered

- Infer the source from the name pattern or `submittedAt`: fragile.
- Filter only pending coins: an approved list would mix sources.
- Case-insensitive groups: a group's count would differ from what approve-group changes.
- Per-coin approval only: hundreds of clicks per series.

## Consequences

The default admin list is unchanged, since existing coins are `form`. "France" and "france" are two groups, so an admin may need two approvals. Group approval skips the per-coin duplicate check that single approval shows; admins see group counts first. Deploy the API (which applies the migration) before the web.
