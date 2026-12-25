# Checklist progress is its own route, `GET /sets/checklist-progress`, called only by the import's Done step

- **Status:** Accepted
- **Date:** 2026-12-25
- **Source:** orchestrator run `run_20261225_123215` (the new "Import your collection" flow; the task asked for this choice to be recorded, and the user's answer fixed what is counted)
- **Code:** `apps/api/src/sets/checklist-progress.ts`, `apps/api/src/sets/sets.service.ts`, `apps/api/src/sets/sets.controller.ts`, `apps/web/src/components/collection-import/import-checklist-suggestions.tsx`, `apps/web/src/lib/hooks/use-user-sets.ts`, `packages/shared/src/index.ts`

## Context

After a confirmed import, Done lists the curated checklists the user's coins already start. The task allowed either extending `GET /sets/summary` or adding a route, and required a fixed number of database queries, a call only after a confirm, and no migration, because the database's monthly compute is limited. The dashboard calls `GET /sets/summary` on every load ([2026-10-18-sets-summary-endpoint-computes-suggestion-server-side](2026-10-18-sets-summary-endpoint-computes-suggestion-server-side.md)). The API and the web deploy separately.

## Decision

- `GET /api/v1/sets/checklist-progress` needs a signed-in user and takes no parameters. It returns `ChecklistProgressItem[]`: `{ id, name, ownedCount, coinCount, yourSetId }`.
- It lists only checklists the caller owns at least one coin of. `ownedCount` counts every owned coin, however it was added; there is no count for the imported file alone.
- `yourSetId` is the caller's newest set cloned from that checklist (`createdAt` descending, then id descending), or `null`.
- Order: most owned coins first, then name (English collation), then id.
- `SetsService.getChecklistProgress` runs three reads in one `Promise.all`, whatever the number of checklists: the checklist rows for coins the caller owns, all checklists with their coin counts (`findAllCanonical`), and the caller's cloned sets. The pure part is `buildChecklistProgress`.
- `GET /sets/summary` is unchanged.
- Only `ImportChecklistSuggestions` uses the route, and it mounts only on Done. The query key is under `['user-sets']`, so the confirm's invalidation refetches it. While it loads, Done shows three card skeletons; on an error or an empty list the section is left out.

## Alternatives considered

- **Add the list to `GET /sets/summary`.** Every dashboard load would pay for the new queries, or the route would need an opt-in parameter that changes what a cached response and its query key mean.
- **Build the list in the browser from each checklist's detail.** One request per checklist.
- **A separate count of the coins from this file.** The user chose to count every owned coin.

## Consequences

- No other screen's cost changes. A new web build against an older API gets an error from the route and shows Done without the section, so either deploy order works.
- The per-checklist count and order rule now exist here as well as in the summary suggestion. A change to one has to be checked against the other.
- A screen that wants this list later can reuse the route, but it then adds database load outside the import.
