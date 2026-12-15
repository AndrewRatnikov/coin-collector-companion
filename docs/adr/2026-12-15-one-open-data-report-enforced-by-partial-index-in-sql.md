# The one-open-report rule is a partial unique index that lives only in the migration SQL

- **Status:** Accepted
- **Date:** 2026-12-15
- **Source:** orchestrator run `run_20261215_071823` (report a data issue on a catalog coin, `docs/design/2026-12-15_report-data-issue.md`)
- **Code:** `apps/api/prisma/migrations/20261215120000_add_data_report/migration.sql`, `apps/api/prisma/schema.prisma`, `apps/api/src/reports/reports.service.ts`

## Context

A collector may have only one open report per coin and category. Two concurrent requests must not both succeed. Prisma 7 can declare a partial unique index only with the `partialIndexes` preview feature. Without it, Prisma ignores such an index in `schema.prisma`.

## Decision

The migration ends with a hand-appended statement:

`CREATE UNIQUE INDEX "DataReport_open_unique" ON "DataReport"("userId", "coinId", "category") WHERE "status" = 'open';`

`schema.prisma` does not declare it. A comment on the `DataReport` model points to the migration. No preview feature is enabled. Planning checked in a throwaway Postgres that `prisma migrate diff` against the migrations still reports no difference.

`ReportsService` maps a `P2002` unique violation to 409.

## Alternatives considered

- `previewFeatures = ["partialIndexes"]` and `@@unique(..., where: ...)`. It works with Prisma 7, but it puts a preview flag on the one generator, which changes the client for the whole API, for a single index.
- An application-level check only. A race could create two open reports.

## Consequences

- The database enforces the rule under concurrency, and the drift check stays clean.
- The rule is not visible in `schema.prisma`. Anyone regenerating the migration from scratch must keep the appended line.
- Revisit when `partialIndexes` leaves preview.
