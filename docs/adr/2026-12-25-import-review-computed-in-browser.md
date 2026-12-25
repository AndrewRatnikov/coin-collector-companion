# The import's Review page is computed in the browser from the unchanged preview response

- **Status:** Accepted
- **Date:** 2026-12-25
- **Source:** orchestrator run `run_20261225_123215` (the new "Import your collection" flow)
- **Code:** `apps/web/src/lib/import-review.ts`, `apps/web/src/components/collection-import/import-review-sections.tsx`, `apps/web/src/components/collection-import/import-columns-card.tsx`, `apps/web/src/app/collection/import/page.tsx`

## Context

One Review page replaces the mapping form and the preview table. It needs each column's values, rows split into sections with counts, "rows like this" for a decision, paging and find, for files of up to 2,000 rows. The preview response already carries every cell and candidate, the older web app still reads it, and the API and the web deploy separately.

## Decision

- The preview response shape does not change. Column values, missing fields, sections, "rows like this", find and the bar's status line are pure functions in `import-review.ts` over `preview.rows` and the user's decisions.
- A row's section comes from its preview status (and `alreadyOwned`), so a decision never moves it. Sections, in order: decisions (`ambiguous`), unreadable (`invalid`), not in the catalog (`unmatched`), ready, already owned.
- "Rows like this" are other undecided `ambiguous` rows with the same candidate ids and the same identity cells (trimmed, case ignored, accents kept) in every mapped identity column.
- Find runs over the section's whole row list in memory, ignoring case and accents; an all-digit query also matches the line number.
- Only paged rows are rendered: 50 at a time, and in the decisions section 10 (desktop) or 3 (phone) at first.
- Applying a changed column mapping is the one Review action that sends a new preview, and it resets the decisions.

## Alternatives considered

- **Group, page and search on the server.** It would change the response the older web relies on, and every decision would need a round trip.
- **Keep the single preview table and filter it per section.** It renders every row.

## Consequences

- Decisions, paging and find need no requests, and nothing is stored before Confirm.
- The whole response stays in browser memory, so a much higher row limit than 2,000 would be a reason to revisit.
- The grouping and "rows like this" rules live only in the web; another client would have to repeat them.
