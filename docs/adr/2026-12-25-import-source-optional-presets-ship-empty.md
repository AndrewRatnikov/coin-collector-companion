# The import preview takes an optional `source` that is never rejected for its value, and per-app header presets ship empty

- **Status:** Accepted
- **Date:** 2026-12-25
- **Source:** orchestrator run `run_20261225_123215` (the new "Import your collection" flow; the user's answer: no real export files yet, keep the three app sources with empty header lists)
- **Code:** `apps/api/src/collection-import/column-mapping.ts`, `apps/api/src/collection-import/dto/preview-import.dto.ts`, `apps/api/src/collection-import/collection-import.controller.ts`, `packages/shared/src/index.ts`

## Context

Start now asks where the list comes from: a spreadsheet, OpenNumismat, Colnect or uCoin. The column suggestion can use another app's header names, but no export file from any of the three apps was available, and the user ruled out inventing their column or menu names. The API and the web deploy separately, and a preview without a source has to behave as before.

## Decision

- `POST /collection/import/preview` accepts an optional multipart field `source`. The values are `ImportSource` in `packages/shared`: `spreadsheet`, `openNumismat`, `colnect`, `ucoin`, matched case-sensitively.
- The DTO checks only that it is a string: no `@IsIn`, no `@MaxLength` (multer's `fieldSize` of 4096 bytes caps it). `importSourceOf` turns a missing, empty or unknown value into `spreadsheet`.
- `suggestMapping(headers, source, presets)` first matches the source's names in `SOURCE_HEADER_PRESETS`, then the existing synonyms over the columns and fields still free. An explicit `mapping` still wins over any source.
- All four preset lists are `{}`, so every source currently maps exactly alike. A name is added only from a real export file checked into the repo (growth backlog 7.1, 7.5).
- In the UI, the three app sources show one generic sentence (`import.howto.app`) instead of export steps.

## Alternatives considered

- **Reject unknown values with `@IsIn`.** A newer value from the web would become a 400 instead of behaving as before.
- **Fill the presets with likely header names.** Not allowed until a real export file is in the repo.
- **Drop the app sources until presets exist.** The user chose to keep them.

## Consequences

- Either deploy order works: an older web sends no `source`, and an older API's validation whitelist strips it.
- Adding a preset later is a data change plus a fixture test; no contract changes.
- Until then, choosing an app changes only the text on screen and the `source` property of the `collection_import_confirmed` analytics event. A column the synonyms don't know is matched by hand on Review.
- A misspelled source from a client goes unnoticed, because it silently means `spreadsheet`.
