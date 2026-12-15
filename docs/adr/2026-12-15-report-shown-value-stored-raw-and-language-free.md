# A report's shown value is stored raw and language-free, as text or JSON

- **Status:** Accepted
- **Date:** 2026-12-15
- **Source:** orchestrator run `run_20261215_071823` (report a data issue on a catalog coin; the form was settled in the PRD review)
- **Code:** `packages/shared/src/index.ts`, `apps/web/src/lib/data-reports.ts`, `apps/api/prisma/schema.prisma`

## Context

A report records what the reporter saw on the coin page (`shownValue`), so the admin can compare it with the coin after an import has changed it. Admins and collectors use English or Spanish. A stored display string would be tied to the language of whoever filed the report.

## Decision

`shownValue` is a nullable string holding raw values:

- `mintage` and `year`: plain digits.
- `key_date`: `yes` or `no`.
- `mint_mark`: JSON `{"mintMark","variety"}`.
- `specs`: JSON `{"diameterMm","weightG","thicknessMm","material"}`.

In the JSON forms, keys are in that order and empty or unrecorded keys are left out. The value is `null` when nothing is recorded, and always `null` for `photo`, `photo_licence`, `duplicate` and `other`.

`packages/shared` holds the language-free pieces: `dataReportShownValue`, `parseDataReportShownValue` and `dataReportCurrentValue`. The web app formats the parsed parts in the page language.

## Alternatives considered

- The English display string. It cannot be shown in Spanish.
- A bare mint mark string for `mint_mark`, as the PRD wording reads. The design brief shows the variety too, and the brief wins, so the variety would be lost.
- `specs` without thickness. The brief lists four specs.

## Consequences

- Stored values re-render in any language and parse back into the parts the drawer formats.
- Reading `shownValue` in SQL means parsing JSON for two categories.
- Adding a field to `mint_mark` or `specs` needs a parser change. The parser tolerates malformed text by returning all-null fields.
