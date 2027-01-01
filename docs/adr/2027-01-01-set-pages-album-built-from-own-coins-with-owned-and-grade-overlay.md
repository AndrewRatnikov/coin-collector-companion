# Checklist and collector's set pages build their album from the set's own coins and lay only the viewer's owned flag and grade over them

- **Status:** Accepted
- **Date:** 2027-01-01
- **Source:** orchestrator run `run_20270101_192626` (photos on public checklists and collectors' sets)
- **Code:** `apps/web/src/lib/set-detail-album.ts`, `apps/web/src/components/sets/set-detail-album.tsx`, `apps/web/src/components/sets/canonical-set-detail-view.tsx`, `apps/web/src/components/sets/public-set-detail-view.tsx`, `apps/web/src/components/sets/set-album.tsx`

## Context

`/sets/canonical/[id]` and `/sets/public/[id]` listed their coins as text. This run replaces the list with the year-grouped photo album of the signed-in set page (`buildYearGroups`, `SetYearGroup`, `SetAlbum`, `CoinCard`, `useCoinSwap`). That album takes `GapSlot`s, which until now came from a gaps response.

Visitors and the server render have no gaps response. On a collector's set, `GET /sets/:id/gaps` also carries the owner's minimum grade, upgrade data and "not counted" marks, which this page must not show ([2026-11-09-public-set-progress-reuses-owner-gaps-endpoint](2026-11-09-public-set-progress-reuses-owner-gaps-endpoint.md), [2026-12-26-circulation-switch-is-private-to-the-set-owner](2026-12-26-circulation-switch-is-private-to-the-set-owner.md)). Every coin's name and link must stay in the server HTML for search engines.

## Decision

- `buildDetailSlots(coins, viewerSlots)` makes one slot per coin of the set itself, with exactly `id`, `position`, `coin`, `owned` and `grade`. `owned` is true only when the viewer's slot for that coin id is owned, and `grade` is set only on an owned coin. Nothing else is copied from the gaps response.
- `viewerSlots === null` (a visitor, progress still loading, or a failed progress request) is the visitor version: plain cards and year headers without "N of M owned". The server render and the first client render are always this version.
- A signed-in viewer gets owned and missing cards and grades, read-only (`SetAlbum` has a `readOnly` prop for this). There is no toggle, selection or "Mark all".
- `SetDetailAlbum` serves both pages, so neither can feed the album from the gaps response directly.

## Alternatives considered

- **Render the album straight from the gaps response.** Rejected: visitors and the server have none, and it carries fields these pages must not show, including the viewer's own quantity.
- **A new public-set gaps endpoint without the owner's fields.** Rejected: it needs API work, and dropping the fields on the web is enough.

## Consequences

- The rule that the public page never reads the owner's grade data no longer depends only on care in the view: those fields never reach a card. The response still travels to the viewer's browser.
- Every coin counts in the year headers. Anything else a card should show to a signed-in viewer (copies, notes, upgrade marks) has to be added to `buildDetailSlots` on purpose.
- The public set's coin list can be up to an hour old while the viewer's progress is live. A coin with no viewer slot shows as missing, and the year headers (counted from the list) can differ from the progress bar (counted by the API).
- Each coin is now a card with two discs instead of one text row, so the server HTML of a long checklist is larger.
